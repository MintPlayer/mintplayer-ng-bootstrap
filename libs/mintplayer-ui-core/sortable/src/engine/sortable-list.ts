import { announceToPage } from '@mintplayer/ui-core/announce';
import { DRAG_HOLD_ATTR, DRAG_HOLD_EVENT, DRAG_HOLD_MS, DRAGGING_ATTR, DragGesture } from '@mintplayer/ui-core/drag';
import { followFocus, focusTarget } from './focus';
import { indicatorAt, insertionIndex } from './hit-test';
import { sortableKey } from './keyboard';
import { sortableMessages } from './messages';
import { SortablePreview } from './preview';
import type { SortableAnnouncement, SortableMessages, SortableMove, SortableOrientation, SortablePosition, SortableRect } from './types';

/** The marker on a list's container; its items are the `[data-sortable-item]` elements it owns. */
export const SORTABLE_LIST_ATTR = 'data-sortable';
export const SORTABLE_ITEM_ATTR = 'data-sortable-item';
export const SORTABLE_HANDLE_ATTR = 'data-sortable-handle';
/** On the item being dragged or picked up, for the sheet. */
export const SORTABLE_DRAGGING_ATTR = DRAGGING_ATTR;

/** A press on these inside an item edits text: it never starts a drag. */
const TEXT_ENTRY = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-sortable-ignore]';
/** How far outside every list the pointer may stray and still target the nearest one, px. */
const NEAR = 24;
/** Auto-scroll: the band along a scroller's edge, and the most it scrolls per frame, px. */
const SCROLL_EDGE = 40;
const SCROLL_STEP = 16;
/** Q3: a finger rests this long before a press becomes a drag (the library's measured hold, `DragGesture`). */
const TOUCH_HOLD_MS = 600;
/** After a hold target was told, the page may change under the drag, a render later: measure each frame this long. */
const HOLD_SETTLE_MS = 500;

export interface SortableListOptions<T = unknown, L = unknown> {
  /** The list as the consumer knows it: what moves name in `from.list` and `to.list`. */
  readonly list: () => L;
  /** The item an element stands for (`index` is its place among the list's items). */
  readonly item: (element: HTMLElement, index: number) => T;
  /** Lists with the same key exchange items; null keeps the list to itself. */
  readonly connect?: () => string | null | undefined;
  readonly orientation?: () => SortableOrientation;
  readonly disabled?: () => boolean;
  /** The list's name, for announcements; default its `aria-label`. */
  readonly label?: () => string | null | undefined;
  readonly messages?: () => Partial<SortableMessages> | null | undefined;
  /** The item's name, for announcements; null or '' falls back to the element's text. */
  readonly itemLabel?: (item: T, element: HTMLElement) => string | null | undefined;
  /** While hovering, and for every keyboard step: may `item` go there? The TARGET list's is asked. */
  readonly canDrop?: (item: unknown, from: SortablePosition, to: SortablePosition<L>) => boolean;
  /** Once, at the drop: `false` (or a promise of it) puts the item back. The TARGET list's is asked. */
  readonly confirmDrop?: (move: SortableMove<unknown, unknown>) => boolean | Promise<boolean>;
  /** The move was made, into this list: apply it. Only the target list reports a move. */
  readonly move: (move: SortableMove<unknown, L>) => void;
  /**
   * What the pointer drags along, in a box of the item's size (#485): a node of the caller's own, such as a
   * copy of the item. Null or nothing shows the item's name. The engine does not copy items itself: a
   * copied form field, video or custom element would start a second life.
   */
  readonly ghost?: (element: HTMLElement) => Node | null;
  /** The scope stamped on the preview the engine adds to the page; the group's sheet styles it. */
  readonly scope?: string;
}

interface Target {
  readonly list: SortableList;
  readonly index: number;
}

interface Session {
  readonly source: SortableList;
  readonly element: HTMLElement;
  readonly item: unknown;
  readonly from: SortablePosition;
  readonly label: string;
  readonly mode: 'pointer' | 'keyboard';
  /** What had focus inside the item when the session began. */
  readonly focused: HTMLElement | null;
  readonly preview: SortablePreview;
  target: Target | null;
}

const registry = new Map<string, Set<SortableList>>();
const owners = new WeakMap<Element, SortableList>();
let active: Session | null = null;
/** Focus follows the last move, also when that move's re-render destroys the list it came from. */
let stopFollowing: () => void = () => undefined;

const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);

/** The mounted lists sharing `connect`, displayed or not, in document order (#483 Q10: the button bar's "Move to"). */
export function connectedSortableLists(connect: string | null | undefined): SortableList[] {
  if (!connect) return [];
  return [...(registry.get(connect) ?? [])].sort((a, b) => before(a.container, b.container));
}

/** The list a container element belongs to, if one is attached. */
export function sortableListOf(container: Element): SortableList | null {
  return owners.get(container) ?? null;
}

/** The list whose item holds `element` (itself, or anything inside one), innermost first. */
export function sortableListAround(element: Element): SortableList | null {
  const item = element.closest(`[${SORTABLE_ITEM_ATTR}]`);
  return item ? ownerOf(item) : null;
}

/** The list whose items `element` belongs to: the nearest attached list container above it. */
function ownerOf(element: Element): SortableList | null {
  const container = element.parentElement?.closest(`[${SORTABLE_LIST_ATTR}]`);
  return container ? sortableListOf(container) : null;
}

const rectOf = (element: Element): SortableRect => {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};

/**
 * One sortable list (#483 D2): the engine under the `sortable` directives, `sortable-list` and the
 * button bar's customize mode. Attach it to the container; it finds its items by
 * `[data-sortable-item]` (nested lists' items excluded) and never changes the DOM it does not own:
 * a move is reported, and the consumer applies it.
 */
export class SortableList<T = unknown, L = unknown> {
  readonly container: HTMLElement;
  readonly #options: SortableListOptions<T, L>;
  readonly #doc: Document;
  #key: string | null = null;
  #press: { gesture: DragGesture; element: HTMLElement; pointerId: number; start: { x: number; y: number }; hold?: ReturnType<typeof setTimeout> } | null = null;
  #rects = new Map<SortableList, { items: HTMLElement[]; rects: SortableRect[]; box: SortableRect }>();
  #frame: number | undefined;
  #pointer = { x: 0, y: 0 };
  /** The hold target under the pointer, and the clock until it is told. */
  #hold: { element: Element; timer: ReturnType<typeof setTimeout> } | null = null;
  #settleUntil = 0;
  #disposers: (() => void)[] = [];
  /** The document listeners of the current press. */
  #releasers: (() => void)[] = [];

  constructor(container: HTMLElement, options: SortableListOptions<T, L>) {
    this.container = container;
    this.#options = options;
    this.#doc = container.ownerDocument;
    owners.set(container, this as SortableList);
    this.refresh();
    this.#listen(container, 'pointerdown', (event) => this.#onPointerDown(event as PointerEvent));
    this.#listen(container, 'keydown', (event) => this.#onKeyDown(event as KeyboardEvent));
    this.#listen(container, 'focusout', (event) => this.#onFocusOut(event as FocusEvent));
  }

  /* ----- what the list is ----- */

  get list(): L {
    return this.#options.list();
  }

  get connect(): string | null {
    return this.#options.connect?.() ?? null;
  }

  get orientation(): SortableOrientation {
    return this.#options.orientation?.() ?? 'vertical';
  }

  get disabled(): boolean {
    return this.#options.disabled?.() ?? false;
  }

  /** Is the list on screen, or could it be scrolled there? Not while a background tab or a closed panel holds it. */
  get displayed(): boolean {
    const element = this.container;
    return typeof element.checkVisibility === 'function' ? element.checkVisibility({ visibilityProperty: true }) : !element.closest('[hidden]');
  }

  get label(): string {
    return this.#options.label?.() ?? this.container.getAttribute('aria-label') ?? '';
  }

  get messages(): SortableMessages {
    return sortableMessages(this.#options.messages?.());
  }

  get rtl(): boolean {
    return this.#doc.defaultView?.getComputedStyle(this.container).direction === 'rtl';
  }

  /** The list's item elements, in order. */
  items(): HTMLElement[] {
    return [...this.container.querySelectorAll<HTMLElement>(`[${SORTABLE_ITEM_ATTR}]`)].filter((element) => ownerOf(element) === (this as SortableList));
  }

  itemAt(element: HTMLElement): { item: T; index: number } | null {
    const index = this.items().indexOf(element);
    return index < 0 ? null : { item: this.#options.item(element, index), index };
  }

  labelOf(item: T, element: HTMLElement): string {
    return this.#options.itemLabel?.(item, element) || (element.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  /** Re-read the inputs that place the list in the registry (`connect`). Call after they change. */
  refresh(): void {
    const key = this.connect;
    if (key === this.#key) return;
    if (this.#key) registry.get(this.#key)?.delete(this as SortableList);
    this.#key = key;
    if (key) registry.set(key, (registry.get(key) ?? new Set()).add(this as SortableList));
  }

  destroy(): void {
    if (active?.source === (this as SortableList) || active?.target?.list === (this as SortableList)) this.#end(active, false);
    this.#release();
    this.#disposers.splice(0).map((dispose) => dispose());
    if (this.#key) registry.get(this.#key)?.delete(this as SortableList);
    this.#key = null;
    owners.delete(this.container);
  }

  /* ----- the moves ----- */

  /**
   * The lists an item of this list may go to, in document order: this one, or every connected one that is
   * enabled and displayed. In a hidden list the item would vanish, and focus cannot follow it there (#484).
   */
  #peers(): SortableList[] {
    const key = this.connect;
    return key ? connectedSortableLists(key).filter((list) => list === (this as SortableList) || (!list.disabled && list.displayed)) : [this as SortableList];
  }

  /** How many places `list` offers an item of `session`: one more than its items, unless it already holds it. */
  #slots(list: SortableList, session: Session): number {
    const count = list.items().filter((element) => element !== session.element).length;
    return count;
  }

  #announce(text: string): void {
    announceToPage(this.#doc, text);
  }

  #about(session: Session, target: Target): SortableAnnouncement {
    return {
      item: session.label,
      position: target.index + 1,
      count: this.#slots(target.list, session) + 1,
      list: target.list.label,
      otherList: target.list !== session.source,
    };
  }

  #allowed(session: Session, target: Target): boolean {
    if (session.element.contains(target.list.container)) return false;
    return target.list.#options.canDrop?.(session.item, session.from, { list: target.list.list, index: target.index }) ?? true;
  }

  /**
   * Report the move (after `confirmDrop`), announce it, and keep focus on the item. Synchronous up to
   * the report unless `confirmDrop` returns a promise.
   */
  async #commit(session: Session, target: Target, focused: HTMLElement | null, standIn: Element | null = null): Promise<void> {
    const messages = session.source.messages;
    if (target.list === session.source && target.index === session.from.index) {
      if (session.mode === 'keyboard') this.#announce(messages.cancelled(this.#about(session, target)));
      return;
    }
    if (!this.#allowed(session, target)) {
      this.#announce(messages.refused(this.#about(session, target)));
      return;
    }
    const move: SortableMove = { item: session.item, from: session.from, to: { list: target.list.list, index: target.index } };
    // A synchronous answer decides at once; only a promise makes the item busy until it settles.
    const answer = target.list.#options.confirmDrop?.(move) ?? true;
    let ok = answer === true;
    if (!ok && typeof (answer as Promise<boolean>)?.then === 'function') {
      session.element.setAttribute('aria-busy', 'true');
      try {
        ok = (await answer) === true;
      } catch {
        ok = false;
      } finally {
        session.element.removeAttribute('aria-busy');
      }
    }
    if (!ok) {
      this.#announce(messages.refused(this.#about(session, target)));
      focused?.focus({ preventScroll: true });
      return;
    }
    const about = this.#about(session, target);
    // A re-render may replace the target list itself; the list that takes its place is at the same rank. The
    // source's list may be replaced too, and the two attach one by one: a rank means nothing until all are back.
    // A list that is not displayed does not count, because a background pane may be moved about in the page.
    const key = target.list.connect;
    const peers = () => connectedSortableLists(key).filter((list) => list.container.isConnected && list.displayed);
    const then = peers();
    // A list inside the item goes along with it, to after the start of the target list: it never counts (#509).
    const rank = then.filter((list) => !session.element.contains(list.container)).indexOf(target.list);
    const landed = () => {
      if (target.list.container.isConnected) return target.list;
      const now = peers();
      return now.length === then.length ? now[rank] : undefined;
    };
    stopFollowing();
    stopFollowing = followFocus({
      doc: this.#doc,
      focused,
      standIn,
      find: () => {
        const element = landed()?.items()[target.index];
        return element ? focusTarget(element) : null;
      },
    });
    target.list.#options.move(move as SortableMove<unknown, never>);
    this.#announce(messages.moved(about));
  }

  /* ----- keyboard ----- */

  /**
   * Pick `element` up, as Space on its handle does: the arrows then move where it would land, Enter
   * drops it, Escape puts it back. Focus must be inside the element (a menu's "Move" item focuses it
   * first). Returns whether the pick-up began.
   */
  pickUp(element: HTMLElement): boolean {
    if (this.disabled || active || element.getAttribute('aria-busy') === 'true') return false;
    const session = this.#begin(element, 'keyboard');
    if (!session) return false;
    session.target = { list: this as SortableList, index: session.from.index };
    this.#showLine(session);
    this.#announce(this.messages.pickedUp(this.#about(session, session.target)));
    return true;
  }

  /** A key that moves nothing still gets an answer: where the item is. */
  #sayPosition(session: Session | null, at?: Target): void {
    if (session) this.#announce(this.messages.moving(this.#about(session, at ?? { list: this as SortableList, index: session.from.index })));
  }

  #onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const element = event.target.closest<HTMLElement>(`[${SORTABLE_ITEM_ATTR}]`);
    if (!element || ownerOf(element) !== (this as SortableList)) return;
    const picked = active?.mode === 'keyboard' && active.source === (this as SortableList) && active.element === element ? active : null;
    const onHandle = !!event.target.closest(`[${SORTABLE_HANDLE_ATTR}]`) && element.contains(event.target);
    const intent = sortableKey(event, this.orientation, { rtl: this.rtl, picked: !!picked, onHandle });
    if (!intent || this.disabled) return;
    if (intent.kind === 'cancel') {
      if (picked) this.#end(picked, !intent.keep);
      if (!intent.keep) event.preventDefault();
      return;
    }
    // Always, also when the item cannot move (Q17): Alt+Left is the browser's Back and Alt+Home its home
    // page, so a press too many at the end of a list would leave the page. An outer list skips a handled key.
    event.preventDefault();
    if (element.getAttribute('aria-busy') === 'true') {
      // Its last move still waits for `confirmDrop`.
      this.#sayPosition(this.#begin(element, 'keyboard', false));
      return;
    }
    const focused = this.#doc.activeElement instanceof HTMLElement && element.contains(this.#doc.activeElement) ? this.#doc.activeElement : null;
    if (intent.kind === 'pick') {
      this.pickUp(element);
      return;
    }
    if (intent.kind === 'drop') {
      if (picked?.target) {
        const target = picked.target;
        this.#end(picked, false);
        void this.#commit(picked, target, focused);
      }
      return;
    }
    // A travel key: an Alt chord moves at once; while picked up it moves the target only.
    const session = picked ?? this.#begin(element, 'keyboard', false);
    if (!session) return;
    const from = picked?.target ?? { list: this as SortableList, index: session.from.index };
    const next = this.#travel(session, from, intent, !!picked);
    if (!next) {
      this.#sayPosition(session, from);
      return;
    }
    if (picked) {
      picked.target = next;
      this.#showLine(picked);
      const about = this.#about(picked, next);
      this.#announce(this.#allowed(picked, next) ? this.messages.moving(about) : this.messages.refused(about));
      return;
    }
    void this.#commit(session, next, focused);
  }

  /** Where a travel key takes the item from `at`, or null when it cannot go further. */
  #travel(session: Session, at: Target, intent: { kind: 'step'; delta: -1 | 1 } | { kind: 'edge'; edge: 'start' | 'end' } | { kind: 'list'; delta: -1 | 1 }, pickUp: boolean): Target | null {
    const last = (list: SortableList) => this.#slots(list, session);
    const peers = this.#peers();
    const neighbour = (delta: -1 | 1) => peers[peers.indexOf(at.list) + delta] ?? null;
    if (intent.kind === 'edge') {
      const index = intent.edge === 'start' ? 0 : last(at.list);
      return index === at.index ? null : { list: at.list, index };
    }
    if (intent.kind === 'list') {
      const list = neighbour(intent.delta);
      return list ? { list, index: intent.delta < 0 ? last(list) : 0 } : null;
    }
    const index = at.index + intent.delta;
    if (index >= 0 && index <= last(at.list)) return { list: at.list, index };
    // Past an end: only a picked-up item crosses into the neighbouring list (an Alt chord uses Page keys).
    if (!pickUp) return null;
    const list = neighbour(intent.delta);
    return list ? { list, index: intent.delta < 0 ? last(list) : 0 } : null;
  }

  #onFocusOut(event: FocusEvent): void {
    const session = active;
    if (!session || session.mode !== 'keyboard' || session.source !== (this as SortableList)) return;
    const next = event.relatedTarget;
    if (next instanceof Node && session.element.contains(next)) return;
    this.#end(session, true);
  }

  /* ----- pointer ----- */

  #onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || event.defaultPrevented || active || this.#press || this.disabled) return;
    if (!(event.target instanceof Element)) return;
    const element = event.target.closest<HTMLElement>(`[${SORTABLE_ITEM_ATTR}]`);
    if (!element || ownerOf(element) !== (this as SortableList) || element.getAttribute('aria-busy') === 'true') return;
    if (event.target.closest(TEXT_ENTRY) && element.contains(event.target.closest(TEXT_ENTRY))) return;
    // One clock for the press and the hold: an event's timeStamp is not performance.now() everywhere.
    const gesture = new DragGesture();
    const start = { x: event.clientX, y: event.clientY };
    gesture.down(start, event.pointerType, performance.now());
    this.#press = { gesture, element, pointerId: event.pointerId, start };
    // No stopPropagation: an outer list ignores the press itself (the item is not its own), and the
    // page's own pointerdown handlers (a dock activating its pane) still run.
    const doc = this.#doc;
    const off = [
      this.#on(doc, 'pointermove', (e) => this.#onPointerMove(e as PointerEvent)),
      this.#on(doc, 'pointerup', (e) => this.#onPointerUp(e as PointerEvent)),
      this.#on(doc, 'pointercancel', (e) => (e as PointerEvent).pointerId === this.#press?.pointerId && this.#cancelPress()),
      this.#on(doc, 'keydown', (e) => {
        if ((e as KeyboardEvent).key !== 'Escape') return;
        if (active) e.preventDefault();
        this.#cancelPress(true);
      }),
      // S1 variant A: once the hold made it a drag, the finger moves the item, not the page.
      this.#on(doc, 'touchmove', (e) => this.#press?.gesture.phase === 'dragging' && e.cancelable && e.preventDefault(), { passive: false }),
      // A long press would open the context menu (or the callout) instead.
      this.#on(element, 'contextmenu', (e) => e.preventDefault()),
      this.#on(doc, 'scroll', () => this.#rects.clear(), { capture: true }),
      this.#on(doc.defaultView ?? doc, 'resize', () => this.#rects.clear()),
    ];
    this.#releasers = off;
    if (event.pointerType === 'touch') {
      const pressedAt = performance.now();
      // The timer firing is the hold: hand the gesture the time it measured, not a second clock.
      this.#press.hold = setTimeout(() => {
        const press = this.#press;
        if (press && press.gesture.hold(pressedAt + TOUCH_HOLD_MS) === 'dragging') this.#startDrag(press.start);
      }, TOUCH_HOLD_MS);
    }
  }

  #onPointerMove(event: PointerEvent): void {
    const press = this.#press;
    if (!press || event.pointerId !== press.pointerId) return;
    const point = { x: event.clientX, y: event.clientY };
    this.#pointer = point;
    const phase = press.gesture.move(point, performance.now());
    if (phase === 'scrolling') {
      this.#release();
      return;
    }
    if (phase !== 'dragging') return;
    if (!active) this.#startDrag(point);
    this.#drag(point);
  }

  #startDrag(point: { x: number; y: number }): void {
    const press = this.#press;
    if (!press || active) return;
    const session = this.#begin(press.element, 'pointer');
    if (!session) return;
    try {
      press.element.setPointerCapture?.(press.pointerId);
    } catch {
      // The pointer is gone (a cancelled touch): the move handler will end the press.
    }
    const box = rectOf(press.element);
    session.preview.ghost(press.element, this.#options.ghost?.(press.element) ?? session.label, box, point);
    this.#drag(point);
    this.#scrollLoop();
  }

  #drag(point: { x: number; y: number }): void {
    const session = active;
    if (!session || session.mode !== 'pointer') return;
    this.#pointer = point;
    session.preview.follow(point);
    this.#restOn(this.#doc.elementFromPoint(point.x, point.y)?.closest(`[${DRAG_HOLD_ATTR}]`) ?? null);
    const target = this.#hit(session, point);
    session.target = target && this.#allowed(session, target) ? target : null;
    this.#showLine(session);
  }

  /** The drag is over this hold target now, or over none. Staying on one tells it once. */
  #restOn(element: Element | null): void {
    if (element === (this.#hold?.element ?? null)) return;
    if (this.#hold) clearTimeout(this.#hold.timer);
    this.#hold = element && {
      element,
      timer: setTimeout(() => {
        element.dispatchEvent(new CustomEvent(DRAG_HOLD_EVENT, { bubbles: true }));
        this.#settleUntil = performance.now() + HOLD_SETTLE_MS;
      }, DRAG_HOLD_MS),
    };
  }

  #onPointerUp(event: PointerEvent): void {
    const press = this.#press;
    if (!press || event.pointerId !== press.pointerId) return;
    const dragged = press.gesture.up();
    const session = active;
    this.#release();
    if (!dragged || !session) return;
    // The click that follows a drag is not a click on the item.
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    press.element.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => press.element.removeEventListener('click', swallow, { capture: true }), 0);
    const target = session.target;
    this.#end(session, false);
    if (!target) return;
    const holder = this.#doc.activeElement;
    const inside = holder instanceof HTMLElement && press.element.contains(holder) ? holder : null;
    // A hold put the item's pane in the background, and its focus went elsewhere: it still follows the item.
    const displaced = !session.source.displayed;
    void this.#commit(session, target, displaced ? session.focused : inside, displaced ? holder : null);
  }

  #cancelPress(announce = false): void {
    const session = active;
    this.#press?.gesture.cancel();
    this.#release();
    if (session && session.mode === 'pointer') this.#end(session, announce);
  }

  /** The list and index under the pointer: the innermost list that takes this item, else the nearest. */
  #hit(session: Session, point: { x: number; y: number }): Target | null {
    const accepts = (list: SortableList | null): list is SortableList =>
      !!list && !list.disabled && (list === session.source || (!!session.source.connect && list.connect === session.source.connect)) && !session.element.contains(list.container);
    let node = this.#doc.elementFromPoint(point.x, point.y)?.closest(`[${SORTABLE_LIST_ATTR}]`) ?? null;
    let list: SortableList | null = null;
    while (node && !list) {
      const candidate = sortableListOf(node);
      if (accepts(candidate)) list = candidate;
      else node = node.parentElement?.closest(`[${SORTABLE_LIST_ATTR}]`) ?? null;
    }
    if (!list) {
      // The source's own list may be hidden since a hold: it then measures nothing, at the page's corner.
      const peers = session.source.#peers().filter((peer) => accepts(peer) && peer.displayed);
      list =
        peers.find((peer) => {
          const box = this.#geometry(peer, session).box;
          return point.x >= box.left - NEAR && point.x <= box.right + NEAR && point.y >= box.top - NEAR && point.y <= box.bottom + NEAR;
        }) ?? null;
    }
    if (!list) return null;
    const { rects } = this.#geometry(list, session);
    return { list, index: insertionIndex(rects, point, list.orientation, list.rtl) };
  }

  /** The items' boxes, the dragged one left out; cached per list until a scroll or resize. */
  #geometry(list: SortableList, session: Session): { items: HTMLElement[]; rects: SortableRect[]; box: SortableRect } {
    const cached = this.#rects.get(list);
    if (cached) return cached;
    const items = list.items().filter((element) => element !== session.element);
    const geometry = { items, rects: items.map(rectOf), box: rectOf(list.container) };
    this.#rects.set(list, geometry);
    return geometry;
  }

  #showLine(session: Session): void {
    const target = session.target;
    if (!target) {
      session.preview.line(session.element, null);
      return;
    }
    const { rects, box } = this.#geometry(target.list, session);
    session.preview.line(session.element, indicatorAt(rects, target.index, target.list.orientation, box, target.list.rtl));
  }

  /** While dragging, scroll whatever scrolls under the pointer when it nears an edge. */
  #scrollLoop(): void {
    const win = this.#doc.defaultView;
    if (!win?.requestAnimationFrame) return;
    const tick = () => {
      if (!active || active.mode !== 'pointer') return;
      if (this.#autoScroll(this.#pointer) || performance.now() < this.#settleUntil) {
        this.#rects.clear();
        this.#drag(this.#pointer);
      }
      this.#frame = win.requestAnimationFrame(tick);
    };
    this.#frame = win.requestAnimationFrame(tick);
  }

  #autoScroll(point: { x: number; y: number }): boolean {
    const win = this.#doc.defaultView;
    if (!win) return false;
    const speed = (distance: number) => Math.ceil(SCROLL_STEP * (1 - Math.max(0, distance) / SCROLL_EDGE));
    let element: Element | null = this.#doc.elementFromPoint(point.x, point.y);
    let scrolled = false;
    while (element && element !== this.#doc.documentElement) {
      const style = win.getComputedStyle(element);
      const box = element.getBoundingClientRect();
      const y = /(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight;
      const x = /(auto|scroll)/.test(style.overflowX) && element.scrollWidth > element.clientWidth;
      const dy = !y ? 0 : point.y - box.top < SCROLL_EDGE ? -speed(point.y - box.top) : box.bottom - point.y < SCROLL_EDGE ? speed(box.bottom - point.y) : 0;
      const dx = !x ? 0 : point.x - box.left < SCROLL_EDGE ? -speed(point.x - box.left) : box.right - point.x < SCROLL_EDGE ? speed(box.right - point.x) : 0;
      if (dx || dy) {
        const top = element.scrollTop;
        const left = element.scrollLeft;
        element.scrollBy(dx, dy);
        scrolled ||= element.scrollTop !== top || element.scrollLeft !== left;
      }
      element = element.parentElement;
    }
    const dy = point.y < SCROLL_EDGE ? -speed(point.y) : win.innerHeight - point.y < SCROLL_EDGE ? speed(win.innerHeight - point.y) : 0;
    if (dy) {
      const top = win.scrollY;
      win.scrollBy(0, dy);
      scrolled ||= win.scrollY !== top;
    }
    return scrolled;
  }

  /* ----- the session ----- */

  #begin(element: HTMLElement, mode: 'pointer' | 'keyboard', show = true): Session | null {
    const at = this.itemAt(element);
    if (!at || active) return null;
    const holder = this.#doc.activeElement;
    const session: Session = {
      source: this as SortableList,
      element,
      item: at.item,
      from: { list: this.list, index: at.index },
      label: this.labelOf(at.item, element),
      mode,
      focused: holder instanceof HTMLElement && element.contains(holder) ? holder : null,
      preview: new SortablePreview(this.#doc, this.#options.scope ?? 'sortable'),
      target: null,
    };
    if (!show) return session;
    active = session;
    this.#rects.clear();
    element.setAttribute(SORTABLE_DRAGGING_ATTR, mode);
    return session;
  }

  /** End the session; `announce` says the move was abandoned (Escape, a cancelled pointer). */
  #end(session: Session, announce: boolean): void {
    if (active !== session) return;
    // The source list owns the session's frame and geometry, whichever list ends it.
    if (session.source !== (this as SortableList)) {
      session.source.#end(session, announce);
      return;
    }
    active = null;
    if (this.#frame !== undefined) this.#doc.defaultView?.cancelAnimationFrame(this.#frame);
    this.#frame = undefined;
    this.#restOn(null);
    this.#settleUntil = 0;
    session.element.removeAttribute(SORTABLE_DRAGGING_ATTR);
    session.preview.remove();
    this.#rects.clear();
    if (announce) this.#announce(session.source.messages.cancelled(this.#about(session, { list: session.source, index: session.from.index })));
  }

  #release(): void {
    if (this.#press?.hold) clearTimeout(this.#press.hold);
    const press = this.#press;
    this.#press = null;
    if (press?.element.hasPointerCapture?.(press.pointerId)) press.element.releasePointerCapture(press.pointerId);
    this.#releasers.splice(0).map((off) => off());
  }

  #on(target: EventTarget, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions): () => void {
    target.addEventListener(type, handler, options);
    return () => target.removeEventListener(type, handler, options);
  }

  #listen(target: EventTarget, type: string, handler: (event: Event) => void): void {
    this.#disposers.push(this.#on(target, type, handler));
  }
}

import type { CoreApi } from '@mintplayer/ui-core/component';
import { covers, PinchGesture, toContent, wheelFactor, wheelPixels, windowOf, zoomedAt, View } from '@mintplayer/ui-core/pan-zoom';
import { rovingTarget } from '@mintplayer/ui-core/roving';
import { connectFrom, flowCommands, groupCommands, kindCommands, type FlowCommand } from './commands';
import { FLOW_LEAST_ZOOM, FLOW_MOST_ZOOM, type FlowCarry, type FlowEditor, type FlowMarks, type FlowState } from './editor';
import type { FlowchartEvents, FlowchartInputs, FlowchartState } from './flowchart.core';
import { findConnection, Rect } from './generated/document';
import type { Draft } from './generated/edit';
import { bendIndex, nearestPiece, type Drawn } from './generated/line';
import type { Anchor, Node, Scene } from './generated/scene';
import { shapePath, textBox } from './generated/shapes';
import { nearestPort, nodeAt, snapped, toGrid, touching, type Guide } from './generated/spatial';
import { FlowMenus } from './menu';
import type { FlowEnd, FlowPoint } from './types';
import { boxStyle, quoted, sceneTransform } from './view';

export type FlowchartApi = CoreApi<FlowchartInputs, FlowchartState, FlowchartEvents>;

/** Px on the screen: a press belongs to what is this near. Twice this is the 24 px of WCAG 2.5.8. */
const REACH = 12;
/** Under this zoom two ports of a block can be nearer than 24 px: they are no targets, and the toolbar connects instead. */
const PORT_ZOOM = 0.5;
const THRESHOLD = 4;
const HOLD_MS = 500;

/** What is under the pointer, and stays until it is let go. */
type Gesture =
  | { readonly type: 'press'; readonly hit: Hit }
  | { readonly type: 'pan'; readonly from: View }
  | { readonly type: 'rubber'; readonly from: FlowPoint; readonly add: boolean }
  | { readonly type: 'move'; readonly ids: readonly string[]; readonly rect: Rect; readonly others: Rect[]; draft: Draft<unknown> | null; onto: string | null }
  | { readonly type: 'resize'; readonly id: string; readonly corner: string; readonly rect: Rect; draft: Draft<unknown> | null; next: Rect }
  | { readonly type: 'bend'; readonly id: string; readonly at: number; readonly added: boolean; points: FlowPoint[] | null }
  | { readonly type: 'connect'; readonly from: Anchor; readonly mode: ConnectMode; target: Anchor | null };
type ConnectMode = { readonly type: 'connect'; readonly from: FlowEnd; readonly target: null } | { readonly type: 'reconnect'; readonly connection: string; readonly end: 'from' | 'to'; readonly target: null };

type Hit =
  | { readonly of: 'grip'; readonly name: string }
  | { readonly of: 'port'; readonly anchor: Anchor }
  | { readonly of: 'block'; readonly node: Node }
  | { readonly of: 'group'; readonly id: string }
  | { readonly of: 'line'; readonly id: string }
  | { readonly of: 'nothing' };

const endOf = (a: Anchor): FlowEnd => ({ block: a.node, port: a.port });

/**
 * A `<bs-flowchart>` that is attached. While a gesture is under way it writes to the DOM, once per frame, and at the end it commits the
 * same values: the render that follows finds what is there already. A render for another reason during a gesture writes the
 * state's values; a MutationObserver runs before the next frame and paints the gesture again (S2).
 */
export class FlowSurface {
  readonly #api: FlowchartApi;
  readonly #host: HTMLElement;
  readonly #surface: HTMLElement;
  readonly #scene: HTMLElement;
  readonly #menus: FlowMenus;
  readonly #pinch = new PinchGesture();
  readonly #rendered: MutationObserver;
  readonly #sized: ResizeObserver | null;
  #release: () => void = () => undefined;
  /** The view on the screen, which is ahead of the state while it moves. */
  #view: View;
  #zoomedOut = false;
  #settle: ReturnType<typeof setTimeout> | undefined;
  #hold: ReturnType<typeof setTimeout> | undefined;
  #frame = 0;
  #gesture: Gesture | null = null;
  #pointer = -1;
  /** Client px: where the press began and where the pointer is. */
  #from: FlowPoint = { x: 0, y: 0 };
  #at: FlowPoint = { x: 0, y: 0 };
  #keepAspect = false;
  #touch = false;
  /** A long press opened the menu, and the finger is still down. */
  #wasHeld = false;
  /** What an unfinished gesture shows instead of the state. */
  #preview: { scene: Scene; lines: Map<string, Drawn>; ids: readonly string[] } | null = null;
  #wantFocus: { block: string | null } | null = null;
  /** The bend that Alt with an arrow moves, of the selected connection. */
  #bend = 0;
  readonly #written = new WeakMap<Element, Map<string, { value: string; read: string }>>();

  constructor(api: FlowchartApi) {
    this.#api = api;
    this.#host = api.host;
    this.#surface = api.host.querySelector<HTMLElement>('.flow-surface')!;
    this.#scene = api.host.querySelector<HTMLElement>('.flow-scene')!;
    this.#view = this.#state.view;
    this.#menus = new FlowMenus({
      host: api.host,
      signal: api.signal,
      menu: () => api.state().menu,
      setMenu: (menu) => api.setState({ menu }),
      ask: (command) => this.#ask(command),
      resize: (id, width, height) => {
        const r = this.#editor.node(id)?.rect;
        if (r) this.#editor.resize(id, { x: r.x, y: r.y, width, height });
      },
      restore: () => this.focus(),
    });
    this.#rendered = new MutationObserver(() => this.#afterRender());
    this.#rendered.observe(api.host, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'd', 'data-flow-id', 'data-flow-menu', 'data-flow-editing'] });
    this.#sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.#measure());
    this.#sized?.observe(this.#surface);
    this.#listen();
    this.bind();
    this.#measure();
  }

  get #editor(): FlowEditor {
    return this.#api.state().editor;
  }
  get #state(): FlowState {
    return this.#editor.snapshot;
  }

  /** Follows the editor in the state: at the start, and when the app gives another one. */
  bind(): void {
    this.#release();
    const editor = this.#editor;
    let view = editor.snapshot.view;
    let selection = editor.snapshot.selection;
    this.#view = view;
    const own = !this.#api.inputs().editor;
    const show = () => {
      const snapshot = editor.snapshot;
      this.#api.setState({ snapshot, ...(own && { chart: editor.chart }) });
      if (snapshot.view !== view) {
        view = snapshot.view;
        this.#paintView(view, false);
      }
      if (snapshot.selection !== selection) {
        selection = snapshot.selection;
        this.#bend = 0;
        this.#api.emit('selectChange', selection);
      }
    };
    const stops = [
      editor.subscribe(show),
      editor.announcer.subscribe(() => this.#api.setState({ said: editor.announcer.snapshot.text })),
      editor.onEdit((edit) => this.#api.emit('chartEdit', edit)),
      editor.onMark((marks) => this.#mark(marks)),
      editor.onCarry((carry) => this.#carry(carry)),
    ];
    this.#release = () => stops.forEach((stop) => stop());
    this.#api.setState({ snapshot: editor.snapshot, said: editor.announcer.snapshot.text });
    this.#mark(editor.marks);
    this.#follow();
  }

  dispose(): void {
    // An unfinished drag must not leave its picture to the next attach.
    this.#abandon();
    this.#release();
    this.#rendered.disconnect();
    this.#sized?.disconnect();
    clearTimeout(this.#settle);
    clearTimeout(this.#hold);
    cancelAnimationFrame(this.#frame);
    this.#editor.setView(this.#view);
    this.#api.setState({ menu: null, said: '' });
  }

  /** Focus on the block the keyboard is at, as soon as it is there. */
  focus(): void {
    this.#wantFocus = { block: this.#state.focus };
    this.#giveFocus();
  }

  // --- size and view ---

  #measure(): void {
    const { clientWidth: width, clientHeight: height } = this.#surface;
    if (!width || !height) return;
    const first = !this.#state.size.width;
    // The scroll position of the page without script has no meaning any more.
    this.#surface.scrollTo?.(0, 0);
    this.#editor.setSize(width, height);
    const { x, y, zoom } = this.#state.view;
    if (first && x === 0 && y === 0 && zoom === 1) this.#editor.fit();
    this.#follow();
  }

  #write(el: Element | null | undefined, name: string, value: string): void {
    if (!el) return;
    const style = (el as HTMLElement).style;
    const css = name !== 'd' && name !== 'x' && name !== 'y';
    const read = () => (css ? style.getPropertyValue(name) : (el.getAttribute(name) ?? ''));
    // Compared with what the browser made of the last write: this also runs from the observer that sees these very writes.
    const had = this.#written.get(el)?.get(name);
    if (read() === value || (had?.value === value && had.read === read())) return;
    if (css) style.setProperty(name, value);
    else el.setAttribute(name, value);
    if (!this.#written.has(el)) this.#written.set(el, new Map());
    this.#written.get(el)!.set(name, { value, read: read() });
  }

  #paintScene(): void {
    if (!this.#state.size.width) return;
    this.#write(this.#scene, 'transform', sceneTransform(this.#view));
    this.#write(this.#scene, '--flow-zoom', String(this.#view.zoom));
  }

  /** Shows a view at once. Committed when it has been still for a moment, unless it came from the state. */
  #paintView(view: View, commit = true): void {
    this.#zoomedOut = view.zoom < this.#view.zoom;
    this.#view = view;
    this.#paintScene();
    this.#follow();
    if (commit) this.#editor.showView(view);
    clearTimeout(this.#settle);
    this.#settle = setTimeout(() => {
      this.#editor.setView(this.#view);
      this.#follow(true);
    }, 120);
  }
  #commitView(): void {
    clearTimeout(this.#settle);
    this.#editor.setView(this.#view);
  }

  /**
   * Changes what is rendered only when the window itself leaves the rendered box. Zooming out takes half a window more on each side, so
   * from 100 % to 25 % the box changes twice and not at every step. `still`: a box from further out is made smaller once the view rests.
   */
  #follow(still = false): void {
    const { width, height } = this.#state.size;
    if (!width) return;
    const { box } = this.#api.state();
    if (box && covers(box, windowOf(this.#view, width, height, 0)) && !(still && box.width * this.#view.zoom > 3 * width + 600)) return;
    this.#api.setState({ box: windowOf(this.#view, width, height, this.#zoomedOut ? Math.max(width, height) / 2 : 300) });
  }

  #content(at: FlowPoint): { x: number; y: number } {
    const box = this.#surface.getBoundingClientRect();
    const p = toContent(this.#view, at.x - box.left, at.y - box.top);
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }
  #client(p: FlowPoint): FlowPoint {
    const box = this.#surface.getBoundingClientRect();
    return { x: box.left + this.#view.x + p.x * this.#view.zoom, y: box.top + this.#view.y + p.y * this.#view.zoom };
  }
  #reach(px = REACH): number {
    return Math.round(px / this.#view.zoom);
  }

  // --- after a render ---

  #afterRender(): void {
    this.#paintScene();
    this.#paintPreview();
    this.#mark(this.#editor.marks);
    this.#menus.settle();
    const field = this.#editing();
    if (field && !field.dataset['flowReady']) {
      field.dataset['flowReady'] = 'true';
      field.focus({ preventScroll: true });
      field.select();
      this.#grow(field);
    }
    this.#giveFocus();
  }

  #giveFocus(): void {
    const want = this.#wantFocus;
    if (!want || this.#editing() || this.#api.state().menu) return;
    const el = want.block ? this.#blockEl(want.block) : this.#surface;
    if (!el) return;
    this.#wantFocus = null;
    el.focus({ preventScroll: true });
  }

  #blockEl(id: string): HTMLElement | null {
    return this.#scene.querySelector<HTMLElement>(`.flow-block[data-flow-id="${quoted(id)}"]`);
  }
  #lineEl(id: string): SVGGElement | null {
    return this.#scene.querySelector<SVGGElement>(`.flow-line[data-flow-line="${quoted(id)}"]`);
  }

  // --- marks ---

  #mark({ active = [], errors = {} }: FlowMarks): void {
    const on = new Set(active);
    this.#scene.querySelectorAll('.flow-block[data-active], .flow-line[data-active]').forEach((el) => {
      if (!on.has(el.getAttribute('data-flow-id') ?? el.getAttribute('data-flow-line') ?? '')) el.removeAttribute('data-active');
    });
    this.#scene.querySelectorAll('.flow-block[data-error], .flow-line[data-error]').forEach((el) => {
      if (!((el.getAttribute('data-flow-id') ?? el.getAttribute('data-flow-line') ?? '') in errors)) {
        el.removeAttribute('data-error');
        el.removeAttribute('title');
      }
    });
    const each = (id: string) => this.#blockEl(id) ?? this.#lineEl(id);
    on.forEach((id) => {
      const el = each(id);
      if (el && !el.hasAttribute('data-active')) el.setAttribute('data-active', '');
    });
    Object.entries(errors).forEach(([id, text]) => {
      const el = each(id);
      if (!el || (el.hasAttribute('data-error') && el.getAttribute('title') === text)) return;
      el.setAttribute('data-error', '');
      el.setAttribute('title', text);
    });
    this.#describe();
  }

  /** The marks of the block with the focus, as its description. Not announced: 60 changes a second can't be. */
  #describe(): void {
    const el = this.#host.querySelector('.flow-mark-text');
    const { focus } = this.#state;
    const { active, errors } = this.#editor.marks;
    const m = this.#editor.messages;
    const text = focus ? [active?.includes(focus) ? m.active : '', errors?.[focus] ? `${m.error}: ${errors[focus]}` : ''].filter(Boolean).join(', ') : '';
    if (el && el.textContent !== text) el.textContent = text;
  }

  // --- listening ---

  #listen(): void {
    const options = { signal: this.#api.signal };
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement, name: K, listener: (event: HTMLElementEventMap[K]) => void, more: AddEventListenerOptions = {}) =>
      el.addEventListener(name, listener, { ...options, ...more });
    const surface = this.#surface;
    on(surface, 'pointerdown', (event) => this.#down(event));
    on(surface, 'pointermove', (event) => this.#move(event));
    on(surface, 'pointerup', (event) => this.#up(event));
    on(surface, 'pointercancel', (event) => {
      this.#pinch.up(event.pointerId);
      if (event.pointerId === this.#pointer) this.#abandon();
    });
    // The capture is gone without a pointerup: another element took it, or the window lost it.
    on(surface, 'lostpointercapture', (event) => {
      if (event.pointerId === this.#pointer) this.#abandon();
    });
    on(surface, 'dblclick', (event) => this.#double(event));
    on(surface, 'wheel', (event) => this.#wheel(event), { passive: false });
    on(surface, 'contextmenu', (event) => this.#contextmenu(event));
    // After a long press the browser would still press the mouse at the release, which takes the focus from the menu.
    on(surface, 'touchend', (event) => {
      if (this.#wasHeld) event.preventDefault();
    }, { passive: false });
    // Safari's own pinch would zoom the page as well.
    surface.addEventListener('gesturestart', (event) => event.preventDefault(), options);
    on(this.#host, 'click', (event) => this.#click(event));
    on(this.#host, 'keydown', (event) => this.#keydown(event));
    // On the document: a drag may begin while nothing in the chart has the focus.
    this.#host.ownerDocument.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.#gesture || this.#gesture.type === 'press') return;
      event.preventDefault();
      event.stopPropagation();
      this.#abandon();
      this.#editor.say(this.#editor.messages.cancelled);
    }, { ...options, capture: true });
    on(this.#host, 'keyup', (event) => {
      // A move by key is one undo step from the press to the release.
      if (event.key === 'Alt' || event.key.startsWith('Arrow')) this.#editor.seal();
    });
    on(this.#host, 'focusin', (event) => {
      const id = (event.target as Element).closest?.('.flow-block')?.getAttribute('data-flow-id');
      if (id && id !== this.#state.focus) this.#editor.focusOn(id);
      this.#describe();
    });
    on(this.#host, 'focusout', (event) => {
      if (event.target === this.#editing()) this.#finishText(true);
    });
    on(this.#host, 'input', (event) => {
      if (event.target === this.#editing()) this.#grow(event.target as HTMLTextAreaElement);
    });
    const text = (event: ClipboardEvent) => !(event.target as Element).closest?.('input, textarea, [contenteditable]');
    on(this.#host, 'copy', (event) => {
      if (text(event)) this.#toClipboard(event, false);
    });
    on(this.#host, 'cut', (event) => {
      if (text(event)) this.#toClipboard(event, true);
    });
    on(this.#host, 'paste', (event) => {
      const pasted = text(event) && !this.#editor.readonly ? event.clipboardData?.getData('text/plain') : '';
      if (!pasted) return;
      event.preventDefault();
      if (this.#editor.paste(pasted)) this.focus();
    });
  }

  // --- what is under the pointer ---

  #hit(at: FlowPoint, target: Element | null): Hit {
    const editor = this.#editor;
    const p = this.#content(at);
    const { scene } = editor;
    const grip = target?.closest('[data-flow-grip]');
    if (grip) return { of: 'grip', name: grip.getAttribute('data-flow-grip')! };
    if (!editor.readonly && this.#view.zoom >= PORT_ZOOM) {
      const anchor = nearestPort(scene, p.x, p.y, this.#reach(), () => true);
      if (anchor && !editor.node(anchor.node)?.folded) return { of: 'port', anchor };
    }
    const node = nodeAt(scene, p.x, p.y);
    if (node) return { of: 'block', node };
    const head = target?.closest('.flow-frame-head')?.closest('[data-flow-group]');
    if (head) return { of: 'group', id: head.getAttribute('data-flow-group')! };
    const line = this.#lineAt(p, this.#reach());
    return line ? { of: 'line', id: line } : { of: 'nothing' };
  }

  #lineAt(p: FlowPoint, reach: number, without = ''): string | null {
    const near = this.#editor.scene.edges
      .filter((e) => e.source.node !== without && e.target.node !== without)
      .map((e) => nearestPiece(e.id, [...this.#editor.routeOf(e.id)], p.x, p.y))
      .filter((h) => h.far <= reach)
      .sort((a, b) => a.far - b.far)[0];
    return near?.id ?? null;
  }

  // --- pointer ---

  #down(event: PointerEvent): void {
    const target = event.target as Element;
    // The app's own controls in a block, the text field, and our buttons keep their press.
    if (target.closest('button, a, input, select, textarea, [contenteditable], label')) return;
    if (event.pointerType === 'touch') {
      this.#pinch.down(event.pointerId, event.clientX, event.clientY);
      if (this.#pinch.pinching) {
        this.#abandon();
        return;
      }
    }
    if (this.#gesture || (event.button !== 0 && event.button !== 1)) return;
    this.#touch = event.pointerType === 'touch';
    this.#wasHeld = false;
    this.#pointer = event.pointerId;
    this.#from = this.#at = { x: event.clientX, y: event.clientY };
    const hit = this.#hit(this.#from, target);
    this.#gesture = event.button === 1 ? { type: 'pan', from: this.#view } : { type: 'press', hit };
    // The middle button would scroll the page, and a press would select text.
    if (event.pointerType !== 'touch') event.preventDefault();
    this.#surface.setPointerCapture(event.pointerId);
    clearTimeout(this.#hold);
    if (this.#touch) this.#hold = setTimeout(() => this.#held(hit), HOLD_MS);
  }

  #move(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      const step = this.#pinch.move(event.pointerId, event.clientX, event.clientY);
      if (step) {
        const box = this.#surface.getBoundingClientRect();
        const moved = new View(this.#view.x + step.dx, this.#view.y + step.dy, this.#view.zoom);
        this.#paintView(zoomedAt(moved, moved.zoom * step.scale, step.x - box.left, step.y - box.top, FLOW_LEAST_ZOOM, FLOW_MOST_ZOOM));
        return;
      }
    }
    if (!this.#gesture || event.pointerId !== this.#pointer) return;
    this.#at = { x: event.clientX, y: event.clientY };
    this.#keepAspect = event.shiftKey;
    if (this.#gesture.type === 'press') {
      if (Math.hypot(this.#at.x - this.#from.x, this.#at.y - this.#from.y) < THRESHOLD) return;
      clearTimeout(this.#hold);
      this.#gesture = this.#begin(this.#gesture.hit, event);
      this.#host.setAttribute('data-flow-gesture', this.#gesture.type);
    }
    this.#schedule();
  }

  #schedule(): void {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      this.#draw();
    });
  }

  /** What a press becomes once it moves. */
  #begin(hit: Hit, event: PointerEvent): Gesture {
    const editor = this.#editor;
    const { selection, mode } = this.#state;
    const pan: Gesture = { type: 'pan', from: this.#view };
    if (hit.of === 'nothing' || mode.type === 'several') {
      if (event.shiftKey || mode.type === 'several') return { type: 'rubber', from: this.#content(this.#from), add: event.shiftKey || mode.type === 'several' };
      return pan;
    }
    if (editor.readonly || mode.type === 'place' || mode.type === 'move' || mode.type === 'bend') return pan;
    if (hit.of === 'grip') return this.#beginGrip(hit.name) ?? pan;
    if (hit.of === 'port') return { type: 'connect', from: hit.anchor, mode: { type: 'connect', from: endOf(hit.anchor), target: null }, target: null };
    if (hit.of === 'line') {
      const edge = editor.edge(hit.id);
      // A finger that starts on a line wants to move the chart, unless the line was chosen first.
      if (!edge || (this.#touch && !selection.connections.includes(hit.id))) return pan;
      editor.select({ connections: [hit.id] });
      const p = this.#content(this.#from);
      return { type: 'bend', id: hit.id, at: bendIndex(edge, [...editor.routeOf(hit.id)], p.x, p.y), added: true, points: null };
    }
    const id = hit.of === 'block' ? hit.node.id : hit.id;
    const chosen = selection.blocks.includes(id);
    if (this.#touch && !chosen && hit.of === 'block') return pan;
    if (hit.of === 'block' && !chosen) editor.select({ blocks: [id] }, event.ctrlKey || event.metaKey ? 'add' : 'only');
    if (hit.of === 'block') editor.focusOn(id);
    return this.#beginMove(hit.of === 'group' ? [id] : [...editor.snapshot.selection.blocks]);
  }

  #beginMove(ids: readonly string[]): Gesture {
    const { scene, level } = this.#editor;
    // Everything that goes along: a group stands for what is in it.
    const moving = new Set(this.#editor.moved(ids, 1, 0).patches.flatMap((p) => (p.tag === 'BlockPatch' && p.after ? [p.after.id] : [])));
    const goes = (n: Node) => moving.has(n.id) || ids.includes(n.id);
    const rects = scene.nodes.filter(goes).map((n) => n.rect);
    const x = Math.min(...rects.map((r) => r.x));
    const y = Math.min(...rects.map((r) => r.y));
    const rect = new Rect(x, y, Math.max(...rects.map((r) => r.right)) - x, Math.max(...rects.map((r) => r.bottom)) - y);
    const near = level.blocks.length > 200 ? this.#api.state().box : null;
    const others = scene.nodes.filter((n) => !goes(n) && (!near || (n.rect.x < near.x + near.width && n.rect.right > near.x && n.rect.y < near.y + near.height && n.rect.bottom > near.y))).map((n) => n.rect);
    return { type: 'move', ids, rect, others, draft: null, onto: null };
  }

  #beginGrip(name: string): Gesture | null {
    const { blocks, connections } = this.#state.selection;
    const node = blocks.length === 1 ? this.#editor.node(blocks[0]) : null;
    if (node) return { type: 'resize', id: node.id, corner: name, rect: node.rect, draft: null, next: node.rect };
    const edge = connections.length === 1 ? this.#editor.edge(connections[0]) : null;
    if (!edge) return null;
    if (name.startsWith('bend:')) return { type: 'bend', id: edge.id, at: Number(name.slice(5)), added: false, points: null };
    const end = name as 'from' | 'to';
    return { type: 'connect', from: end === 'to' ? edge.source : edge.target, mode: { type: 'reconnect', connection: edge.id, end, target: null }, target: null };
  }

  /** One frame of the gesture. */
  #draw(): void {
    const g = this.#gesture;
    if (!g || g.type === 'press') return;
    const editor = this.#editor;
    const dx = this.#at.x - this.#from.x;
    const dy = this.#at.y - this.#from.y;
    if (g.type === 'pan') return this.#paintView(new View(g.from.x + dx, g.from.y + dy, this.#view.zoom));
    const p = this.#content(this.#at);
    const start = this.#content(this.#from);
    if (g.type === 'rubber') {
      const r = this.#rubber(g.from, p);
      return this.#overlay('rubber', `M ${r.x} ${r.y} h ${r.width} v ${r.height} h ${-r.width} Z`);
    }
    if (g.type === 'move') {
      const free = new Rect(g.rect.x + p.x - start.x, g.rect.y + p.y - start.y, g.rect.width, g.rect.height);
      const snap = snapped(free, g.others, this.#grid, this.#reach(6));
      g.draft = editor.moved(g.ids, free.x + snap.dx - g.rect.x, free.y + snap.dy - g.rect.y);
      this.#showDraft(g.draft, g.ids);
      this.#guides(snap.guides);
      // A loose block over a line goes into it.
      const loose = g.ids.length === 1 && editor.isLoose(g.ids[0]) && !editor.node(g.ids[0])?.folded;
      const onto = loose ? this.#lineAt({ x: free.centerX, y: free.centerY }, this.#reach(20)) : null;
      if (onto !== g.onto) {
        this.#hint(g.onto, onto);
        g.onto = onto;
      }
      return;
    }
    if (g.type === 'resize') {
      g.next = this.#resized(g.rect, g.corner, p.x - start.x, p.y - start.y);
      g.draft = editor.resized(g.id, g.next);
      return this.#showDraft(g.draft, [g.id]);
    }
    if (g.type === 'bend') {
      const c = findConnection(editor.level, g.id);
      const edge = editor.edge(g.id);
      if (!c || !edge) return;
      const at = { x: toGrid(p.x, this.#grid), y: toGrid(p.y, this.#grid) };
      g.points = g.added ? [...c.waypoints.slice(0, g.at), at, ...c.waypoints.slice(g.at)] : c.waypoints.map((w, i) => (i === g.at ? at : w));
      return this.#showDraft(editor.bent(g.id, g.points), [edge.source.node]);
    }
    const target = nearestPort(editor.scene, p.x, p.y, this.#reach(24), (block, port) => editor.fits(g.mode, { block, port }) === true) ?? this.#portOf(g.mode, p);
    g.target = target;
    const to = target ?? p;
    this.#overlay('draft', `M ${g.from.x} ${g.from.y} L ${to.x} ${to.y}`);
    this.#overlay('target', target ? `M ${target.x - 9} ${target.y} a 9 9 0 1 0 18 0 a 9 9 0 1 0 -18 0` : '');
  }

  get #grid(): number {
    return this.#editor.options.grid ?? 10;
  }

  /** On a block and not near a port of it: its first port that fits. */
  #portOf(mode: ConnectMode, p: FlowPoint): Anchor | null {
    const node = nodeAt(this.#editor.scene, p.x, p.y);
    return node ? nearestPort(this.#editor.scene, p.x, p.y, Math.max(node.rect.width, node.rect.height), (block, port) => block === node.id && this.#editor.fits(mode, { block, port }) === true) : null;
  }

  #resized(r: Rect, corner: string, dx: number, dy: number): Rect {
    const west = corner.includes('w');
    const north = corner.includes('n');
    let width = Math.max(24, toGrid(r.width + (west ? -dx : dx), this.#grid));
    let height = Math.max(24, toGrid(r.height + (north ? -dy : dy), this.#grid));
    if (this.#keepAspect) {
      const by = Math.max(width / r.width, height / r.height);
      width = Math.round(r.width * by);
      height = Math.round(r.height * by);
    }
    return new Rect(west ? r.right - width : r.x, north ? r.bottom - height : r.y, width, height);
  }

  #rubber(a: FlowPoint, b: FlowPoint): Rect {
    return new Rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  }

  #overlay(name: 'guides' | 'draft' | 'target' | 'rubber' | 'ghost', d: string): void {
    this.#scene.querySelector(`.flow-${name}`)?.setAttribute('d', d);
  }
  #guides(guides: readonly Guide[]): void {
    this.#overlay('guides', guides.map((g) => (g.vertical ? `M ${g.at} ${g.from} V ${g.to}` : `M ${g.from} ${g.at} H ${g.to}`)).join(' '));
  }
  #hint(old: string | null, next: string | null): void {
    if (old) this.#lineEl(old)?.removeAttribute('data-onto');
    if (next) this.#lineEl(next)?.setAttribute('data-onto', '');
  }

  // --- showing what isn't in the state ---

  #showDraft(draft: Draft<unknown>, ids: readonly string[]): void {
    const changed = draft.patches.flatMap((p) => (p.tag === 'BlockPatch' && p.after ? [p.after.id] : []));
    this.#preview = { ...this.#editor.preview(draft, [...new Set([...ids, ...changed])]), ids };
    this.#paintPreview();
  }

  #paintPreview(): void {
    if (!this.#preview) return;
    this.#paintNodes(this.#preview.scene, this.#preview.lines);
  }

  #paintNodes(scene: Scene, lines: ReadonlyMap<string, Drawn>): void {
    const old = this.#editor.scene;
    scene.nodes.forEach((n, i) => {
      // Only what differs from the state, or did in the frame before.
      if (n.rect === old.nodes[i]?.rect || same(n.rect, old.nodes[i]?.rect)) {
        if (!this.#painted.has(n.id)) return;
      }
      this.#painted.add(n.id);
      const el = this.#blockEl(n.id);
      if (!el) return;
      Object.entries(boxStyle(n.rect)).forEach(([name, value]) => this.#write(el, name, value));
      if (!same(size(n.rect), size(old.nodes[i]?.rect))) this.#paintShape(el, n);
    });
    scene.frames.forEach((f) => {
      const el = this.#scene.querySelector(`.flow-frame[data-flow-group="${quoted(f.id)}"]`);
      if (el) Object.entries(boxStyle(f.rect)).forEach(([name, value]) => this.#write(el, name, value));
    });
    lines.forEach((line, id) => this.#paintLine(id, line));
    // A line that went round a dragged block a moment ago, and has no need to now.
    const edges = [...this.#detours].filter((id) => !lines.has(id)).map((id) => this.#editor.edge(id));
    edges.forEach((e) => e && this.#paintLine(e.id, this.#editor.lineOf(e)));
    this.#detours = new Set(lines.keys());
  }
  /** What the frame before drew other than in the state. */
  readonly #painted = new Set<string>();
  #detours = new Set<string>();

  #paintShape(el: HTMLElement, n: Node): void {
    const { width, height } = n.rect;
    const t = textBox(n.shape, width, height);
    this.#write(el.querySelector('.flow-outline'), 'd', n.shape ? shapePath(n.shape, width, height) : '');
    const text = el.querySelector('.flow-text');
    this.#write(text, 'left', `${t.x}px`);
    this.#write(text, 'top', `${t.y}px`);
    this.#write(text, 'width', `${t.width}px`);
    this.#write(text, 'height', `${t.height}px`);
  }

  #paintLine(id: string, line: Drawn): void {
    const el = this.#lineEl(id);
    if (!el) return;
    this.#write(el.querySelector('.flow-path'), 'd', line.d);
    this.#write(el.querySelector('.flow-head'), 'd', line.head);
    const label = el.querySelector('.flow-label');
    this.#write(label, 'x', String(line.label.x));
    this.#write(label, 'y', String(line.label.y));
  }

  /** The state's own values back: no render comes, because the state didn't change. */
  #unpaint(): void {
    const preview = this.#preview;
    this.#preview = null;
    if (!preview) return;
    const { scene } = this.#editor;
    const edges = new Map(scene.edges.map((e) => [e.id, e]));
    const lines = new Map([...preview.lines.keys()].flatMap((id) => (edges.has(id) ? [[id, this.#editor.lineOf(edges.get(id)!)] as const] : [])));
    scene.nodes.filter((n) => this.#painted.has(n.id)).forEach((n) => {
      const el = this.#blockEl(n.id);
      if (!el) return;
      Object.entries(boxStyle(n.rect)).forEach(([name, value]) => this.#write(el, name, value));
      this.#paintShape(el, n);
    });
    this.#paintNodes(scene, lines);
    this.#painted.clear();
    this.#detours.clear();
  }

  /**
   * The values the committed state will render, now. The final routes differ from those of the drag (parallel lines are spread
   * after the drop), and a zoneless render may come a frame later.
   */
  #paintCommitted(ids: Iterable<string>): void {
    this.#preview = null;
    const { scene } = this.#editor;
    const edges = new Map(scene.edges.map((e) => [e.id, e]));
    this.#paintNodes(scene, new Map([...ids].flatMap((id) => (edges.has(id) ? [[id, this.#editor.lineOf(edges.get(id)!)] as const] : []))));
    this.#painted.clear();
    this.#detours.clear();
  }

  // --- the end of a gesture ---

  #up(event: PointerEvent): void {
    this.#pinch.up(event.pointerId);
    if (event.pointerId !== this.#pointer || !this.#gesture) return;
    clearTimeout(this.#hold);
    this.#at = { x: event.clientX, y: event.clientY };
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    // The last position may not have been drawn yet.
    this.#draw();
    const g = this.#gesture;
    this.#gesture = null;
    this.#pointer = -1;
    this.#clean();
    this.#finish(g, event);
  }

  #clean(): void {
    this.#host.removeAttribute('data-flow-gesture');
    (['guides', 'draft', 'target', 'rubber', 'ghost'] as const).forEach((name) => this.#overlay(name, ''));
  }

  #abandon(): void {
    clearTimeout(this.#hold);
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    const g = this.#gesture;
    if (!g) return;
    this.#gesture = null;
    this.#pointer = -1;
    if (g.type === 'move') this.#hint(g.onto, null);
    if (g.type === 'pan') this.#commitView();
    this.#clean();
    this.#unpaint();
  }

  #finish(g: Gesture, event: PointerEvent): void {
    const editor = this.#editor;
    if (g.type === 'press') return this.#tap(g.hit, event);
    if (g.type === 'pan') return this.#commitView();
    if (g.type === 'rubber') {
      const r = this.#rubber(g.from, this.#content(this.#at));
      const blocks = touching(editor.scene, r);
      const inside = new Set(blocks);
      editor.select({ blocks, connections: editor.scene.edges.filter((e) => inside.has(e.source.node) && inside.has(e.target.node)).map((e) => e.id) }, g.add ? 'add' : 'only');
      if (blocks[0]) editor.focusOn(blocks[0]);
      return this.focus();
    }
    if (g.type === 'connect') return this.#dropLine(g);
    const lines = [...(this.#preview?.lines.keys() ?? [])];
    let done = false;
    if (g.type === 'move') {
      this.#hint(g.onto, null);
      const id = g.ids[0];
      const at = g.draft?.chart.blocks.find((b) => b.id === id);
      done = g.onto && at ? editor.insertOn(g.onto, { block: id, x: at.x, y: at.y }) !== null : !!g.draft && editor.commit('move', g.draft);
    } else if (g.type === 'resize') {
      done = !!g.draft && editor.commit('resize', g.draft);
    } else if (g.points) {
      done = editor.setConnection(g.id, { waypoints: g.points }, 'waypoint');
      this.#bend = g.at;
    }
    if (done) this.#paintCommitted(lines);
    else this.#unpaint();
    this.focus();
  }

  #dropLine(g: Extract<Gesture, { type: 'connect' }>): void {
    const editor = this.#editor;
    const p = this.#content(this.#at);
    if (g.target) {
      const end = endOf(g.target);
      if (g.mode.type === 'connect') editor.connect(...this.#direction(g.mode.from, end));
      else editor.reconnect(g.mode.connection, g.mode.end, end);
      return this.focus();
    }
    // Let go on something that refuses: say why.
    const refused = nearestPort(editor.scene, p.x, p.y, this.#reach(24), () => true);
    if (refused || nodeAt(editor.scene, p.x, p.y)) {
      const why = refused ? editor.fits(g.mode, endOf(refused)) : editor.messages.refused.missing;
      if (why !== true) editor.refuse(why);
      return this.focus();
    }
    // On nothing, from an exit: a new block there.
    if (g.mode.type === 'connect' && editor.node(g.mode.from.block)?.ports.find((q) => q.id === g.from.port)?.direction !== 'in') {
      const from = g.mode.from;
      this.#menus.open(editor.messages.add, kindCommands(editor, (kind) => editor.addAfter(from, kind, p)), this.#at);
    }
  }

  /** From an entry the line is drawn backwards. */
  #direction(a: FlowEnd, b: FlowEnd): [FlowEnd, FlowEnd] {
    return this.#editor.node(a.block)?.ports.find((p) => p.id === a.port)?.direction === 'in' ? [b, a] : [a, b];
  }

  // --- taps ---

  #tap(hit: Hit, event: PointerEvent): void {
    const editor = this.#editor;
    const { mode, selection } = this.#state;
    const p = this.#content(this.#at);
    const more = event.ctrlKey || event.metaKey || event.shiftKey || mode.type === 'several';
    if (mode.type === 'place') {
      const onto = this.#lineAt(p, this.#reach());
      const id = onto ? editor.insertOn(onto, { kind: mode.kind, at: p }) : editor.add(mode.kind, p);
      if (id) editor.setMode({ type: 'idle' });
      return this.focus();
    }
    if (mode.type === 'move') {
      const g = this.#beginMove(mode.ids);
      if (g.type !== 'move') return;
      const dx = toGrid(p.x - Math.round(g.rect.width / 2), this.#grid) - g.rect.x;
      const dy = toGrid(p.y - Math.round(g.rect.height / 2), this.#grid) - g.rect.y;
      editor.setMode({ type: 'idle' });
      editor.move(mode.ids, dx, dy);
      return this.focus();
    }
    if (mode.type === 'bend') {
      this.#addBend(mode.connection, p);
      return editor.setMode({ type: 'idle' });
    }
    if (mode.type === 'connect' || mode.type === 'reconnect') {
      const connect = { ...mode, target: null } as ConnectMode;
      const target = nearestPort(editor.scene, p.x, p.y, this.#reach(24), (block, port) => editor.fits(connect, { block, port }) === true) ?? this.#portOf(connect, p);
      if (target) {
        const end = endOf(target);
        if (mode.type === 'connect' && this.#direction(mode.from, end)[0] === end) {
          if (editor.connect(end, mode.from)) editor.setMode({ type: 'idle' });
        } else editor.finish(end);
      } else if (hit.of === 'nothing') editor.cancel();
      else editor.refuse(hit.of === 'port' ? (editor.fits(connect, endOf(hit.anchor)) as string) : editor.messages.refused.missing);
      return this.focus();
    }
    editor.clearNotice();
    if (hit.of === 'port' && !more) {
      // Only on a block that is chosen already: the first tap on its edge chooses it.
      if (selection.blocks.includes(hit.anchor.node)) return editor.setMode({ type: 'connect', from: endOf(hit.anchor), target: null });
      hit = { of: 'block', node: editor.node(hit.anchor.node)! };
    }
    if (hit.of === 'port') hit = { of: 'block', node: editor.node(hit.anchor.node)! };
    if (hit.of === 'block') {
      editor.select({ blocks: [hit.node.id] }, more ? 'toggle' : 'only');
      editor.focusOn(hit.node.id);
    } else if (hit.of === 'line') {
      editor.select({ connections: [hit.id] }, more ? 'toggle' : 'only');
      const edge = editor.edge(hit.id);
      if (edge) editor.say(editor.connectionName(edge));
    } else if (hit.of === 'nothing' && !more) {
      editor.select({});
    }
    this.focus();
  }

  #addBend(id: string, p: FlowPoint): void {
    const c = findConnection(this.#editor.level, id);
    const edge = this.#editor.edge(id);
    if (!c || !edge) return;
    this.#bend = bendIndex(edge, [...this.#editor.routeOf(id)], p.x, p.y);
    this.#editor.setConnection(id, { waypoints: [...c.waypoints.slice(0, this.#bend), p, ...c.waypoints.slice(this.#bend)] }, 'waypoint');
  }

  #held(hit: Hit): void {
    if (this.#gesture?.type !== 'press') return;
    this.#wasHeld = true;
    this.#gesture = null;
    this.#pointer = -1;
    this.#openMenu(hit, this.#at);
  }

  #double(event: MouseEvent): void {
    const editor = this.#editor;
    if ((event.target as Element).closest('button, a, input, select, textarea, [contenteditable]')) return;
    const p = this.#content({ x: event.clientX, y: event.clientY });
    const node = nodeAt(editor.scene, p.x, p.y);
    const head = (event.target as Element).closest('.flow-frame-head')?.closest('[data-flow-group]')?.getAttribute('data-flow-group');
    if (node?.folded) editor.fold(node.id, false);
    else if (node && editor.readonly) {
      if (node.nested) editor.open(node.id);
    } else if (node) editor.edit('block', node.id);
    else if (head) editor.edit('group', head);
    else {
      const line = this.#lineAt(p, this.#reach());
      if (line) editor.edit('connection', line);
    }
  }

  // --- the palette's drag ---

  #carry({ kind, x, y, phase }: FlowCarry): void {
    const editor = this.#editor;
    const box = this.#surface.getBoundingClientRect();
    const inside = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    const p = this.#content({ x, y });
    if (phase !== 'over' || !inside || editor.readonly) {
      this.#overlay('ghost', '');
      if (phase === 'drop' && inside && !editor.readonly) {
        const onto = this.#lineAt(p, this.#reach());
        if (onto) editor.insertOn(onto, { kind, at: p });
        else editor.add(kind, { x: toGrid(p.x, this.#grid), y: toGrid(p.y, this.#grid) });
        this.focus();
      }
      return;
    }
    const k = editor.kinds.find(kind);
    const left = p.x - Math.round(k.width / 2);
    const top = p.y - Math.round(k.height / 2);
    const ghost = this.#scene.querySelector('.flow-ghost');
    ghost?.setAttribute('d', shapePath(k.shape || 'process', k.width, k.height));
    ghost?.setAttribute('transform', `translate(${left} ${top})`);
  }

  // --- wheel ---

  #wheel(event: WheelEvent): void {
    const box = this.#surface.getBoundingClientRect();
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      this.#paintView(zoomedAt(this.#view, this.#view.zoom * wheelFactor(event, box.height), event.clientX - box.left, event.clientY - box.top, FLOW_LEAST_ZOOM, FLOW_MOST_ZOOM));
      return;
    }
    // Until the chart has the focus a plain wheel is the page's: nobody gets stuck on a chart they scroll past.
    if (this.#api.inputs().wheel !== 'always' && !this.#host.contains(this.#host.ownerDocument.activeElement)) return;
    event.preventDefault();
    const by = wheelPixels(event, box.height);
    const [dx, dy] = event.shiftKey && !by.x ? [by.y, 0] : [by.x, by.y];
    this.#paintView(new View(this.#view.x - dx, this.#view.y - dy, this.#view.zoom));
  }

  // --- menu ---

  #contextmenu(event: MouseEvent): void {
    if ((event.target as Element).closest('input, textarea, [contenteditable], .flow-menu')) return;
    event.preventDefault();
    clearTimeout(this.#hold);
    // A key opens it at the block with the focus; its event has no useful place.
    const byKey = event.button !== 2 && this.#gesture === null && !this.#touch;
    if (byKey) return this.#menuAtFocus();
    this.#abandon();
    const at = { x: event.clientX, y: event.clientY };
    // Android sends this for the long press that has opened the menu already.
    if (this.#touch && this.#api.state().menu) return;
    this.#openMenu(this.#hit(at, event.target as Element), at);
  }

  #openMenu(hit: Hit, at: FlowPoint): void {
    const editor = this.#editor;
    const id = hit.of === 'block' ? hit.node.id : hit.of === 'port' ? hit.anchor.node : null;
    if (hit.of === 'group') return this.#menus.open(editor.sceneFrame(hit.id), groupCommands(editor, hit.id), at);
    if (id && !this.#state.selection.blocks.includes(id)) editor.select({ blocks: [id] });
    if (id) editor.focusOn(id);
    if (hit.of === 'line' && !this.#state.selection.connections.includes(hit.id)) editor.select({ connections: [hit.id] });
    if (hit.of === 'nothing') editor.select({});
    this.#menus.open(this.#menuTitle(), flowCommands(editor, undefined, { at: this.#content(at) }), at);
  }

  #menuTitle(): string {
    const { blocks, connections } = this.#state.selection;
    const edge = connections.length === 1 && !blocks.length ? this.#editor.edge(connections[0]) : null;
    if (edge) return this.#editor.connectionName(edge);
    return blocks.length === 1 ? (this.#editor.node(blocks[0])?.text ?? '') : this.#editor.messages.more;
  }

  /** For the keyboard: at the block, the connection, or the middle of the window. */
  #menuAtFocus(items?: readonly FlowCommand[], title?: string): void {
    const { selection, focus, size } = this.#state;
    if (!items && focus && !selection.blocks.length && !selection.connections.length) this.#editor.select({ blocks: [focus] });
    const { blocks, connections } = this.#state.selection;
    const node = blocks.length ? this.#editor.node(blocks[0]) : null;
    const edge = connections.length ? this.#editor.edge(connections[0]) : null;
    const box = this.#surface.getBoundingClientRect();
    const at = node ? this.#client({ x: node.rect.x + 12, y: node.rect.bottom }) : edge ? this.#client(this.#editor.lineOf(edge).label) : { x: box.left + size.width / 2, y: box.top + size.height / 2 };
    this.#menus.open(title ?? this.#menuTitle(), items ?? flowCommands(this.#editor), { x: clamp(at.x, box.left, box.right - 40), y: clamp(at.y, box.top, box.bottom - 40) });
  }

  #ask(command: FlowCommand): void {
    const clipboard = this.#host.ownerDocument.defaultView?.navigator.clipboard;
    const editor = this.#editor;
    const { blocks } = this.#state.selection;
    if (command.ask === 'size') {
      const r = editor.node(blocks[0])?.rect;
      const menu = this.#api.state().menu;
      if (r && menu) this.#menus.openSize(editor.messages.size, { block: blocks[0], width: r.width, height: r.height }, { x: menu.x, y: menu.y });
    } else if (command.ask === 'paste') {
      // Asks the user in some browsers, and may be refused: Ctrl+V always works.
      clipboard?.readText().then((text) => { if (!this.#api.signal.aborted) editor.paste(text); }, () => editor.refuse(editor.messages.pasteByKey));
    } else {
      const text = editor.copy();
      if (!text) return;
      const count = blocks.length;
      clipboard?.writeText(text).then(() => {
        if (this.#api.signal.aborted) return;
        if (command.ask === 'cut') editor.remove({ blocks, connections: [] }, 'cut');
        else editor.say(editor.messages.copied(count));
      }, () => editor.refuse(editor.messages.copyByKey));
    }
  }

  #toClipboard(event: ClipboardEvent, cut: boolean): void {
    // A text the user marked, in an app's own content for one, is what they want to copy.
    if (this.#host.ownerDocument.defaultView?.getSelection()?.toString()) return;
    const editor = this.#editor;
    const { blocks } = this.#state.selection;
    const text = editor.copy();
    if (!text || !event.clipboardData) return;
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
    if (cut && !editor.readonly) {
      editor.remove({ blocks, connections: [] }, 'cut');
      this.focus();
    } else editor.say(editor.messages.copied(blocks.length));
  }

  // --- buttons ---

  #click(event: MouseEvent): void {
    const target = event.target as Element;
    const editor = this.#editor;
    const command = target.closest('[data-flow-command]');
    if (command) {
      if (command.getAttribute('aria-disabled') === 'true') return;
      return this.#command(command.getAttribute('data-flow-command')!, command);
    }
    const level = target.closest('[data-flow-level]');
    if (level) {
      editor.goToLevel(this.#state.path.slice(0, Number(level.getAttribute('data-flow-level'))));
      return this.focus();
    }
    const fold = target.closest('[data-flow-fold]');
    if (fold) {
      editor.fold(fold.getAttribute('data-flow-fold')!, true);
      return this.focus();
    }
    const add = target.closest('[data-flow-add]');
    if (add) {
      const from = { block: add.getAttribute('data-flow-of')!, port: add.getAttribute('data-flow-add')! };
      const box = add.getBoundingClientRect();
      this.#menus.open(editor.messages.add, kindCommands(editor, (kind) => editor.addAfter(from, kind)), { x: box.left, y: box.bottom });
    }
  }

  #command(name: string, button: Element): void {
    const editor = this.#editor;
    const { selection, mode } = this.#state;
    const box = button.getBoundingClientRect();
    const below = { x: box.left, y: box.bottom + 2 };
    const id = selection.blocks[0];
    switch (name) {
      case 'undo': return void editor.undo();
      case 'redo': return void editor.redo();
      case 'zoom-in': return editor.zoomBy(1.25);
      case 'zoom-out': return editor.zoomBy(0.8);
      case 'fit': return editor.fit();
      case 'arrange':
        editor.clearNotice();
        // A refusal gives its own reason.
        if (!editor.arrange() && !this.#state.notice) editor.refuse(editor.messages.arranged);
        return;
      case 'several': return editor.setMode({ type: mode.type === 'several' ? 'idle' : 'several' });
      case 'cancel':
        if (mode.type === 'several') editor.setMode({ type: 'idle' });
        else editor.cancel();
        return this.focus();
      case 'text': return id ? editor.edit('block', id) : editor.edit('connection', selection.connections[0]);
      case 'connect': return this.#connect(id, below);
      case 'next': return this.#next(id, below);
      case 'remove':
        editor.remove();
        return this.focus();
      case 'more': return this.#menus.open(this.#menuTitle(), flowCommands(editor), below);
    }
  }

  #items(id: string, command: string): readonly FlowCommand[] {
    return flowCommands(this.#editor, { blocks: [id], connections: [] }).find((c) => c.id === command)?.items ?? [];
  }
  #connect(id: string, at?: FlowPoint): void {
    const items = this.#items(id, 'connect');
    if (items.length) {
      if (at) this.#menus.open(this.#editor.messages.connect, items, at);
      else this.#menuAtFocus(items, this.#editor.messages.connect);
      return;
    }
    const from = connectFrom(this.#editor, id);
    if (!from) return;
    this.#editor.setMode({ type: 'connect', from, target: null });
    this.focus();
  }
  #next(id: string, at?: FlowPoint): void {
    const items = this.#items(id, 'next');
    if (at) this.#menus.open(this.#editor.messages.add, items, at);
    else this.#menuAtFocus(items, this.#editor.messages.add);
  }

  // --- text ---

  #editing(): HTMLTextAreaElement | null {
    return this.#scene.querySelector<HTMLTextAreaElement>('.flow-editing');
  }
  #grow(field: HTMLTextAreaElement): void {
    if (this.#state.editing?.of !== 'block') return;
    field.style.minHeight = '0';
    field.style.minHeight = `${field.scrollHeight}px`;
  }
  #finishText(keep: boolean): void {
    const field = this.#editing();
    const { editing } = this.#state;
    if (!field || !editing) return;
    const editor = this.#editor;
    const value = field.value.trim();
    // Before the edit: taking the field away fires a focusout, which comes here again.
    const needs = field.scrollHeight;
    editor.stopEditing();
    if (!keep) return;
    if (editing.of === 'connection') editor.setConnection(editing.id, { label: value });
    else if (editing.of === 'group') editor.setGroupLabel(editing.id, value);
    else {
      const node = editor.node(editing.id);
      if (!node) return;
      // More text than fits makes the block higher, in the same edit.
      const room = textBox(node.shape, node.rect.width, node.rect.height).height;
      editor.setText(editing.id, value, needs > room ? Math.ceil((needs * node.rect.height) / room) : 0);
    }
  }

  // --- keys ---

  #keydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (target === this.#editing()) {
      event.stopPropagation();
      const done = event.key === 'Enter' && !event.shiftKey && !event.isComposing;
      if (!done && event.key !== 'Escape') return;
      event.preventDefault();
      this.#finishText(done);
      return this.focus();
    }
    const bar = target.closest<HTMLElement>('.flow-toolbar');
    if (bar) return this.#barKey(event, bar);
    if (!this.#surface.contains(target) || target.closest('input, select, textarea, [contenteditable]')) return;
    // Buttons of the app in a block, and "+", do what a button does.
    if ((event.key === 'Enter' || event.key === ' ') && target.closest('button, a')) return;
    if (this.#key(event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  #barKey(event: KeyboardEvent, bar: HTMLElement): void {
    const buttons = [...bar.querySelectorAll<HTMLElement>('button')];
    const next = rovingTarget(event.key, { count: buttons.length, from: buttons.indexOf(event.target as HTMLElement), orientation: 'horizontal', rtl: getComputedStyle(bar).direction === 'rtl' }, event);
    if (next === null) return;
    event.preventDefault();
    buttons[next].focus();
  }

  /** @returns whether the key was one of the chart's. */
  #key(event: KeyboardEvent): boolean {
    const editor = this.#editor;
    const { mode, focus, selection } = this.#state;
    const ctrl = event.ctrlKey || event.metaKey;
    const arrow = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as const)[event.key];
    const connecting = mode.type === 'connect' || mode.type === 'reconnect';
    if (event.key === 'Escape') {
      if (mode.type === 'several') editor.setMode({ type: 'idle' });
      else if (!editor.cancel()) {
        if (!selection.blocks.length && !selection.connections.length) return false;
        editor.select({});
      }
      return true;
    }
    if (connecting) {
      if (arrow) editor.stepTarget(arrow === 'down' || arrow === 'right' ? 1 : -1);
      else if (event.key === 'Enter' && mode.target) {
        if (mode.type === 'connect' && this.#direction(mode.from, mode.target)[0] === mode.target) {
          if (editor.connect(mode.target, mode.from)) editor.setMode({ type: 'idle' });
        } else editor.finish(mode.target);
      } else return false;
      return true;
    }
    if (arrow) return this.#arrow(arrow, event, ctrl);
    if (event.key === 'Enter' && (mode.type === 'place' || mode.type === 'bend')) {
      // By key there is no place to point at: the middle of the window, or of the line.
      const p = this.#content(this.#middle());
      if (mode.type === 'place') editor.add(mode.kind);
      else this.#addBend(mode.connection, this.#lineMiddle(mode.connection) ?? p);
      editor.setMode({ type: 'idle' });
      this.focus();
      return true;
    }
    if (mode.type === 'move' && event.key === 'Enter') return editor.setMode({ type: 'idle' }), true;
    if (ctrl) return this.#chord(event);
    if (event.altKey) return false;
    const one = selection.blocks.length === 0 && selection.connections.length === 1 ? selection.connections[0] : null;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    switch (key) {
      case 'Enter':
      case 'F2':
        if (one) editor.edit('connection', one);
        else if (focus && editor.node(focus)?.folded) editor.fold(focus, false);
        else if (focus && editor.readonly) {
          if (!editor.node(focus)?.nested) return false;
          editor.open(focus);
        } else if (focus) editor.edit('block', focus);
        else return false;
        return true;
      case ' ':
        if (!focus) return false;
        editor.select({ blocks: [focus] }, 'toggle');
        return true;
      case 'n':
      case 'p':
        if (!focus) return false;
        this.#along(focus, key === 'n');
        return true;
      case 'c':
        if (!focus || editor.readonly) return false;
        editor.select({ blocks: [focus] });
        this.#connect(focus);
        return true;
      case '+':
      case 'Insert':
        if (editor.readonly) return false;
        if (focus && this.#items(focus, 'next').length) {
          editor.select({ blocks: [focus] });
          this.#next(focus);
        } else this.#menuAtFocus(kindCommands(editor, (kind) => editor.add(kind)), editor.messages.add);
        return true;
      case 'Delete':
      case 'Backspace':
        if (editor.readonly) return false;
        if (!selection.blocks.length && !selection.connections.length && focus) editor.select({ blocks: [focus] });
        editor.remove();
        this.focus();
        return true;
      case 'ContextMenu':
        this.#menuAtFocus();
        return true;
      case 'F10':
        if (!event.shiftKey) return false;
        this.#menuAtFocus();
        return true;
      case 'Home':
      case 'End': {
        const { nodes } = editor.scene;
        const to = key === 'Home' ? nodes[0] : nodes.at(-1);
        if (to) this.#goTo(to.id, event.shiftKey);
        return !!to;
      }
    }
    return false;
  }

  #chord(event: KeyboardEvent): boolean {
    const editor = this.#editor;
    switch (event.key.toLowerCase()) {
      case 'z':
        if (event.shiftKey) editor.redo();
        else editor.undo();
        this.focus();
        return true;
      case 'y': editor.redo(); this.focus(); return true;
      case 'a': editor.selectAll(); return true;
      case 'd': if (!editor.readonly && editor.duplicate()) this.focus(); return true;
      case 'g': if (!editor.readonly && this.#state.selection.blocks.length) editor.group(); return true;
      case '+':
      case '=': editor.zoomBy(1.25); return true;
      case '-': editor.zoomBy(0.8); return true;
      case '0': editor.fit(); return true;
      // C, X and V come as the page's own copy, cut and paste.
      default: return false;
    }
  }

  #arrow(way: 'up' | 'down' | 'left' | 'right', event: KeyboardEvent, ctrl: boolean): boolean {
    const editor = this.#editor;
    const { focus, selection, mode } = this.#state;
    const [x, y] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[way];
    if (ctrl) {
      editor.pan(-x * 60, -y * 60);
      return true;
    }
    if (event.altKey || mode.type === 'move') {
      if (editor.readonly) return false;
      const step = (this.#grid || 10) * (event.shiftKey ? 5 : 1);
      const one = selection.connections.length === 1 && !selection.blocks.length ? findConnection(editor.level, selection.connections[0]) : null;
      if (one) {
        // A connection moves by its bend; without one it gets one.
        const points = one.waypoints.length ? one.waypoints : [this.#lineMiddle(one.id) ?? { x: 0, y: 0 }];
        const at = Math.min(this.#bend, points.length - 1);
        return editor.setConnection(one.id, { waypoints: points.map((p, i) => (i === at ? { x: p.x + x * step, y: p.y + y * step } : p)) }, 'waypoint', `bend:${one.id}`);
      }
      const ids = selection.blocks.length ? selection.blocks : focus ? [focus] : [];
      if (!ids.length) return false;
      if (!selection.blocks.length) editor.select({ blocks: ids });
      if (editor.move(ids, x * step, y * step, `move:${ids.join()}`)) editor.reveal(focus ?? ids[0]);
      return true;
    }
    const next = focus ? editor.neighbour(focus, way) : (editor.scene.nodes[0]?.id ?? null);
    if (next) this.#goTo(next, event.shiftKey);
    return true;
  }

  #goTo(id: string, add: boolean): void {
    const editor = this.#editor;
    if (add) editor.select({ blocks: [...(this.#state.focus ? [this.#state.focus] : []), id] }, 'add');
    else editor.select({ blocks: [id] });
    editor.focusOn(id);
    editor.reveal(id);
    this.focus();
  }

  /** The next block along the connections; with more than one, a menu of them. */
  #along(id: string, forward: boolean): void {
    const editor = this.#editor;
    const edges = editor.scene.edges.filter((e) => (forward ? e.source.node : e.target.node) === id);
    const other = (e: (typeof edges)[number]) => (forward ? e.target.node : e.source.node);
    if (edges.length === 1) return this.#goTo(other(edges[0]), false);
    if (!edges.length) return;
    this.#menuAtFocus(edges.map((e) => ({
      id: e.id,
      label: [e.connection.label, editor.node(other(e))?.text].filter(Boolean).join(': '),
      run: () => this.#goTo(other(e), false),
    })), editor.messages.connections);
  }

  #middle(): FlowPoint {
    const box = this.#surface.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }
  #lineMiddle(id: string): FlowPoint | null {
    const edge = this.#editor.edge(id);
    if (!edge) return null;
    const { x, y } = this.#editor.lineOf(edge).label;
    return { x, y };
  }
}

const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));
const same = (a?: Rect, b?: Rect) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const size = (r?: Rect) => r && new Rect(0, 0, r.width, r.height);

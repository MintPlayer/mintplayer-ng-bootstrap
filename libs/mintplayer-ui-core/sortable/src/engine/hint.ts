import { placeBeside, trackBeside } from '@mintplayer/ui-core/overlay';

/**
 * The visible keyboard hint (#483 Q18). A screen reader hears the instructions through the
 * `aria-describedby` node; this shows that same node to a sighted keyboard user, so there is one text
 * and nothing is spoken twice. The node is a `popover="manual"`: closed it is not rendered but still
 * describes, open it sits in the top layer, where no dock pane or dialog clips it.
 *
 * It opens when keyboard focus enters `host`, stays put while focus moves inside, and closes when focus
 * leaves, on a press anywhere, or on Escape (until focus comes back in). A mouse or a finger never sees it.
 */
export interface SortableHintOptions {
  /** The instructions node, or null while there is nothing to move. */
  readonly node: () => HTMLElement | null;
  /** Do the instructions hold for this focused element (a nested list's item has its own)? */
  readonly applies: (target: Element) => boolean;
  /** Beside the host: below it, or after it for a vertical bar. Default below. */
  readonly side?: () => 'bottom' | 'end';
}

const GAP = 6;
const MARGIN = 8;
/** A re-render drops focus for a moment before it returns to the moved item: do not flicker. */
const LEAVE_DELAY_MS = 250;
const TEXT_ENTRY = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/** Focus is in one place, so at most one hint is open in the page. */
let current: { readonly host: HTMLElement; readonly node: HTMLElement; readonly place: () => void; readonly hide: () => void } | null = null;

const fromKeyboard = (element: Element): boolean => {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
};

const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Attach the hint to `host` (after its sortable lists, so a key they handle is theirs). Returns the disposer. */
export function attachSortableHint(host: HTMLElement, options: SortableHintOptions): () => void {
  const doc = host.ownerDocument;
  let dismissed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const hide = () => {
    if (current?.host === host) current.hide();
  };

  const show = (node: HTMLElement) => {
    if (current?.host === host && current.node === node && node.isConnected) {
      current.place();
      return;
    }
    current?.hide();
    if (typeof node.showPopover !== 'function') return;
    node.showPopover();
    const place = () => {
      if (!node.isConnected) return;
      const side = options.side?.() ?? 'bottom';
      placeBeside(host, node, side, GAP, MARGIN, 'start');
      // Beside a host taller than the window the hint is pushed back over it: never over the focused item.
      const focused = doc.activeElement;
      if (focused && host.contains(focused) && overlap(focused.getBoundingClientRect(), node.getBoundingClientRect())) {
        placeBeside(focused, node, side, GAP, MARGIN, 'start');
      }
    };
    place();
    const untrack = trackBeside(node, place);
    const onFocusElsewhere = (event: Event) => !host.contains(event.target as Node) && hide();
    const onPress = () => hide();
    doc.addEventListener('focusin', onFocusElsewhere);
    doc.addEventListener('pointerdown', onPress, true);
    current = {
      host,
      node,
      place,
      hide: () => {
        current = null;
        untrack();
        doc.removeEventListener('focusin', onFocusElsewhere);
        doc.removeEventListener('pointerdown', onPress, true);
        if (node.isConnected) node.hidePopover();
      },
    };
  };

  const onFocusIn = (event: FocusEvent) => {
    clearTimeout(timer);
    const target = event.target;
    if (!(target instanceof Element)) return;
    const node = options.applies(target) && !target.matches(TEXT_ENTRY) && fromKeyboard(target) ? options.node() : null;
    if (!node || !node.textContent?.trim()) hide();
    else if (!dismissed) show(node);
  };
  const leave = () => {
    hide();
    // Still the document's focus: the window lost it, not the host.
    if (!host.contains(doc.activeElement)) dismissed = false;
  };
  const onFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (next instanceof Node && host.contains(next)) return;
    clearTimeout(timer);
    if (next) leave();
    else timer = setTimeout(leave, LEAVE_DELAY_MS);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // A key the list or the bar took (Escape out of pick-up mode) is not ours.
    if (event.key !== 'Escape' || event.defaultPrevented || current?.host !== host) return;
    event.preventDefault();
    event.stopPropagation();
    dismissed = true;
    hide();
  };

  host.addEventListener('focusin', onFocusIn);
  host.addEventListener('focusout', onFocusOut);
  host.addEventListener('keydown', onKeyDown);
  return () => {
    clearTimeout(timer);
    hide();
    host.removeEventListener('focusin', onFocusIn);
    host.removeEventListener('focusout', onFocusOut);
    host.removeEventListener('keydown', onKeyDown);
  };
}

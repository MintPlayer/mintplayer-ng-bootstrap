/**
 * Focus after a move (#483 S2). The consumer applies the move and re-renders; a keyed re-render
 * moves the focused node with `insertBefore`, which drops focus to `<body>` in every engine. So the
 * engine watches the page until the re-render lands: if the focused element is still in the page it
 * gets focus back, and if the re-render replaced it, focus goes to the item now at `index` in the
 * target list (`find`). Gives up after `timeoutMs`, or once focus is somewhere the user put it.
 *
 * It watches the whole tree, not the two lists: a re-render may replace a list with everything in it
 * (a button bar's group is a new object once its buttons change).
 */
export function followFocus(options: {
  readonly doc: Document;
  /** What had focus inside the moved item, or null when nothing did (a pointer drag). */
  readonly focused: HTMLElement | null;
  /** The element to focus when `focused` is gone: the item at the move's target index. */
  readonly find: () => HTMLElement | null;
  /** What holds focus in its place since the item's pane went to the background mid-drag; focus may leave it. */
  readonly standIn?: Element | null;
  readonly timeoutMs?: number;
}): () => void {
  const { doc, focused } = options;
  if (!focused || typeof MutationObserver === 'undefined') return () => undefined;
  const view = doc.defaultView;
  const lost = () => doc.activeElement === null || doc.activeElement === doc.body || doc.activeElement === options.standIn;
  let done = false;
  let frame: number | undefined;
  const check = () => {
    if (done) return;
    if (focused.isConnected) {
      if (doc.activeElement !== focused && lost()) focused.focus({ preventScroll: true });
      return;
    }
    if (!lost()) return;
    const next = options.find();
    if (next) {
      next.focus({ preventScroll: true });
      stop();
      return;
    }
    // A list that was replaced attaches with its front, which may be after this render: look again.
    if (view?.requestAnimationFrame && frame === undefined) frame = view.requestAnimationFrame(() => ((frame = undefined), check()));
  };
  const observer = new MutationObserver(check);
  observer.observe(focused.getRootNode(), { childList: true, subtree: true });
  const timer = setTimeout(() => stop(), options.timeoutMs ?? 1000);
  function stop() {
    done = true;
    observer.disconnect();
    clearTimeout(timer);
    if (frame !== undefined) view?.cancelAnimationFrame(frame);
  }
  return stop;
}

/** The element to give focus to inside an item: its handle, else its first focusable, else none. */
export function focusTarget(item: HTMLElement): HTMLElement | null {
  return (
    item.querySelector<HTMLElement>('[data-sortable-handle]') ??
    (item.matches('button, a[href], [tabindex]:not([tabindex="-1"])') ? item : null) ??
    item.querySelector<HTMLElement>('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
  );
}

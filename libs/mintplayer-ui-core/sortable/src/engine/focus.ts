/**
 * Focus after a move (#483 S2). The consumer applies the move and re-renders; a keyed re-render
 * moves the focused node with `insertBefore`, which drops focus to `<body>` in every engine. So the
 * engine watches the lists until the re-render lands: if the focused element is still in the page it
 * gets focus back, and if the re-render replaced it, focus goes to the item now at `index` in the
 * target list (`find`). Gives up after `timeoutMs`, or once focus is somewhere the user put it.
 */
export function followFocus(options: {
  readonly doc: Document;
  /** What had focus inside the moved item, or null when nothing did (a pointer drag). */
  readonly focused: HTMLElement | null;
  /** The containers whose re-render to wait for. */
  readonly watch: readonly Element[];
  /** The element to focus when `focused` is gone: the item at the move's target index. */
  readonly find: () => HTMLElement | null;
  readonly timeoutMs?: number;
}): () => void {
  const { doc, focused } = options;
  if (!focused || typeof MutationObserver === 'undefined') return () => undefined;
  const lost = () => doc.activeElement === null || doc.activeElement === doc.body;
  let done = false;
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
    }
  };
  const observer = new MutationObserver(check);
  options.watch.map((element) => observer.observe(element, { childList: true, subtree: true }));
  const timer = setTimeout(() => stop(), options.timeoutMs ?? 1000);
  function stop() {
    done = true;
    observer.disconnect();
    clearTimeout(timer);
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

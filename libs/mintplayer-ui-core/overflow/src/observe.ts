/**
 * Re-measures a strip whenever anything that can change its fit changes (#483, extracted from the
 * priority nav): the elements `targets` names (the host, the strip, the More toggle, the measure
 * copy) through a ResizeObserver, re-observed after every DOM change under the host (the measured
 * items come and go with the data); the window's size; and one first animation frame. `measure`
 * must write state only when its result changed, or a resize it causes would loop.
 *
 * Returns the disposer.
 */
export function observeOverflow(host: HTMLElement, options: { targets: () => readonly (Element | null)[]; measure: () => void }): () => void {
  const win = host.ownerDocument.defaultView;
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => options.measure());
  const observe = () => {
    if (!resize) return;
    resize.disconnect();
    options.targets()
      .filter((el): el is Element => !!el)
      .map((el) => resize.observe(el));
  };
  const settle = () => {
    observe();
    options.measure();
  };
  const frame = win?.requestAnimationFrame?.(settle);
  const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => settle());
  mutations?.observe(host, { childList: true, subtree: true });
  const onResize = () => options.measure();
  win?.addEventListener('resize', onResize);
  return () => {
    if (frame !== undefined) win?.cancelAnimationFrame?.(frame);
    resize?.disconnect();
    mutations?.disconnect();
    win?.removeEventListener('resize', onResize);
  };
}

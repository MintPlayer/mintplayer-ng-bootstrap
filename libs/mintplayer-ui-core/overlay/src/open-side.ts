import type { AnchorBox } from './placement';

export type OpenSide = 'below' | 'above';

/**
 * Which side of its anchor an anchored panel opens on: `below` unless the panel
 * does not fit there AND has more room above. Pure, so a core can hold the
 * answer in its snapshot and every front renders the same `data-side`; the
 * front only measures. A panel that fits on neither side stays below (its own
 * `max-height` + scroll handle the overflow), so the answer never flickers
 * between two equally bad sides.
 */
export function openSide(
  anchor: Pick<AnchorBox, 'top' | 'bottom'>,
  panelHeight: number,
  viewportHeight: number,
  margin = 8,
): OpenSide {
  const below = viewportHeight - anchor.bottom - margin;
  const above = anchor.top - margin;
  return panelHeight > below && above > below ? 'above' : 'below';
}

/**
 * DOM measurement for {@link openSide}. `scrollHeight` rather than the rect, so a
 * panel still clamped by `max-height`, or not yet laid out on its new side,
 * reports the height it wants, capped at its own `max-height`.
 */
export function measureOpenSide(anchor: Element, panel: HTMLElement, margin = 8): OpenSide {
  const view = anchor.ownerDocument.defaultView;
  if (!view) return 'below';
  const maxHeight = Number.parseFloat(view.getComputedStyle(panel).maxHeight);
  const wanted = Number.isFinite(maxHeight) ? Math.min(panel.scrollHeight, maxHeight) : panel.scrollHeight;
  return openSide(anchor.getBoundingClientRect(), wanted, view.innerHeight, margin);
}

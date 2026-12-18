import { placeBeside, trackBeside, type AnchorAlign, type AnchorSide } from './anchored';
import type { AnchorBox, Viewport } from './placement';

/**
 * A panel that stays where its front rendered it, and opens in the top layer (#512): a `popover="manual"` beside its
 * anchor. No ancestor can cut it off there, whatever its `overflow`, `contain` or `transform`, and the Tab order, the
 * consumer's selectors and a click's path through the document stay those of the place it is rendered in. The core
 * keeps the open state and every way of closing it; `manual` means the browser adds none.
 *
 * The place, the room and the anchor's width are written as custom properties the group's sheet consumes:
 *
 *   .x[popover]:popover-open { position: fixed; inset: auto; margin: 0;
 *     left: var(--mp-anchored-left); top: var(--mp-anchored-top);
 *     max-height: var(--mp-anchored-room); overflow-y: auto; }
 *
 * A browser without popovers never matches `:popover-open`, so there the panel opens as the rest of its sheet says.
 */
export interface BesidePopoverOptions {
  side: Extract<AnchorSide, 'top' | 'bottom'>;
  /** Between the anchor and the panel. */
  gap: number;
  /** Between the panel and every viewport edge. Default 8. */
  margin?: number;
  /** Read at every placement. Default `start`. */
  align?: () => AnchorAlign;
  /** After every placement: the side the panel landed on. */
  placed?: (side: AnchorSide) => void;
  /** The browser closed the panel, which it does, without an event, when the element moves in the document or goes. */
  lost?: () => void;
}

export interface BesidePopover {
  /** Place it again: the anchor changed in a way no scroll, resize or panel size tells. */
  place(): void;
  /** Hide it and stop following. Idempotent. */
  hide(): void;
}

/** Whether `el` is in the top layer as a popover; false where the browser has none. */
export const isPopoverOpen = (el: HTMLElement): boolean => typeof el.showPopover === 'function' && el.matches(':popover-open');

/** The height a panel above or below `anchor` can have: the room on the larger side. */
export const roomBeside = (anchor: Pick<AnchorBox, 'top' | 'bottom'>, viewport: Viewport, gap: number): number => {
  const room = Math.max(anchor.top, viewport.height - anchor.bottom) - gap - viewport.margin;
  return Math.max(0, Math.floor(Math.min(room, viewport.height - 2 * viewport.margin)));
};

/** Show `panel` beside `anchor` and keep it there. Null when it is no popover (yet), or the browser has none. */
export function showBeside(anchor: Element, panel: HTMLElement, options: BesidePopoverOptions): BesidePopover | null {
  const view = panel.ownerDocument.defaultView;
  if (!view || typeof panel.showPopover !== 'function' || !panel.isConnected || !panel.hasAttribute('popover')) return null;
  const { side, gap, margin = 8, align } = options;
  if (!isPopoverOpen(panel)) panel.showPopover();

  let untrack: (() => void) | null = null;
  const stop = () => {
    untrack?.();
    untrack = null;
  };
  const place = () => {
    if (!untrack) return;
    if (!isPopoverOpen(panel)) {
      stop();
      options.lost?.();
      return;
    }
    const box = anchor.getBoundingClientRect();
    panel.style.setProperty('--mp-anchored-width', `${box.width}px`);
    // The room before the place: the place depends on the height the room leaves the panel.
    panel.style.setProperty('--mp-anchored-room', `${roomBeside(box, { width: view.innerWidth, height: view.innerHeight, margin }, gap)}px`);
    const landed = placeBeside(anchor, panel, side, gap, margin, align?.() ?? 'start');
    options.placed?.(landed);
  };
  untrack = trackBeside(panel, place);
  place();

  return {
    place,
    hide() {
      stop();
      if (isPopoverOpen(panel)) panel.hidePopover();
    },
  };
}

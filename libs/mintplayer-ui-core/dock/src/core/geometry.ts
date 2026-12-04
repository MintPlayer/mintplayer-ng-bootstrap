import type { DockFloatingPaneBounds, DockFloatingStackLayout } from '../dock-layout';

/**
 * The arithmetic behind floating windows. Pulled out of the element because it
 * is the part of the dock that jsdom can never exercise through the DOM —
 * every rect there is zero — while being exactly the part where an off-by-one
 * puts a window half off-screen.
 */

/** A rectangle with every side known: a window's stored bounds with its auto axes filled in. */
export interface DockBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A window's box: its stored bounds, an auto axis (#474 D16) taken from the
 * size the window was last measured at, or 0 before it has been.
 */
export function resolveFloatingBox(bounds: DockFloatingPaneBounds, measured?: { width: number; height: number } | null): DockBox {
  return {
    left: bounds.left,
    top: bounds.top,
    width: bounds.width ?? measured?.width ?? 0,
    height: bounds.height ?? measured?.height ?? 0,
  };
}

/**
 * The bounds a floating window may actually occupy inside a host of the given
 * size: never wider or taller than the host, never past its right or bottom
 * edge, never at a negative offset.
 *
 * An unmeasured host (either dimension zero) returns the intent unchanged.
 * Clamping against zero would collapse every window to a point during the first
 * frame, before the ResizeObserver has reported a size — and the next render
 * clamps correctly anyway.
 */
export function clampBoundsToHost(intent: DockBox, host: { width: number; height: number }): DockBox {
  if (host.width <= 0 || host.height <= 0) return intent;
  const width = Math.min(intent.width, host.width);
  const height = Math.min(intent.height, host.height);
  const left = Math.min(Math.max(intent.left, 0), host.width - width);
  const top = Math.min(Math.max(intent.top, 0), host.height - height);
  return { left, top, width, height };
}

/**
 * A window docked onto the `zone` edge of a floating window (#474 D3): the
 * target grows by the incoming size along that axis, moving its left or top
 * edge for a left or top zone, and stays inside the host. `slot` is the size
 * along the axis of the node the drop splits (the target stack, or the split
 * the newcomer is spliced into), and `share` is the newcomer's part of it, so
 * nothing the target showed shrinks.
 */
export function growFloatingForMerge(
  target: DockBox,
  incoming: { width: number; height: number },
  slot: number,
  zone: 'left' | 'right' | 'top' | 'bottom',
  host: { width: number; height: number },
): { bounds: DockBox; share: number } {
  const horizontal = zone === 'left' || zone === 'right';
  const added = Math.max(0, horizontal ? incoming.width : incoming.height);
  const grown: DockBox = horizontal
    ? { ...target, width: target.width + added, left: zone === 'left' ? target.left - added : target.left }
    : { ...target, height: target.height + added, top: zone === 'top' ? target.top - added : target.top };
  const total = Math.max(0, slot) + added;
  return { bounds: clampBoundsToHost(grown, host), share: total > 0 ? added / total : 0.5 };
}

/** Hit test, edges inclusive. */
export function isPointWithinBounds(
  bounds: { left: number; right: number; top: number; bottom: number },
  x: number,
  y: number,
): boolean {
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

/**
 * Stacking order for floating window `index`.
 *
 * A consumer-supplied `zIndex` wins so an app can pin a window above the rest;
 * otherwise later windows sit above earlier ones. A non-finite override falls
 * back rather than producing a `z-index: NaN` that the browser drops silently.
 */
export function floatingZIndex(
  floating: DockFloatingStackLayout | undefined,
  index: number,
): number {
  if (!floating) {
    return 10 + index;
  }
  return typeof floating.zIndex === 'number' && Number.isFinite(floating.zIndex)
    ? floating.zIndex
    : 10 + index;
}

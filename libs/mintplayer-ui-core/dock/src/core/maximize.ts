import type { DockLayoutSnapshot, DockPanesOptions, DockStackNode } from '../dock-layout';
import { floatingZIndex } from './geometry';
import { collectPaneNames, findStackContainingPane } from './layout-tree';
import { dockPaneCanMaximize } from './panes';
import { cloneDockSnapshot, isToolbarWindow, normalizeDockSnapshot, raiseFloatingWindow, toDockSnapshot, type DockLayoutLike } from './snapshot';

/**
 * Maximise and restore (#507). Pure functions over a layout, like opening, closing and auto-hiding: the consumer
 * writes the result back. The tree and a window's bounds are the restore state (D1): a docked maximise names a pane
 * whose stack fills the docked area, a floating one flags its window, and nothing else changes. So restoring gives
 * back exactly what was there.
 */

const intake = (layout: DockLayoutLike, panes?: DockPanesOptions | null): DockLayoutSnapshot =>
  normalizeDockSnapshot(cloneDockSnapshot(toDockSnapshot(layout)), panes);

const windowIndexOf = (snapshot: DockLayoutSnapshot, pane: string): number =>
  snapshot.floating.findIndex((window) => collectPaneNames(window.root).includes(pane));

/** The docked stack the layout's `maximized` names, or null. */
export function dockMaximizedStack(snapshot: DockLayoutSnapshot): DockStackNode | null {
  return snapshot.maximized === undefined || snapshot.root?.kind !== 'split' ? null : findStackContainingPane(snapshot.root, snapshot.maximized);
}

/** Whether every pane in `stack` may take the room, and the stack is not the whole tree (#507 D5). */
export function dockStackCanMaximize(snapshot: DockLayoutSnapshot, stack: DockStackNode, panes: DockPanesOptions | null | undefined): boolean {
  return snapshot.root?.kind === 'split' && stack.panes.length > 0 && stack.panes.every((pane) => dockPaneCanMaximize(panes, pane));
}

/** Whether floating window `index` may fill the docked area: no toolbar window, every pane allowed (#507 D5). */
export function dockWindowCanMaximize(snapshot: DockLayoutSnapshot, index: number, panes: DockPanesOptions | null | undefined): boolean {
  const window = snapshot.floating[index];
  if (!window?.root || isToolbarWindow(window, panes)) return false;
  return collectPaneNames(window.root).every((pane) => dockPaneCanMaximize(panes, pane));
}

/**
 * The topmost maximised floating window, by stacking order then list order (#507 Q9): it covers the docked area and
 * every window below it. Null while no window is maximised.
 */
export function dockCoveringWindow(snapshot: DockLayoutSnapshot): { readonly index: number; readonly z: number } | null {
  return snapshot.floating.reduce<{ index: number; z: number } | null>((top, window, index) => {
    if (window.maximized !== true) return top;
    const z = floatingZIndex(window, index);
    return !top || z > top.z || (z === top.z && index > top.index) ? { index, z } : top;
  }, null);
}

/** Whether floating window `index` lies under the covering window (#507 Q9). */
export function isDockWindowCovered(snapshot: DockLayoutSnapshot, index: number): boolean {
  const cover = dockCoveringWindow(snapshot);
  const window = snapshot.floating[index];
  if (!cover || !window) return false;
  const z = floatingZIndex(window, index);
  return z < cover.z || (z === cover.z && index < cover.index);
}

/** The pane whose docked stack fills the docked area, or null. */
export function dockMaximizedPane(layout: DockLayoutLike): string | null {
  return intake(layout).maximized ?? null;
}

/** Whether the docked stack or the floating window holding `pane` is maximised. */
export function isDockPaneMaximized(layout: DockLayoutLike, pane: string): boolean {
  const snapshot = intake(layout);
  const index = windowIndexOf(snapshot, pane);
  if (index >= 0) return snapshot.floating[index].maximized === true;
  return dockMaximizedStack(snapshot)?.panes.includes(pane) ?? false;
}

/**
 * Maximise the docked stack holding `pane` (one at a time: another docked maximise moves here, D3), or the floating
 * window holding it (each on its own). A pane that may not maximise, a toolbar, an auto-hidden or closed pane and a
 * stack that is the whole tree leave the layout as it is.
 */
export function maximizeDockPane(layout: DockLayoutLike, pane: string, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  const index = windowIndexOf(snapshot, pane);
  if (index >= 0) {
    if (dockWindowCanMaximize(snapshot, index, panes)) snapshot.floating[index].maximized = true;
    return normalizeDockSnapshot(snapshot, panes);
  }
  const stack = snapshot.root?.kind === 'split' ? findStackContainingPane(snapshot.root, pane) : null;
  if (stack && dockStackCanMaximize(snapshot, stack, panes)) snapshot.maximized = pane;
  return normalizeDockSnapshot(snapshot, panes);
}

/** Restore the docked stack or the floating window holding `pane`. */
export function restoreDockPane(layout: DockLayoutLike, pane: string, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  const index = windowIndexOf(snapshot, pane);
  if (index >= 0) delete snapshot.floating[index].maximized;
  else if (dockMaximizedStack(snapshot)?.panes.includes(pane)) delete snapshot.maximized;
  return normalizeDockSnapshot(snapshot, panes);
}

/** Restore everything: the docked maximise and every maximised window. */
export function restoreDockLayout(layout: DockLayoutLike, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  delete snapshot.maximized;
  snapshot.floating.forEach((window) => delete window.maximized);
  return normalizeDockSnapshot(snapshot, panes);
}

/**
 * Clear what would hide `pane` where it now stands (#507 D9, Q9), in place. A docked pane outside the maximised stack
 * restores the docked maximise. A docked or auto-hidden pane restores every maximised window: each covers the whole
 * docked area, its strips included. A floating pane is raised above a maximised window instead. A toolbar in a tray is
 * never covered.
 */
export function uncoverDockPane(snapshot: DockLayoutSnapshot, pane: string): void {
  const docked = collectPaneNames(snapshot.root).includes(pane);
  const hidden = !!snapshot.autoHidden?.some((group) => group.panes.includes(pane));
  if (docked || hidden) snapshot.floating.forEach((window) => delete window.maximized);
  if (docked && !dockMaximizedStack(snapshot)?.panes.includes(pane)) delete snapshot.maximized;
  const index = windowIndexOf(snapshot, pane);
  if (index >= 0 && snapshot.floating.some((window, i) => i !== index && window.maximized === true)) raiseFloatingWindow(snapshot, index);
}

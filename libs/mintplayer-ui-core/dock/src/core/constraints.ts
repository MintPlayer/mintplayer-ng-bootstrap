import type { DockLayoutNode, DockLayoutSnapshot, DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import { dockPaneOptions } from './panes';

/**
 * #493: what a split's splitter panels may do along the split's axis, derived
 * from the panes. The layout keeps only weights (#474 D13); bounds come from
 * the `panes` input, so a stored layout holds no pixels. Nothing is locked: a
 * pane's `size` is where it starts (D1-D3), applied for the one frame in which
 * the dock fits it (`fitting`), and then a weight like any other.
 */
export interface DockPanelConstraint {
  /** `auto`: the content's size; a number: px. Only while the stack is being fitted; null otherwise. */
  readonly size: 'auto' | number | null;
  readonly minSize: number;
  readonly maxSize: number | null;
}

/** An extent: the width or the height of a node. */
export type DockAxis = 'width' | 'height';

/** A node's bounds on one axis, in px: at least `min`, at most `max` (null: unbounded). */
export interface DockBounds {
  readonly min: number;
  readonly max: number | null;
}

const finite = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** The axis a split lays its children along. */
export const dockSplitAxis = (split: DockSplitNode): DockAxis => (split.direction === 'horizontal' ? 'width' : 'height');

/**
 * Where a stack starts along the split it joins (#493 D2, D3): `'auto'` (its
 * content's extent) or px, when every pane agrees; null otherwise.
 */
export function dockStackStartSize(stack: DockStackNode, panes: DockPanesOptions | null | undefined): 'auto' | number | null {
  const sizes = stack.panes.map((pane) => {
    const size = dockPaneOptions(panes, pane).size;
    return size === 'auto' ? 'auto' : finite(size) ? size : null;
  });
  return sizes.length > 0 && sizes.every((s) => s !== null && s === sizes[0]) ? sizes[0] : null;
}

/** A minimum wins over a smaller maximum: the panel must hold its content's floor. */
const bounded = (min: number, max: number | null): DockBounds => ({ min, max: max === null ? null : Math.max(min, max) });

/**
 * A node's bounds on `axis` (#493 D4, D5):
 * - a stack: its panes' largest minimum and smallest maximum on that axis, at
 *   least `minPaneSize`, so a tab switch never resizes it (#474 D14);
 * - a split along the axis: the sum of its children's;
 * - a split across it: the largest of their minimums, the smallest of their maximums.
 * So a column of palettes is as narrow as its widest palette allows, wherever it stands.
 */
export function dockNodeBounds(node: DockLayoutNode, axis: DockAxis, panes: DockPanesOptions | null | undefined, minPaneSize: number): DockBounds {
  if (node.kind === 'stack') {
    const options = node.panes.map((pane) => dockPaneOptions(panes, pane));
    const mins = options.map((o) => (axis === 'width' ? o.minWidth : o.minHeight)).filter(finite);
    const maxes = options.map((o) => (axis === 'width' ? o.maxWidth : o.maxHeight)).filter(finite);
    return bounded(Math.max(minPaneSize, ...mins), maxes.length > 0 ? Math.min(...maxes) : null);
  }
  const children = node.children.map((child) => dockNodeBounds(child, axis, panes, minPaneSize));
  if (children.length === 0) return { min: minPaneSize, max: null };
  if (dockSplitAxis(node) === axis) {
    const min = children.reduce((sum, b) => sum + b.min, 0);
    const max = children.every((b) => b.max !== null) ? children.reduce((sum, b) => sum + (b.max ?? 0), 0) : null;
    return bounded(min, max);
  }
  const maxes = children.map((b) => b.max).filter((max): max is number => max !== null);
  return bounded(Math.max(...children.map((b) => b.min)), maxes.length > 0 ? Math.min(...maxes) : null);
}

/**
 * One constraint per child of `split`, along its axis. A stack whose panes are
 * in `fitting` gets its starting size, for the frame in which the dock fits it.
 */
export function dockSplitConstraints(
  split: DockSplitNode,
  panes: DockPanesOptions | null | undefined,
  minPaneSize: number,
  fitting: readonly string[] = [],
): DockPanelConstraint[] {
  const axis = dockSplitAxis(split);
  return split.children.map((child) => {
    const { min, max } = dockNodeBounds(child, axis, panes, minPaneSize);
    const size = child.kind === 'stack' && child.panes.some((pane) => fitting.includes(pane)) ? dockStackStartSize(child, panes) : null;
    return { size, minSize: min, maxSize: max };
  });
}

const forEachSplit = (node: DockLayoutNode | null, visit: (split: DockSplitNode) => void): void => {
  if (node?.kind !== 'split') return;
  visit(node);
  node.children.forEach((child) => forEachSplit(child, visit));
};

/**
 * The panes a layout from outside fits on its first render (#493 D2): those of
 * a sized stack in a split that carries no weights for its children. A split
 * with weights is left alone: they are what the user or the app chose.
 */
export function dockFitPanes(snapshot: Pick<DockLayoutSnapshot, 'root' | 'floating'>, panes: DockPanesOptions | null | undefined): string[] {
  const fit: string[] = [];
  const read = (node: DockLayoutNode | null) =>
    forEachSplit(node, (split) => {
      if (Array.isArray(split.sizes) && split.sizes.length === split.children.length) return;
      split.children.forEach((child) => {
        if (child.kind === 'stack' && dockStackStartSize(child, panes) !== null) fit.push(...child.panes);
      });
    });
  read(snapshot.root);
  (snapshot.floating ?? []).forEach((window) => read(window.root));
  return fit;
}

/**
 * The panes of every stack that stands in a split, docked or floating (#498 D1).
 * A pane being fitted that is not among them has nothing left to be fitted in:
 * it was floated, closed, auto-hidden, or its split went. One that is among them
 * waits for its split to render, however long the front takes.
 */
export function dockSplitPanes(snapshot: Pick<DockLayoutSnapshot, 'root' | 'floating'>): string[] {
  const panes: string[] = [];
  const read = (node: DockLayoutNode | null) =>
    forEachSplit(node, (split) => split.children.forEach((child) => child.kind === 'stack' && panes.push(...child.panes)));
  read(snapshot.root);
  (snapshot.floating ?? []).forEach((window) => read(window.root));
  return panes;
}

/**
 * What a split renders, as its `.dock-split` element carries it (`data-children`,
 * #498 D2): its direction and, per child, the front tab and panes of a stack or
 * the direction of a nested split. The core reads a split's DOM only while this
 * matches the split the layout has at that path, so a frame that runs before the
 * front has rendered a new layout never measures, or pushes weights into, the
 * split that stood there before. Weights are not part of it, and a nested split
 * has its own. JSON, so no pane name can pass for another shape.
 */
export function dockSplitSignature(split: DockSplitNode): string {
  return JSON.stringify([
    split.direction,
    ...split.children.map((child) => (child.kind === 'stack' ? [child.activePane ?? child.panes[0] ?? null, ...child.panes] : child.direction)),
  ]);
}

import type { DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import { dockPaneOptions } from './panes';

/**
 * #474 D13, D14 and S2: what a split's splitter panels may do along the
 * split's axis, derived from the panes. The layout keeps only weights; sizes,
 * minimums and maximums come from the `panes` input, so a stored layout holds
 * no pixels.
 */
export interface DockPanelConstraint {
  /** `auto`: the content's size; a number: fixed px; null: weighted. */
  readonly size: 'auto' | number | null;
  readonly minSize: number;
  readonly maxSize: number | null;
}

const finite = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/**
 * A stack's constraint: the largest minimum and the smallest maximum of its
 * panes, so switching tabs never resizes it, and a size only when every pane
 * agrees on it.
 */
export function dockStackConstraint(stack: DockStackNode, panes: DockPanesOptions | null | undefined, minPaneSize: number): DockPanelConstraint {
  const options = stack.panes.map((pane) => dockPaneOptions(panes, pane));
  const sizes = options.map((o) => (o.size === 'auto' ? 'auto' : finite(o.size) ? o.size : null));
  const size = sizes.length > 0 && sizes.every((s) => s !== null && s === sizes[0]) ? sizes[0] : null;
  const mins = options.map((o) => o.minSize).filter(finite);
  const maxes = options.map((o) => o.maxSize).filter(finite);
  return {
    size,
    minSize: Math.max(minPaneSize, ...mins),
    maxSize: maxes.length > 0 ? Math.min(...maxes) : null,
  };
}

/**
 * One constraint per child of `split`. A nested split always runs across its
 * parent (normalize flattens same-direction splits), so its panes constrain the
 * other axis and it carries only `minPaneSize` here.
 */
export function dockSplitConstraints(split: DockSplitNode, panes: DockPanesOptions | null | undefined, minPaneSize: number): DockPanelConstraint[] {
  return split.children.map((child) =>
    child.kind === 'stack' ? dockStackConstraint(child, panes, minPaneSize) : { size: null, minSize: minPaneSize, maxSize: null },
  );
}

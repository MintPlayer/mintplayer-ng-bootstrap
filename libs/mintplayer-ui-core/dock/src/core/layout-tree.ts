import type {
  DockFloatingPaneBounds,
  DockFloatingStackLayout,
  DockLayoutNode,
  DockSplitNode,
  DockStackNode,
} from '../dock-layout';
import { insertWeight, normalizeSizesArray, normalizeSplitNode } from './sizes';
import type { DockPath, DropZone } from './types';

/**
 * The dock's layout is a tree of splits and stacks, and every drag, drop, close
 * and resize is a transformation of that tree. This module is that algebra,
 * with no DOM in it: the element renders whatever the tree says, so any bug
 * here shows up as a layout that is wrong rather than as an error.
 *
 * Two conventions run through all of it. **A path is a walk of child indices**
 * from a root, so `[]` is the root itself and `[1, 0]` is the first child of the
 * second. And **node identity is by reference**, not by value — two stacks with
 * the same pane list are different nodes, which is what lets a drag move one of
 * two identical-looking stacks.
 */

/** The node at `path`, or null if the walk leaves the tree. */
export function getNodeAtPath(root: DockLayoutNode | null, path: number[]): DockLayoutNode | null {
  if (!root) {
    return null;
  }

  let current: DockLayoutNode | null = root;
  if (path.length === 0) {
    return current;
  }

  for (const segment of path) {
    if (!current || current.kind !== 'split') {
      return null;
    }
    current = current.children[segment] ?? null;
  }

  return current;
}

/**
 * The split that directly contains `child`, and the index it sits at.
 *
 * Returns null for the root itself: the root has no parent, and a caller that
 * needs to replace it has to write the new root rather than splice a child.
 */
export function findParentSplit(
  node: DockLayoutNode | null,
  child: DockLayoutNode,
): { parent: DockSplitNode; index: number } | null {
  if (!node || node === child) {
    return null;
  }

  if (node.kind !== 'split') {
    return null;
  }

  const index = node.children.indexOf(child);
  if (index !== -1) {
    return { parent: node, index };
  }

  for (let i = 0; i < node.children.length; i += 1) {
    const result = findParentSplit(node.children[i], child);
    if (result) {
      return result;
    }
  }

  return null;
}

/**
 * Swap `target` for `replacement` and return the (possibly new) root.
 *
 * The return value matters: replacing the root cannot be done by mutation, so
 * the replacement itself comes back and the caller must assign it. A target
 * that is not in the tree leaves the root untouched rather than throwing —
 * a drag whose source vanished mid-gesture is a normal event, not an error.
 */
export function replaceNodeInTree(
  root: DockLayoutNode | null,
  target: DockLayoutNode,
  replacement: DockLayoutNode,
): DockLayoutNode | null {
  if (!root) {
    return replacement;
  }

  if (root === target) {
    return replacement;
  }

  const parentInfo = findParentSplit(root, target);
  if (!parentInfo) {
    return root;
  }

  parentInfo.parent.children[parentInfo.index] = replacement;
  normalizeSplitNode(parentInfo.parent);
  return root;
}

/**
 * Place `newNode` next to `targetNode` on the side `zone` names.
 *
 * Two cases, and choosing the wrong one is what produces a tree that renders
 * correctly today and degenerates after a few drags. When the target's parent
 * already runs along the needed axis the newcomer is spliced in as a sibling,
 * keeping the split flat. Only when the axis differs is a new split introduced
 * around the target.
 *
 * `share` is the newcomer's weight in the split it joins (#474 D3); without it
 * a splice takes an equal share and a wrap halves the target.
 */
export function dockNodeBeside(
  root: DockLayoutNode | null,
  targetNode: DockLayoutNode,
  newNode: DockLayoutNode,
  zone: DropZone,
  share?: number,
): DockLayoutNode | null {
  const orientation = zone === 'left' || zone === 'right' ? 'horizontal' : 'vertical';
  const placeBefore = zone === 'left' || zone === 'top';
  const parentInfo = findParentSplit(root, targetNode);

  if (parentInfo && parentInfo.parent.direction === orientation) {
    const insertIndex = placeBefore ? parentInfo.index : parentInfo.index + 1;
    parentInfo.parent.children.splice(insertIndex, 0, newNode);
    parentInfo.parent.sizes = insertWeight(
      parentInfo.parent.sizes,
      insertIndex,
      parentInfo.parent.children.length,
      share,
    );
    return root ?? newNode;
  }

  const weight = validShare(share) ?? 0.5;
  const split: DockSplitNode = {
    kind: 'split',
    direction: orientation,
    children: placeBefore ? [newNode, targetNode] : [targetNode, newNode],
    sizes: placeBefore ? [weight, 1 - weight] : [1 - weight, weight],
  };

  return replaceNodeInTree(root, targetNode, split);
}

const validShare = (share: number | undefined): number | null =>
  share !== undefined && Number.isFinite(share) && share > 0 && share < 1 ? share : null;

/**
 * Dock `newNode` along an outer edge of the whole layout (#474 D17): spliced
 * in at the start or end of a root that already runs along the edge's axis,
 * otherwise wrapped together with the root. `share` is its weight.
 */
export function dockNodeAtEdge(
  root: DockLayoutNode | null,
  newNode: DockLayoutNode,
  side: 'left' | 'right' | 'top' | 'bottom',
  share: number,
): DockLayoutNode {
  if (!root) return newNode;
  const orientation = side === 'left' || side === 'right' ? 'horizontal' : 'vertical';
  const before = side === 'left' || side === 'top';
  const weight = validShare(share) ?? 0.25;
  if (root.kind === 'split' && root.direction === orientation) {
    const index = before ? 0 : root.children.length;
    root.children.splice(index, 0, newNode);
    root.sizes = insertWeight(root.sizes, index, root.children.length, weight);
    return root;
  }
  return {
    kind: 'split',
    direction: orientation,
    children: before ? [newNode, root] : [root, newNode],
    sizes: before ? [weight, 1 - weight] : [1 - weight, weight],
  };
}

/**
 * Dock `newNode` on side `zone` of the column or row that `reference` heads
 * (#474 S5): the highest ancestor of `reference` whose parent split runs along
 * the zone's axis takes it as a sibling. With no such ancestor, the whole
 * layout is wrapped. So a pane that stood left of a column comes back left of
 * the column, not left of one stack inside it.
 */
export function dockNodeBesideAncestor(
  root: DockLayoutNode | null,
  reference: DockLayoutNode,
  newNode: DockLayoutNode,
  zone: 'left' | 'right' | 'top' | 'bottom',
  share?: number,
): DockLayoutNode | null {
  if (!root) return newNode;
  const orientation = zone === 'left' || zone === 'right' ? 'horizontal' : 'vertical';
  let node: DockLayoutNode = reference;
  let anchor: DockLayoutNode | null = null;
  for (let parent = findParentSplit(root, node); parent; parent = findParentSplit(root, node)) {
    // A split kept nested in one that runs the same way is part of it (#504 D2): the reference's place is inside it.
    const nest = node.kind === 'split' && node.direction === parent.parent.direction;
    if (parent.parent.direction === orientation && !nest) anchor = node;
    node = parent.parent;
  }
  return anchor ? dockNodeBeside(root, anchor, newNode, zone, share) : dockNodeAtEdge(root, newNode, zone, share ?? 0.5);
}

/** Whether a split carries a weight for every child: the app's or the user's, never refitted (#493 D2). */
const hasWeights = (split: DockSplitNode): boolean => Array.isArray(split.sizes) && split.sizes.length === split.children.length;

/**
 * A split's children as its flat form has them (#504 D2), each with its share of
 * the split: a child split that runs the same way is read through, as
 * normalization merges it once both carry weights. A split without weights reads
 * as even shares, as the dock lays it out until its fit. So a nest that is kept
 * only because one of its splits has no weights behaves as the split it is on
 * screen.
 */
export function flatSplitChildren(split: DockSplitNode): { node: DockLayoutNode; share: number }[] {
  const shares = normalizeSizesArray(split.sizes, split.children.length);
  return split.children.flatMap((child, i) =>
    child.kind === 'split' && child.direction === split.direction
      ? flatSplitChildren(child).map(({ node, share }) => ({ node, share: share * shares[i] }))
      : [{ node: child, share: shares[i] }],
  );
}

/** The outermost split of the same-direction chain `split` stands in: the split its flat form is (#504 D2). */
export function flatSplitOf(root: DockLayoutNode | null, split: DockSplitNode): DockSplitNode {
  const parent = findParentSplit(root, split);
  return parent && parent.parent.direction === split.direction ? flatSplitOf(root, parent.parent) : split;
}

/** Visit every stack in document order, with the path that reaches it. */
export function forEachStack(
  node: DockLayoutNode | null,
  visitor: (stack: DockStackNode, path: number[]) => void,
  path: number[] = [],
): void {
  if (!node) {
    return;
  }

  if (node.kind === 'stack') {
    visitor(node, path);
    return;
  }

  node.children.forEach((child, index) => forEachStack(child, visitor, [...path, index]));
}

/** The first stack whose tab list contains `pane`. */
export function findStackContainingPane(
  node: DockLayoutNode | null,
  pane: string,
): DockStackNode | null {
  let result: DockStackNode | null = null;
  forEachStack(node, (stack) => {
    if (!result && stack.panes.includes(pane)) {
      result = stack;
    }
  });
  return result;
}

/**
 * A pane to surface when one must be chosen for the user — the first stack's
 * active tab, or its first tab when the active one is stale.
 */
export function findFirstPaneName(node: DockLayoutNode | null): string | null {
  let found: string | null = null;
  forEachStack(node, (stack) => {
    if (found || stack.panes.length === 0) {
      return;
    }
    if (stack.activePane && stack.panes.includes(stack.activePane)) {
      found = stack.activePane;
    } else {
      found = stack.panes[0];
    }
  });
  return found;
}

/** Every pane name in the tree, in document order, duplicates included. */
export function collectPaneNames(node: DockLayoutNode | null): string[] {
  const panes: string[] = [];
  forEachStack(node, (stack) => {
    stack.panes.forEach((pane) => panes.push(pane));
  });
  return panes;
}

/**
 * The panes `stack` remembers and still holds, newest first. The active one is
 * always the newest, also when a consumer wrote it without touching `recent`.
 */
export function recentStackPanes(stack: DockStackNode): string[] {
  const kept: unknown[] = Array.isArray(stack.recent) ? stack.recent : [];
  return [...new Set([stack.activePane, ...kept])].filter((pane): pane is string => typeof pane === 'string' && stack.panes.includes(pane));
}

/** One remembered pane is no history: `activePane` already says it. */
function rememberPanes(stack: DockStackNode, panes: readonly string[]): void {
  if (panes.length > 1) stack.recent = [...panes];
  else delete stack.recent;
}

/** Make `pane` the active one of `stack`, and the newest it remembers. The one way to switch tabs. */
export function activateStackPane(stack: DockStackNode, pane: string): void {
  const before = recentStackPanes(stack);
  // Without a stored active pane the first one was on screen.
  const recent = before.length > 0 ? before : stack.panes.slice(0, 1);
  rememberPanes(stack, [pane, ...recent.filter((p) => p !== pane)]);
  stack.activePane = pane;
}

/**
 * Drop `pane` from `stack`, repairing the active tab, and report whether the
 * stack is now empty (which is the caller's cue to normalize the tree that
 * contains it — this function cannot reach it).
 *
 * The most recently used pane takes the active one's place (#487). A stack
 * that remembers none gives it to the next tab, or to the last one left.
 */
export function removePaneFromStack(stack: DockStackNode, pane: string): boolean {
  const index = Math.max(0, stack.panes.indexOf(pane));
  const recent = recentStackPanes(stack).filter((p) => p !== pane);
  stack.panes = stack.panes.filter((p) => p !== pane);
  if (!stack.panes.includes(stack.activePane ?? '')) {
    const next = recent[0] ?? stack.panes[Math.min(index, stack.panes.length - 1)];
    if (next === undefined) delete stack.activePane;
    else stack.activePane = next;
  }
  rememberPanes(stack, recent);

  return stack.panes.length === 0;
}

/**
 * Bottom-up layout sanitizer. Returns a normalized version of `node` where:
 * - Empty stacks (panes.length === 0) are dropped (returned as null).
 * - A stack's `activePane` is repaired if it no longer references one of `panes`,
 *   and `recent` keeps only panes the stack holds.
 * - A child split that runs the same way is merged into its parent when both
 *   carry weights, with sizes combined multiplicatively so the on-screen pixel
 *   layout is identical to the pre-merge one. When either has none it stays
 *   nested (#504 D1): the dock fits a split without weights, and merged it
 *   would carry the product, so its sized stacks would never be fitted.
 * - Splits with 0 children become null. Splits with 1 child are unwrapped.
 * - A split's weights are normalized to fractions summing to 1. A split without
 *   valid weights keeps none (#498 D4): normalization never writes weights a
 *   split did not have.
 *
 * Idempotent: passing the result back through this function yields the same
 * structure. Mutates the input tree in place but only returns nodes that
 * remain part of the layout.
 */
export function normalizeLayoutNode(node: DockLayoutNode | null): DockLayoutNode | null {
  if (!node) return null;

  if (node.kind === 'stack') {
    if (node.panes.length === 0) return null;
    const recent = recentStackPanes(node);
    if (!node.activePane || !node.panes.includes(node.activePane)) {
      node.activePane = recent[0] ?? node.panes[0];
    }
    rememberPanes(node, recent);
    return node;
  }

  // Weights of the wrong length were never the app's choice: the split has none (#493 D2, `dockFitPanes`).
  const weighted = hasWeights(node);
  const slotSizes = normalizeSizesArray(node.sizes, node.children.length);

  // Pair each child with its slot weight and drop nulls.
  const kept = node.children
    .map((child, i) => ({ child: normalizeLayoutNode(child), slot: slotSizes[i] }))
    .filter((p): p is { child: DockLayoutNode; slot: number } => p.child !== null);
  // Merge a same-direction child into its grandchildren with sizes scaled multiplicatively, when both carry
  // weights (#504 D1): a 0.4 slot containing [0.3, 0.7] becomes [0.12, 0.28], exactly, and neither split is one the
  // dock fits. A child normalized above has valid weights or none.
  const survivors = kept.flatMap(({ child, slot }) => {
    if (weighted && child.kind === 'split' && child.direction === node.direction && hasWeights(child)) {
      const innerSizes = normalizeSizesArray(child.sizes, child.children.length);
      return child.children.map((grandchild, idx) => ({
        child: grandchild,
        slot: slot * innerSizes[idx],
      }));
    }
    return [{ child, slot }];
  });

  if (survivors.length === 0) return null;
  if (survivors.length === 1) return survivors[0].child;

  node.children = survivors.map((s) => s.child);
  // A split without weights stays without (#498 D4): the dock fits its sized stacks, and weights it invented
  // here would be handed out (helpers, captureLayout, a model write) and never fitted.
  if (weighted) {
    node.sizes = normalizeSizesArray(
      survivors.map((s) => s.slot),
      survivors.length,
    );
  } else {
    delete node.sizes;
  }
  return node;
}

/**
 * A structural copy, so a layout handed in by a consumer is never mutated by a
 * later drag and a snapshot handed out never changes underneath them. The
 * layout is plain JSON by construction, which is what makes the cheap
 * round-trip valid here.
 */
export function cloneLayoutNode(layout: DockLayoutNode): DockLayoutNode;
export function cloneLayoutNode(layout: DockLayoutNode | null): DockLayoutNode | null;
export function cloneLayoutNode(layout: DockLayoutNode | null): DockLayoutNode | null {
  if (!layout) {
    return null;
  }

  return JSON.parse(JSON.stringify(layout)) as DockLayoutNode;
}

/** How many panes a subtree holds. A stack contributes its pane count; a split, the sum of its children. */
export function countPanesInTree(node: DockLayoutNode | null): number {
  if (!node) {
    return 0;
  }
  if (node.kind === 'stack') {
    return node.panes.length;
  }
  return node.children.reduce((total, child) => total + countPanesInTree(child), 0);
}

/**
 * The split node a path addresses, in whichever layer the path names, or null
 * when the path leaves the tree or lands on a stack.
 *
 * Returning null rather than throwing is what makes a stale `data-path` on a
 * handle harmless: the layout changed under it, the lookup misses, and the
 * gesture does nothing.
 */
export function resolveSplitNode(
  path: DockPath,
  rootLayout: DockLayoutNode | null,
  floatingLayouts: readonly DockFloatingStackLayout[],
): DockSplitNode | null {
  const root = path.type === 'docked'
    ? rootLayout
    : floatingLayouts[path.index]?.root ?? null;
  if (!root) {
    return null;
  }

  const node = getNodeAtPath(root, path.segments);
  return node && node.kind === 'split' ? node : null;
}

/**
 * Give a floating window finite bounds and a detached root.
 *
 * Every field is defended because floating layouts arrive from the `layout`
 * attribute, i.e. from JSON a consumer wrote: a NaN left from a bad parse would
 * render an unusable window rather than fail loudly. The minimum size depends on
 * what the window holds, so `normalizeDockSnapshot` applies it, knowing `panes`
 * (`floorFloatingBounds`).
 *
 * A missing or non-finite `width` or `height` stays missing: that axis is
 * **auto**, sized by the window's content (#474 D16).
 */
export function normalizeFloatingLayout(
  layout: DockFloatingStackLayout,
): DockFloatingStackLayout {
  const bounds: Partial<DockFloatingPaneBounds> = layout.bounds ?? {};
  const next: DockFloatingPaneBounds = {
    left: Number.isFinite(bounds.left) ? (bounds.left as number) : 0,
    top: Number.isFinite(bounds.top) ? (bounds.top as number) : 0,
  };
  if (Number.isFinite(bounds.width)) next.width = Math.max(bounds.width as number, 0);
  if (Number.isFinite(bounds.height)) next.height = Math.max(bounds.height as number, 0);
  const result: DockFloatingStackLayout = {
    id: layout.id,
    bounds: next,
    zIndex: layout.zIndex,
    root: layout.root ? cloneLayoutNode(layout.root) : null,
    activePane: layout.activePane,
  };
  if (layout.tray) result.tray = { side: layout.tray.side, row: layout.tray.row, index: layout.tray.index };
  // Only `true` means maximised (#507 D1): a restored window carries no flag at all.
  if (layout.maximized === true) result.maximized = true;
  return result;
}

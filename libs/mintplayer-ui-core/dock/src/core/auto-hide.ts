import type {
  DockAutoHiddenGroup,
  DockLayoutNode,
  DockLayoutSnapshot,
  DockPaneAnchor,
  DockPanesOptions,
  DockStackNode,
  DockTraySide,
} from '../dock-layout';
import { dockPaneAnchors } from './closing';
import {
  collectPaneNames,
  dockNodeAtEdge,
  dockNodeBeside,
  dockNodeBesideAncestor,
  findParentSplit,
  findStackContainingPane,
  flatSplitChildren,
  flatSplitOf,
  forEachStack,
  getNodeAtPath,
} from './layout-tree';
import { uncoverDockPane } from './maximize';
import { dockPaneKind, dockPaneOptions } from './panes';
import { normalizeSizesArray } from './sizes';
import { cloneDockSnapshot, normalizeDockSnapshot, toDockSnapshot, type DockLayoutLike } from './snapshot';

/**
 * Auto-hide (#494): a docked tool stack in an outer zone leaves the tree for a
 * strip along its side, and pinning puts it back. Pure functions over a layout,
 * like opening and closing (#474 D15): the consumer writes the result back.
 */

const intake = (layout: DockLayoutLike, panes?: DockPanesOptions | null): DockLayoutSnapshot =>
  normalizeDockSnapshot(cloneDockSnapshot(toDockSnapshot(layout)), panes);

const holdsDocument = (node: DockLayoutNode | null, panes: DockPanesOptions | null | undefined) =>
  collectPaneNames(node).some((pane) => dockPaneKind(panes, pane) === 'document');

function pathOf(root: DockLayoutNode | null, stack: DockStackNode): number[] | null {
  let found: number[] | null = null;
  forEachStack(root, (candidate, path) => {
    if (candidate === stack) found = path;
  });
  return found;
}

/**
 * The side a docked stack auto-hides to, or null when it may not (#494 D3).
 * Only a stack in an outer zone has a side. Find the lowest split above the
 * stack that holds a document; the stack's branch of it must hold none and be
 * its first or last child, and the side is that split's direction and the
 * branch's place. A layout without documents uses the root split. Nothing is
 * measured, so a layout hides the same way on every screen.
 *
 * A split kept nested in one that runs the same way (#504 D1) is read as the
 * flat split it is on screen (D2): the branch's place is among the flat
 * children, so a palette between the drawing and another palette is in the
 * middle, nested or not.
 */
export function dockAutoHideSide(root: DockLayoutNode | null, stack: DockStackNode, panes: DockPanesOptions | null | undefined): DockTraySide | null {
  const path = pathOf(root, stack);
  if (!path || path.length === 0) return null;
  const depths = path.map((_, k) => path.length - 1 - k);
  const depth = holdsDocument(root, panes) ? depths.find((k) => holdsDocument(getNodeAtPath(root, path.slice(0, k)), panes)) : 0;
  if (depth === undefined) return null;
  const split = getNodeAtPath(root, path.slice(0, depth));
  if (split?.kind !== 'split') return null;
  const flat = flatSplitOf(root, split);
  const branches = flatSplitChildren(flat).map(({ node }) => node);
  const index = branches.findIndex((branch) => holdsNode(branch, stack));
  if (index < 0 || holdsDocument(branches[index], panes)) return null;
  const first = index === 0;
  const last = index === branches.length - 1;
  if (first === last) return null;
  if (flat.direction === 'horizontal') return first ? 'left' : 'right';
  return first ? 'top' : 'bottom';
}

const holdsNode = (node: DockLayoutNode, target: DockLayoutNode): boolean =>
  node === target || (node.kind === 'split' && node.children.some((child) => holdsNode(child, target)));

/** A pane that may auto-hide (#494 D15): a tool whose `canAutoHide` is not `false`. */
export const dockPaneCanAutoHide = (panes: DockPanesOptions | null | undefined, pane: string): boolean =>
  dockPaneKind(panes, pane) === 'tool' && dockPaneOptions(panes, pane).canAutoHide !== false;

/** The side a docked stack hides to when every pane in it may auto-hide, or null (#494 D3, D15). */
export function dockStackAutoHideSide(root: DockLayoutNode | null, stack: DockStackNode, panes: DockPanesOptions | null | undefined): DockTraySide | null {
  return stack.panes.length > 0 && stack.panes.every((pane) => dockPaneCanAutoHide(panes, pane)) ? dockAutoHideSide(root, stack, panes) : null;
}

/** The stack's extent across `side` as a share of the whole docked area: its weights along that axis, multiplied. */
function sideShare(root: DockLayoutNode | null, path: number[], side: DockTraySide): number | undefined {
  const direction = side === 'left' || side === 'right' ? 'horizontal' : 'vertical';
  const share = path.reduce((product, index, k) => {
    const split = getNodeAtPath(root, path.slice(0, k));
    return split?.kind === 'split' && split.direction === direction ? product * normalizeSizesArray(split.sizes, split.children.length)[index] : product;
  }, 1);
  return share > 0 && share < 1 ? share : undefined;
}

/** The auto-hidden group holding `pane`, or null. */
export function dockAutoHiddenGroup(layout: DockLayoutLike, pane: string): DockAutoHiddenGroup | null {
  return toDockSnapshot(layout).autoHidden?.find((group) => group.panes.includes(pane)) ?? null;
}

export function isDockPaneAutoHidden(layout: DockLayoutLike, pane: string): boolean {
  return dockAutoHiddenGroup(layout, pane) !== null;
}

/**
 * Auto-hide the docked stack holding `pane` (#494 D2, D4): the whole stack
 * becomes a group on its side, remembering where it stood (its `beside`
 * anchors; its stack-mates travel with it) and its share across that side. A
 * stack that is not in an outer zone, or holds a pane that may not auto-hide,
 * is left where it is.
 */
export function autoHideDockPane(layout: DockLayoutLike, pane: string, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  const stack = findStackContainingPane(snapshot.root, pane);
  const side = stack ? dockStackAutoHideSide(snapshot.root, stack, panes) : null;
  const path = stack ? pathOf(snapshot.root, stack) : null;
  if (!stack || !side || !path) return snapshot;
  const share = sideShare(snapshot.root, path, side);
  const group: DockAutoHiddenGroup = {
    side,
    panes: [...stack.panes],
    activePane: stack.panes.includes(stack.activePane ?? '') ? stack.activePane : stack.panes[0],
    at: dockPaneAnchors(snapshot, stack.panes[0]).filter((anchor) => anchor.kind === 'beside'),
    ...(share === undefined ? {} : { share }),
  };
  stack.panes = [];
  snapshot.autoHidden = [...(snapshot.autoHidden ?? []), group];
  return normalizeDockSnapshot(snapshot, panes);
}

/** Whether `node` or an ancestor of it sits in a split along `direction`. */
function inSplitAlong(root: DockLayoutNode | null, node: DockLayoutNode, direction: 'horizontal' | 'vertical'): boolean {
  const parent = findParentSplit(root, node);
  return !!parent && (parent.parent.direction === direction || inSplitAlong(root, parent.parent, direction));
}

/**
 * Put a whole stack back beside the pane an anchor names, in the docked tree.
 * Beside the column or row that pane heads, as reopening does (#474 S5); but
 * where no ancestor runs along the anchor's axis, beside the pane's own stack,
 * so a palette pinned back above its column-mate rejoins the column instead of
 * spanning the whole layout.
 */
function placeStackAt(snapshot: DockLayoutSnapshot, stack: DockStackNode, anchor: DockPaneAnchor): boolean {
  if (anchor.kind !== 'beside') return false;
  const reference = findStackContainingPane(snapshot.root, anchor.pane);
  if (!reference) return false;
  const direction = anchor.zone === 'left' || anchor.zone === 'right' ? 'horizontal' : 'vertical';
  snapshot.root = inSplitAlong(snapshot.root, reference, direction)
    ? dockNodeBesideAncestor(snapshot.root, reference, stack, anchor.zone, anchor.share)
    : dockNodeBeside(snapshot.root, reference, stack, anchor.zone, anchor.share);
  return true;
}

/**
 * Pin the group holding `pane` (#494 D4): its stack goes back where it stood,
 * at the first anchor that still holds, or else along its side with its share.
 */
export function pinDockPane(layout: DockLayoutLike, pane: string, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  const group = snapshot.autoHidden?.find((candidate) => candidate.panes.includes(pane));
  if (!group) return snapshot;
  snapshot.autoHidden = snapshot.autoHidden?.filter((candidate) => candidate !== group);
  const stack: DockStackNode = { kind: 'stack', panes: [...group.panes], activePane: group.activePane ?? group.panes[0] };
  if (!group.at.some((anchor) => placeStackAt(snapshot, stack, anchor))) {
    snapshot.root = dockNodeAtEdge(snapshot.root, stack, group.side, group.share ?? 0.25);
  }
  // Back in the tree, where a maximise would hide it (#507 D9, Q9).
  uncoverDockPane(snapshot, stack.panes[0]);
  return normalizeDockSnapshot(snapshot, panes);
}

/** Auto-hide every docked tool stack that may hide (#494 D14), one at a time, so each side is read afresh. */
export function autoHideAllDockPanes(layout: DockLayoutLike, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  const stacks: DockStackNode[] = [];
  forEachStack(snapshot.root, (stack) => stacks.push(stack));
  const next = stacks.find((stack) => dockStackAutoHideSide(snapshot.root, stack, panes) !== null);
  return next ? autoHideAllDockPanes(autoHideDockPane(snapshot, next.panes[0], panes), panes) : snapshot;
}

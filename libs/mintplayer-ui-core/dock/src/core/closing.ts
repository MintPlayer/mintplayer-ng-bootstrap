import type { DockLayoutNode, DockLayoutSnapshot, DockPaneAnchor, DockPanesOptions, DockStackNode } from '../dock-layout';
import {
  collectPaneNames,
  dockNodeBesideAncestor,
  findFirstPaneName,
  findParentSplit,
  findStackContainingPane,
  forEachStack,
  removePaneFromStack,
} from './layout-tree';
import { dockPaneAllows, dockPaneKind } from './panes';
import { normalizeSizesArray } from './sizes';
import { cloneDockSnapshot, dockPaneNames, fallbackFloating, normalizeDockSnapshot, toDockSnapshot, type DockLayoutLike } from './snapshot';
import { findInTrays, insertIntoTrays, removeFromTrays } from './trays';

/**
 * Opening and closing panes by name (#474 D15): pure functions over a layout,
 * so they work the same in all four fronts and on the server. The consumer
 * writes the result back into `layout`. A closed pane leaves an ordered list
 * of anchors behind (S5); reopening takes the first one that still holds.
 */

const intake = (layout: DockLayoutLike, panes?: DockPanesOptions | null): DockLayoutSnapshot =>
  normalizeDockSnapshot(cloneDockSnapshot(toDockSnapshot(layout)), panes);

export function isDockPaneOpen(layout: DockLayoutLike, pane: string): boolean {
  return dockPaneNames(toDockSnapshot(layout)).includes(pane);
}

/** Every pane the layout shows, docked, floating or in a tray. */
export function dockOpenPanes(layout: DockLayoutLike): string[] {
  return [...new Set(dockPaneNames(toDockSnapshot(layout)))];
}

const mates = (stack: DockStackNode | null, pane: string): DockPaneAnchor[] =>
  (stack?.panes ?? []).filter((p) => p !== pane).map((p) => ({ kind: 'stack', with: p }));

/** The anchors that would put `pane` back where it stands now, best first. */
export function dockPaneAnchors(snapshot: DockLayoutSnapshot, pane: string): DockPaneAnchor[] {
  const slot = findInTrays(snapshot.toolbars, pane);
  if (slot) return [{ kind: 'tray', ...slot }];
  const window = snapshot.floating.find((w) => collectPaneNames(w.root).includes(pane));
  if (window) return [...mates(findStackContainingPane(window.root, pane), pane), { kind: 'floating', bounds: { ...window.bounds } }];
  const stack = findStackContainingPane(snapshot.root, pane);
  if (!stack) return [];
  const anchors = mates(stack, pane);
  const parent = findParentSplit(snapshot.root, stack);
  if (parent) {
    const { parent: split, index } = parent;
    const horizontal = split.direction === 'horizontal';
    const share = normalizeSizesArray(split.sizes, split.children.length)[index];
    const beside = (node: DockLayoutNode | undefined, zone: 'left' | 'right' | 'top' | 'bottom') => {
      const reference = node ? findFirstPaneName(node) : null;
      if (reference) anchors.push({ kind: 'beside', pane: reference, zone, share });
    };
    // The closed stack stood before its next sibling and after its previous one.
    beside(split.children[index + 1], horizontal ? 'left' : 'top');
    beside(split.children[index - 1], horizontal ? 'right' : 'bottom');
  }
  return anchors;
}

function removePane(snapshot: DockLayoutSnapshot, pane: string): void {
  if (findInTrays(snapshot.toolbars, pane)) snapshot.toolbars = removeFromTrays(snapshot.toolbars, pane);
  const strip = (node: DockLayoutNode | null) =>
    forEachStack(node, (stack) => {
      if (stack.panes.includes(pane)) removePaneFromStack(stack, pane);
    });
  strip(snapshot.root);
  snapshot.floating.forEach((window) => strip(window.root));
}

/**
 * Close several panes at once, as a window's × does. Each one's anchors are
 * taken before any is removed, so reopening either brings the other back into
 * its stack. A pane that is not open, or may not close, is left alone.
 */
export function closeDockPanes(layout: DockLayoutLike, names: readonly string[], panes?: DockPanesOptions | null): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  const open = new Set(dockPaneNames(snapshot));
  const closing = [...new Set(names)].filter((pane) => open.has(pane) && dockPaneAllows(panes, pane, 'closable'));
  if (closing.length === 0) return snapshot;
  const entries = closing.map((pane) => ({ pane, at: dockPaneAnchors(snapshot, pane) }));
  closing.forEach((pane) => removePane(snapshot, pane));
  snapshot.closed = [...(snapshot.closed ?? []).filter((entry) => !closing.includes(entry.pane)), ...entries];
  return normalizeDockSnapshot(snapshot, panes);
}

/** Close one pane, remembering where it stood. */
export function closeDockPane(layout: DockLayoutLike, pane: string, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  return closeDockPanes(layout, [pane], panes);
}

const newStack = (pane: string): DockStackNode => ({ kind: 'stack', panes: [pane], activePane: pane });

function placeAt(snapshot: DockLayoutSnapshot, pane: string, anchor: DockPaneAnchor, toolbar: boolean): boolean {
  switch (anchor.kind) {
    case 'stack': {
      if (toolbar) return false;
      const window = snapshot.floating.find((w) => collectPaneNames(w.root).includes(anchor.with));
      const stack = findStackContainingPane(window ? window.root : snapshot.root, anchor.with);
      if (!stack) return false;
      stack.panes.push(pane);
      stack.activePane = pane;
      if (window) window.activePane = pane;
      return true;
    }
    case 'beside': {
      if (toolbar) return false;
      const window = snapshot.floating.find((w) => collectPaneNames(w.root).includes(anchor.pane));
      const host = window ? window.root : snapshot.root;
      const reference = findStackContainingPane(host, anchor.pane);
      if (!reference) return false;
      const root = dockNodeBesideAncestor(host, reference, newStack(pane), anchor.zone, anchor.share);
      if (window) window.root = root;
      else snapshot.root = root;
      return true;
    }
    case 'floating':
      snapshot.floating.push({ bounds: { ...anchor.bounds }, root: newStack(pane), activePane: pane });
      return true;
    case 'tray':
      if (!toolbar) return false;
      snapshot.toolbars = insertIntoTrays(snapshot.toolbars, pane, { side: anchor.side, row: anchor.row, index: anchor.index });
      return true;
  }
}

/**
 * Open `pane` where it last stood (or at `where`): the first anchor that still
 * holds wins. With none, a toolbar goes to the end of the top tray's first row
 * and anything else floats at (40, 40), sized by its content. A pane that is
 * already open stays where it is.
 */
export function openDockPane(
  layout: DockLayoutLike,
  pane: string,
  panes?: DockPanesOptions | null,
  where?: DockPaneAnchor,
): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  if (dockPaneNames(snapshot).includes(pane)) return snapshot;
  const anchors = where ? [where] : (snapshot.closed?.find((entry) => entry.pane === pane)?.at ?? []);
  snapshot.closed = snapshot.closed?.filter((entry) => entry.pane !== pane);
  const toolbar = dockPaneKind(panes, pane) === 'toolbar';
  if (!anchors.some((anchor) => placeAt(snapshot, pane, anchor, toolbar))) {
    if (toolbar) snapshot.toolbars = insertIntoTrays(snapshot.toolbars, pane, { side: 'top', row: 0, index: Number.MAX_SAFE_INTEGER });
    else snapshot.floating.push(fallbackFloating(pane));
  }
  return normalizeDockSnapshot(snapshot, panes);
}

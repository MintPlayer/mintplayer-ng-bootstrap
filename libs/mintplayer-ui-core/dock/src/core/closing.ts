import type { DockLayoutNode, DockLayoutSnapshot, DockPaneAnchor, DockPanesOptions, DockStackNode } from '../dock-layout';
import {
  activateStackPane,
  collectPaneNames,
  dockNodeBesideAncestor,
  findFirstPaneName,
  findParentSplit,
  findStackContainingPane,
  flatSplitChildren,
  flatSplitOf,
  forEachStack,
  removePaneFromStack,
} from './layout-tree';
import { dockMaximizedStack, uncoverDockPane } from './maximize';
import { dockPaneAllows, dockPaneKind } from './panes';
import {
  cloneDockSnapshot,
  dockPaneNames,
  fallbackFloating,
  normalizeDockSnapshot,
  raiseFloatingWindow,
  toDockSnapshot,
  type DockLayoutLike,
} from './snapshot';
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

/** The pane in front in every stack, docked and floating. With `panes`, a floating toolbar's is left out. */
export function dockFrontPanes(layout: DockLayoutLike, panes?: DockPanesOptions | null): string[] {
  const snapshot = toDockSnapshot(layout);
  const front: string[] = [];
  const read = (node: DockLayoutNode | null) =>
    forEachStack(node, (stack) => {
      const pane = stack.panes.includes(stack.activePane ?? '') ? stack.activePane : stack.panes[0];
      if (pane !== undefined && dockPaneKind(panes, pane) !== 'toolbar') front.push(pane);
    });
  read(snapshot.root);
  snapshot.floating.forEach((window) => read(window.root));
  return front;
}

const mates = (stack: DockStackNode | null, pane: string): DockPaneAnchor[] =>
  (stack?.panes ?? []).filter((p) => p !== pane).map((p) => ({ kind: 'stack', with: p }));

/** The anchors that would put `pane` back where it stands now, best first. */
export function dockPaneAnchors(snapshot: DockLayoutSnapshot, pane: string): DockPaneAnchor[] {
  const slot = findInTrays(snapshot.toolbars, pane);
  if (slot) return [{ kind: 'tray', ...slot }];
  // Auto-hidden (#494 D5): back on its strip, in its group if that is still there.
  const group = snapshot.autoHidden?.find((g) => g.panes.includes(pane));
  if (group) {
    const mate = group.panes.find((p) => p !== pane);
    return [{ kind: 'autoHidden', side: group.side, ...(mate === undefined ? {} : { with: mate }) }];
  }
  const window = snapshot.floating.find((w) => collectPaneNames(w.root).includes(pane));
  if (window) return [...mates(findStackContainingPane(window.root, pane), pane), { kind: 'floating', bounds: { ...window.bounds } }];
  const stack = findStackContainingPane(snapshot.root, pane);
  if (!stack) return [];
  const anchors = mates(stack, pane);
  const parent = findParentSplit(snapshot.root, stack);
  if (parent) {
    // A split kept nested in one that runs the same way is read as its flat form (#504 D2): the stack's neighbours
    // and its share are those it has on screen, so it comes back next to the pane it stood beside.
    const split = flatSplitOf(snapshot.root, parent.parent);
    const siblings = flatSplitChildren(split);
    const index = siblings.findIndex(({ node }) => node === stack);
    const horizontal = split.direction === 'horizontal';
    const { share } = siblings[index];
    const beside = (node: DockLayoutNode | undefined, zone: 'left' | 'right' | 'top' | 'bottom') => {
      const reference = node ? findFirstPaneName(node) : null;
      if (reference) anchors.push({ kind: 'beside', pane: reference, zone, share });
    };
    // The closed stack stood before its next sibling and after its previous one.
    beside(siblings[index + 1]?.node, horizontal ? 'left' : 'top');
    beside(siblings[index - 1]?.node, horizontal ? 'right' : 'bottom');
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
  // An emptied group is dropped when the snapshot is normalized.
  snapshot.autoHidden?.forEach((group) => {
    group.panes = group.panes.filter((p) => p !== pane);
  });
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
  const maximized = dockMaximizedStack(snapshot);
  closing.forEach((pane) => removePane(snapshot, pane));
  snapshot.closed = [...(snapshot.closed ?? []).filter((entry) => !closing.includes(entry.pane)), ...entries];
  // The maximised stack is the unit (#507 Q3): a closed tab hands the maximise to the stack's front pane; the last
  // one's close leaves nothing for it to name, and normalize drops it.
  if (maximized && snapshot.maximized !== undefined && closing.includes(snapshot.maximized)) {
    const heir = maximized.panes.includes(maximized.activePane ?? '') ? maximized.activePane : maximized.panes[0];
    if (heir === undefined) delete snapshot.maximized;
    else snapshot.maximized = heir;
  }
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
      activateStackPane(stack, pane);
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
    case 'autoHidden': {
      if (toolbar) return false;
      const group = anchor.with === undefined ? undefined : snapshot.autoHidden?.find((g) => g.panes.includes(anchor.with as string));
      if (group) {
        group.panes.push(pane);
        group.activePane = pane;
      } else {
        snapshot.autoHidden = [...(snapshot.autoHidden ?? []), { side: anchor.side, panes: [pane], activePane: pane, at: [] }];
      }
      return true;
    }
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
  // It shows where it belongs (#507 D9, Q9): a maximise that would hide it is restored, a maximised window it would
  // open under is outranked.
  uncoverDockPane(snapshot, pane);
  return normalizeDockSnapshot(snapshot, panes);
}

/**
 * Show `pane` (#483 D8): a closed pane opens as `openDockPane` opens it (at `where`, or where it last
 * stood). An open one becomes the active pane of its stack, and its floating window, if it has one,
 * comes to the top. An auto-hidden one stays auto-hidden and slides out (#494 D14): the result carries
 * `reveal`, which the dock consumes once. A toolbar in a tray stays as it is. Pure, like the rest:
 * nothing is focused; the consumer writes the result back into `layout` and focuses its own content.
 */
export function showDockPane(
  layout: DockLayoutLike,
  pane: string,
  panes?: DockPanesOptions | null,
  where?: DockPaneAnchor,
): DockLayoutSnapshot {
  const snapshot = intake(layout, panes);
  if (!dockPaneNames(snapshot).includes(pane)) return openDockPane(snapshot, pane, panes, where);
  // A maximise that would hide it is restored (#507 D9, Q9): the user asked to see this pane.
  uncoverDockPane(snapshot, pane);
  const group = snapshot.autoHidden?.find((g) => g.panes.includes(pane));
  if (group) {
    group.activePane = pane;
    return { ...normalizeDockSnapshot(snapshot, panes), reveal: pane };
  }
  const index = snapshot.floating.findIndex((window) => collectPaneNames(window.root).includes(pane));
  const window = index >= 0 ? snapshot.floating[index] : null;
  const stack = findStackContainingPane(window ? window.root : snapshot.root, pane);
  if (stack) activateStackPane(stack, pane);
  if (window) {
    window.activePane = pane;
    raiseFloatingWindow(snapshot, index);
  }
  return normalizeDockSnapshot(snapshot, panes);
}

/** Where `reconcileDockLayout` puts a pane the saved layout does not hold. */
export type DockPanePlacement = 'closed' | DockPaneAnchor | readonly DockPaneAnchor[];

export interface DockReconcileOptions {
  /** The panes the app has now. Every other pane in the saved layout is dropped. */
  panes: readonly string[];
  /** Where a pane the saved layout does not know goes. Default `'closed'`. */
  place?: (pane: string) => DockPanePlacement;
  /** The dock's `panes` input: kinds (a toolbar goes to a tray) and which panes may not close. */
  paneOptions?: DockPanesOptions | null;
  /** Keeps every floating window inside this box (the dock's size now), when given. */
  viewport?: { width: number; height: number };
}

export interface DockReconcileResult {
  layout: DockLayoutSnapshot;
  /** Panes the saved layout held that the app no longer has. */
  dropped: string[];
  /** Panes the app has that the saved layout did not know. */
  added: string[];
}

const anchorsOf = (placement: DockPanePlacement): DockPaneAnchor[] | null =>
  placement === 'closed' ? null : Array.isArray(placement) ? [...placement] : [placement as DockPaneAnchor];

/** The smallest part of a floating window kept inside the viewport, so its caption can be reached. */
const VIEWPORT_GRIP = 48;

function clampToViewport(snapshot: DockLayoutSnapshot, viewport: { width: number; height: number }): void {
  snapshot.floating.forEach((window) => {
    const b = window.bounds;
    const width = b.width === undefined ? undefined : Math.min(b.width, viewport.width);
    const height = b.height === undefined ? undefined : Math.min(b.height, viewport.height);
    const left = Math.max(0, Math.min(b.left, viewport.width - Math.max(width ?? VIEWPORT_GRIP, VIEWPORT_GRIP)));
    const top = Math.max(0, Math.min(b.top, viewport.height - Math.max(height ?? VIEWPORT_GRIP, VIEWPORT_GRIP)));
    window.bounds = { ...b, left, top, ...(width === undefined ? {} : { width }), ...(height === undefined ? {} : { height }) };
  });
}

/** Keeps the first place of every pane: a later stack's copy of a pane is removed. */
function dedupe(snapshot: DockLayoutSnapshot): void {
  const seen = new Set<string>();
  const keepFirst = (node: DockLayoutNode | null) =>
    forEachStack(node, (stack) => {
      stack.panes = stack.panes.filter((pane) => !seen.has(pane) && !!seen.add(pane));
      if (stack.activePane && !stack.panes.includes(stack.activePane)) delete stack.activePane;
    });
  keepFirst(snapshot.root);
  snapshot.floating.forEach((window) => keepFirst(window.root));
}

/**
 * Match a saved layout to the panes the app has now (#483 D9), instead of keeping it or throwing it
 * all away. Panes the app no longer has are dropped (and the stacks, splits, windows and tray rows
 * that leaves empty with them), a pane saved twice keeps its first place, and a pane the layout does
 * not know goes where `place` says: closed, or at an anchor (the first that holds wins; with none,
 * where `openDockPane` puts a pane with nowhere to go). A pane that may not close (`closable: false`)
 * is never left closed. Anything that is not a layout reads as an empty one.
 */
export function reconcileDockLayout(saved: unknown, options: DockReconcileOptions): DockReconcileResult {
  const paneOptions = options.paneOptions ?? null;
  const known = new Set(options.panes);
  const layout = saved && typeof saved === 'object' ? (saved as DockLayoutLike) : null;
  let snapshot = cloneDockSnapshot(toDockSnapshot(layout));
  dedupe(snapshot);

  const held = [...new Set([...dockPaneNames(snapshot), ...(snapshot.closed ?? []).map((entry) => entry.pane)])];
  const dropped = held.filter((pane) => !known.has(pane));
  dropped.forEach((pane) => removePane(snapshot, pane));
  snapshot.closed = snapshot.closed?.filter((entry) => known.has(entry.pane));
  snapshot = normalizeDockSnapshot(snapshot, paneOptions);

  const open = new Set(dockPaneNames(snapshot));
  const closed = new Set((snapshot.closed ?? []).map((entry) => entry.pane));
  const added = options.panes.filter((pane) => !open.has(pane) && !closed.has(pane));
  const required = (pane: string) => !dockPaneAllows(paneOptions, pane, 'closable');
  const reopen = [...closed].filter(required);
  // `place` once per pane: the consumer's callback may be costly, and must not be asked twice.
  const placed = new Map([...added, ...reopen].map((pane) => [pane, anchorsOf(options.place?.(pane) ?? 'closed')] as const));

  // Every pane to show is first recorded closed with its anchors (a reopened one with `place`'s, when
  // it gives any, else its own), then opened from them: the first anchor that holds wins.
  snapshot.closed = [
    ...(snapshot.closed ?? []).map((entry) => {
      const anchors = reopen.includes(entry.pane) ? placed.get(entry.pane) : null;
      return anchors && anchors.length > 0 ? { pane: entry.pane, at: anchors } : entry;
    }),
    ...added.map((pane) => ({ pane, at: placed.get(pane) ?? [] })),
  ];
  const opening = [...added.filter((pane) => placed.get(pane) !== null || required(pane)), ...reopen];
  snapshot = opening.reduce((next, pane) => openDockPane(next, pane, paneOptions), snapshot);

  if (options.viewport) clampToViewport(snapshot, options.viewport);
  return { layout: normalizeDockSnapshot(snapshot, paneOptions), dropped, added };
}

import type {
  DockAutoHiddenGroup,
  DockClosedPane,
  DockFloatingPaneBounds,
  DockFloatingStackLayout,
  DockLayout,
  DockLayoutNode,
  DockLayoutSnapshot,
  DockPanesOptions,
  DockToolbarTrays,
  DockTraySide,
} from '../dock-layout';
import { floatingZIndex } from './geometry';
import {
  cloneLayoutNode,
  collectPaneNames,
  findFirstPaneName,
  findStackContainingPane,
  forEachStack,
  normalizeFloatingLayout,
  normalizeLayoutNode,
} from './layout-tree';
import { dockPaneCanMaximize, dockPaneKind } from './panes';
import { DOCK_TRAY_SIDES, cleanTrays, insertIntoTrays, removeFromTrays, trayPanes } from './trays';

/**
 * The layout's three intake functions — any accepted shape to a snapshot, a
 * detached copy, and the canonical form — plus the questions every other part
 * asks of a snapshot. Intake is silent sanitizing: whatever arrives is turned
 * into a layout the dock can display, never an error.
 */

/** Every shape the dock's `layout` input accepts: a snapshot, a layout, a bare docked root, or nothing. */
export type DockLayoutLike = DockLayoutSnapshot | DockLayout | DockLayoutNode | null | undefined;

export const EMPTY_DOCK_LAYOUT: DockLayoutSnapshot = { root: null, floating: [] };

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Rows of strings only; anything else a consumer's JSON holds is dropped. */
function sanitizeTrays(trays: unknown): DockToolbarTrays | undefined {
  if (!trays || typeof trays !== 'object') return undefined;
  const source = trays as Record<string, unknown>;
  const result: DockToolbarTrays = {};
  DOCK_TRAY_SIDES.forEach((side) => {
    const rows = source[side];
    if (!Array.isArray(rows)) return;
    result[side] = rows
      .filter((row): row is { panes: unknown[] } => !!row && Array.isArray((row as { panes?: unknown }).panes))
      .map((row) => ({ panes: row.panes.filter((pane): pane is string => typeof pane === 'string') }));
  });
  return cleanTrays(result);
}

function sanitizeClosed(closed: unknown): DockClosedPane[] | undefined {
  if (!Array.isArray(closed)) return undefined;
  const entries = closed.filter(
    (entry): entry is DockClosedPane => !!entry && typeof (entry as DockClosedPane).pane === 'string' && Array.isArray((entry as DockClosedPane).at),
  );
  return entries.length > 0 ? json(entries) : undefined;
}

const isSide = (side: unknown): side is DockTraySide => (DOCK_TRAY_SIDES as readonly unknown[]).includes(side);

/** Groups with a side and string panes only (#494 D1); `at` an array, `share` a fraction. */
function sanitizeAutoHidden(groups: unknown): DockAutoHiddenGroup[] | undefined {
  if (!Array.isArray(groups)) return undefined;
  const result = groups
    .filter((group): group is DockAutoHiddenGroup => !!group && isSide((group as DockAutoHiddenGroup).side) && Array.isArray((group as DockAutoHiddenGroup).panes))
    .map((group) => {
      const next: DockAutoHiddenGroup = {
        side: group.side,
        panes: group.panes.filter((pane): pane is string => typeof pane === 'string'),
        at: Array.isArray(group.at) ? json(group.at) : [],
      };
      if (typeof group.activePane === 'string') next.activePane = group.activePane;
      if (typeof group.share === 'number' && Number.isFinite(group.share) && group.share > 0 && group.share < 1) next.share = group.share;
      return next;
    });
  return result.length > 0 ? result : undefined;
}

/** Any accepted layout shape as a snapshot (a bare node is the docked root). A legacy `titles` key is dropped (#474 D5). */
export function toDockSnapshot(value: DockLayoutLike): DockLayoutSnapshot {
  if (!value) return { root: null, floating: [] };
  if ((value as DockLayoutNode).kind) return { root: value as DockLayoutNode, floating: [] };
  const layout = value as DockLayoutSnapshot | DockLayout;
  const result: DockLayoutSnapshot = {
    root: layout.root ?? null,
    floating: Array.isArray(layout.floating) ? layout.floating.map((floating) => normalizeFloatingLayout(floating)) : [],
  };
  const toolbars = sanitizeTrays(layout.toolbars);
  if (toolbars) result.toolbars = toolbars;
  const closed = sanitizeClosed(layout.closed);
  if (closed) result.closed = closed;
  const autoHidden = sanitizeAutoHidden(layout.autoHidden);
  if (autoHidden) result.autoHidden = autoHidden;
  if (typeof layout.reveal === 'string') result.reveal = layout.reveal;
  if (typeof layout.maximized === 'string') result.maximized = layout.maximized;
  return result;
}

/** A deep copy: the core mutates its working tree, never the consumer's. */
export function cloneDockSnapshot(snapshot: DockLayoutSnapshot): DockLayoutSnapshot {
  const result: DockLayoutSnapshot = {
    root: cloneLayoutNode(snapshot.root),
    floating: json(snapshot.floating ?? []) as DockFloatingStackLayout[],
  };
  if (snapshot.toolbars) result.toolbars = json(snapshot.toolbars);
  if (snapshot.closed) result.closed = json(snapshot.closed);
  if (snapshot.autoHidden) result.autoHidden = json(snapshot.autoHidden);
  if (snapshot.reveal !== undefined) result.reveal = snapshot.reveal;
  if (snapshot.maximized !== undefined) result.maximized = snapshot.maximized;
  return result;
}

/** A floating window that holds exactly one toolbar (#474 D10). */
export function isToolbarWindow(window: DockFloatingStackLayout, panes: DockPanesOptions | null | undefined): boolean {
  return window.root?.kind === 'stack' && window.root.panes.length === 1 && dockPaneKind(panes, window.root.panes[0]) === 'toolbar';
}

/** A floating window at (40, 40), sized by its content: where a pane with nowhere else to go appears. */
export function fallbackFloating(pane: string): DockFloatingStackLayout {
  return { bounds: { left: 40, top: 40 }, root: { kind: 'stack', panes: [pane], activePane: pane }, activePane: pane };
}

/** The smallest stored size at which a document or tool window's chrome still works. */
export const FLOATING_INTAKE_MINIMUM = { width: 160, height: 120 } as const;

/**
 * A window's pixel sizes, raised to `FLOATING_INTAKE_MINIMUM`. A toolbar window
 * has no floor and no height (#474): its height is always its content's, wrapped
 * or not (D10, D16 per axis), and the sheet keeps it from getting narrower than
 * a toolbar may be in a tray. A floor here would open a status bar up into a
 * 120px box.
 */
/**
 * The smallest size of a window that holds `node`: `FLOATING_INTAKE_MINIMUM` for each stack along each axis. Two
 * stacks one above the other are 160 × 240, two side by side 320 × 120.
 */
function floatingTreeMinimum(node: DockLayoutNode): { width: number; height: number } {
  if (node.kind === 'stack') return { ...FLOATING_INTAKE_MINIMUM };
  const sizes = node.children.map(floatingTreeMinimum);
  const sum = (axis: 'width' | 'height') => sizes.reduce((total, size) => total + size[axis], 0);
  const widest = (axis: 'width' | 'height') => Math.max(0, ...sizes.map((size) => size[axis]));
  return node.direction === 'horizontal' ? { width: sum('width'), height: widest('height') } : { width: widest('width'), height: sum('height') };
}

/**
 * A window whose root is a split, with an axis it has no pixels for, gets that axis from `floatingTreeMinimum`
 * (#492 D4). A splitter shares out the space it measures, and a window sized by its content gives it none: the
 * window would collapse to its chrome. A window whose root is one stack keeps sizing itself (#474 D16).
 */
function sizeSplitFloatingBounds(bounds: DockFloatingPaneBounds, root: DockLayoutNode): DockFloatingPaneBounds {
  if (root.kind !== 'split' || (bounds.width !== undefined && bounds.height !== undefined)) return bounds;
  const minimum = floatingTreeMinimum(root);
  return { ...bounds, width: bounds.width ?? minimum.width, height: bounds.height ?? minimum.height };
}

export function floorFloatingBounds(bounds: DockFloatingPaneBounds, toolbar: boolean): DockFloatingPaneBounds {
  const { width, height, ...position } = bounds;
  if (toolbar) return width === undefined ? position : { ...position, width };
  return {
    ...position,
    ...(width === undefined ? {} : { width: Math.max(width, FLOATING_INTAKE_MINIMUM.width) }),
    ...(height === undefined ? {} : { height: Math.max(height, FLOATING_INTAKE_MINIMUM.height) }),
  };
}

/**
 * The highest `zIndex` a floating window keeps (#483 S6). The dock is not a stacking context, so its
 * windows share the page's with Bootstrap's dropdowns (1000), its fixed navbar (1030) and the body
 * overlays (1050 up). Each raise writes `max + 2` into the layout, and a saved layout keeps it, so
 * after some 500 raises a window would cover them all.
 */
export const FLOATING_Z_CEILING = 500;

/** Raise floating window `index` above the others, as the dock does on a press (`max + 2`, at least 12). Mutates. */
export function raiseFloatingWindow(snapshot: DockLayoutSnapshot, index: number): void {
  const others = snapshot.floating.reduce((max, window, i) => (i === index ? max : Math.max(max, floatingZIndex(window, i))), 0);
  const window = snapshot.floating[index];
  if (window) window.zIndex = Math.max(others + 2, 12);
}

/**
 * Renumbers the windows' `zIndex` to `10 + 2 × rank`, in their current stacking order, once one
 * passes `FLOATING_Z_CEILING`. A consumer's pinned window keeps its place in the order, not its
 * number. Returns new window objects; the input is not touched.
 */
export function compactFloatingZIndex(windows: readonly DockFloatingStackLayout[]): DockFloatingStackLayout[] {
  const z = windows.map((window, index) => floatingZIndex(window, index));
  if (!z.some((value) => value > FLOATING_Z_CEILING)) return [...windows];
  const rank = windows.map((_, index) => index).sort((a, b) => z[a] - z[b] || a - b);
  return windows.map((window, index) => ({ ...window, zIndex: 10 + 2 * rank.indexOf(index) }));
}

/**
 * The canonical form:
 * - empty stacks pruned, 0/1-child splits collapsed, a same-direction child
 *   merged into its split when both carry weights (one without stays nested,
 *   #504 D1), floating windows without content dropped, and every floating
 *   window's `activePane` pointing at a pane it holds;
 * - with `panes`, toolbars found in a stack moved to the first row of the top
 *   tray, and anything in a tray that is not a toolbar floated (#474 D9);
 * - every floating window's pixel sizes floored (`floorFloatingBounds`; a
 *   toolbar window, known only with `panes`, has no floor and no height), and a
 *   window whose root is a split given the sizes it lacks (#492 D4);
 * - trays without empty rows or duplicates, and without a pane the tree holds;
 * - `closed` keeping one entry per pane that is not open (#474 D15);
 * - the windows' `zIndex` compacted once one passes `FLOATING_Z_CEILING` (#483);
 * - auto-hidden groups without a pane open elsewhere, a duplicate or an empty group (#494 D1), and no `reveal`,
 *   which the dock consumes from the layout it is given and never writes back;
 * - a docked `maximized` only while it names a pane of a stack in a split of the tree, and a window's `maximized`
 *   only as `true` on a window that is no toolbar; either only while every pane it covers may maximise (#507 D1).
 *
 * It mutates the snapshot's trees: hand it a copy.
 */
export function normalizeDockSnapshot(snapshot: DockLayoutSnapshot, panes?: DockPanesOptions | null): DockLayoutSnapshot {
  let toolbars = snapshot.toolbars;
  const floating = [...snapshot.floating];
  if (panes) {
    const isToolbar = (pane: string) => dockPaneKind(panes, pane) === 'toolbar';
    const strays: string[] = [];
    const strip = (node: DockLayoutNode | null) =>
      forEachStack(node, (stack) => {
        strays.push(...stack.panes.filter(isToolbar));
        stack.panes = stack.panes.filter((pane) => !isToolbar(pane));
      });
    strip(snapshot.root);
    floating.filter((window) => !isToolbarWindow(window, panes)).forEach((window) => strip(window.root));
    (snapshot.autoHidden ?? []).forEach((group) => {
      strays.push(...group.panes.filter(isToolbar));
      group.panes = group.panes.filter((pane) => !isToolbar(pane));
    });
    const misplaced = trayPanes(toolbars).filter((pane) => !isToolbar(pane));
    toolbars = misplaced.reduce<DockToolbarTrays | undefined>((trays, pane) => removeFromTrays(trays, pane), toolbars);
    toolbars = strays.reduce<DockToolbarTrays | undefined>(
      (trays, pane) => insertIntoTrays(trays, pane, { side: 'top', row: 0, index: Number.MAX_SAFE_INTEGER }),
      toolbars,
    );
    floating.push(...misplaced.map(fallbackFloating));
  }
  const windows = floating
    .map((window) => {
      const root = normalizeLayoutNode(window.root);
      if (!root) return null;
      const held = collectPaneNames(root);
      const next: DockFloatingStackLayout = { ...window, root };
      next.bounds = floorFloatingBounds(sizeSplitFloatingBounds(window.bounds, root), isToolbarWindow(next, panes));
      // Maximised only as `true`, never a toolbar window, never one holding a pane that may not maximise (#507 D1, D5).
      if (next.maximized !== true || isToolbarWindow(next, panes) || !held.every((pane) => dockPaneCanMaximize(panes, pane))) delete next.maximized;
      if (!next.activePane || !held.includes(next.activePane)) {
        const fallback = findFirstPaneName(root);
        if (fallback) next.activePane = fallback;
        else delete next.activePane;
      }
      return next;
    })
    .filter((window): window is DockFloatingStackLayout => window !== null);
  const root = normalizeLayoutNode(snapshot.root);
  const placed = new Set([...collectPaneNames(root), ...windows.flatMap((window) => collectPaneNames(window.root))]);
  const unplaced: DockToolbarTrays = {};
  DOCK_TRAY_SIDES.forEach((side) => {
    const rows = toolbars?.[side];
    if (rows) unplaced[side] = rows.map((row) => ({ panes: row.panes.filter((pane) => !placed.has(pane)) }));
  });
  const trays = cleanTrays(unplaced);
  const autoHidden = normalizeAutoHidden(snapshot.autoHidden, new Set([...placed, ...trayPanes(trays)]));
  const open = new Set([...placed, ...trayPanes(trays), ...autoHidden.flatMap((group) => group.panes)]);
  const latest = new Map<string, DockClosedPane>();
  (snapshot.closed ?? []).filter((entry) => !open.has(entry.pane)).forEach((entry) => {
    latest.delete(entry.pane);
    latest.set(entry.pane, entry);
  });
  const result: DockLayoutSnapshot = { root, floating: compactFloatingZIndex(windows) };
  if (trays) result.toolbars = trays;
  if (latest.size > 0) result.closed = [...latest.values()];
  if (autoHidden.length > 0) result.autoHidden = autoHidden;
  // A docked maximise names a pane of a stack in a split of the tree, whose panes may all maximise (#507 D1).
  const maximized = typeof snapshot.maximized === 'string' && root?.kind === 'split' ? findStackContainingPane(root, snapshot.maximized) : null;
  if (maximized && maximized.panes.every((pane) => dockPaneCanMaximize(panes, pane))) result.maximized = snapshot.maximized;
  return result;
}

/**
 * The auto-hidden groups in canonical form (#494 D1): a pane open anywhere else stays there and leaves its group,
 * a pane in two groups keeps the first, an empty group is dropped, and `activePane` names a pane the group holds.
 */
function normalizeAutoHidden(groups: readonly DockAutoHiddenGroup[] | undefined, elsewhere: ReadonlySet<string>): DockAutoHiddenGroup[] {
  const seen = new Set(elsewhere);
  return (groups ?? [])
    .map((group) => {
      const panes = group.panes.filter((pane) => !seen.has(pane) && !!seen.add(pane));
      const next: DockAutoHiddenGroup = { ...group, panes };
      if (!next.activePane || !panes.includes(next.activePane)) {
        if (panes.length > 0) next.activePane = panes[0];
        else delete next.activePane;
      }
      return next;
    })
    .filter((group) => group.panes.length > 0);
}

/** Every pane the layout places: docked, floating, in the trays, then auto-hidden. */
export function dockPaneNames(snapshot: DockLayoutSnapshot): string[] {
  return [
    ...collectPaneNames(snapshot.root),
    ...snapshot.floating.flatMap((window) => collectPaneNames(window.root)),
    ...trayPanes(snapshot.toolbars),
    ...(snapshot.autoHidden ?? []).flatMap((group) => group.panes),
  ];
}

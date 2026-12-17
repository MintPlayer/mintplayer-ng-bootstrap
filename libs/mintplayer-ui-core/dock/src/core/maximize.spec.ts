import { describe, expect, it } from 'vitest';
import type { DockFloatingStackLayout, DockLayout, DockLayoutNode, DockLayoutSnapshot, DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import { autoHideDockPane, pinDockPane } from './auto-hide';
import { closeDockPane, closeDockPanes, openDockPane, showDockPane } from './closing';
import { normalizeFloatingLayout } from './layout-tree';
import { dockPaneCanMaximize } from './panes';
import {
  dockMaximizedPane,
  isDockPaneMaximized,
  maximizeDockPane,
  restoreDockLayout,
  restoreDockPane,
} from './maximize';
import { cloneDockSnapshot, normalizeDockSnapshot, toDockSnapshot } from './snapshot';

/**
 * #507: maximise and restore. The tree and a window's bounds are the restore state (D1): a docked maximise names a
 * pane whose stack fills the docked area, a floating one flags its window, and nothing else changes.
 */

const stack = (...panes: string[]): DockStackNode => ({ kind: 'stack', panes, activePane: panes[0] });
const h = (sizes: number[], ...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'horizontal', sizes, children });
const v = (sizes: number[], ...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'vertical', sizes, children });
const window = (left: number, root: DockLayoutNode, extra: Partial<DockFloatingStackLayout> = {}): DockFloatingStackLayout => ({
  bounds: { left, top: 20, width: 300, height: 200 },
  root,
  activePane: root.kind === 'stack' ? root.panes[0] : undefined,
  ...extra,
});

const PANES: DockPanesOptions = {
  drawing: { title: 'Drawing' },
  second: { title: 'Second drawing' },
  draw: { title: 'Draw', kind: 'tool' },
  output: { title: 'Output', kind: 'tool' },
  props: { title: 'Properties', kind: 'tool' },
  hidden: { title: 'Hidden', kind: 'tool' },
  preview: { title: 'Preview', kind: 'tool' },
  view3d: { title: '3D view', kind: 'tool' },
  fixed: { title: 'Fixed', kind: 'tool', maximizable: false },
  status: { title: 'Status', kind: 'toolbar' },
  closedOne: { title: 'Closed', kind: 'tool' },
};

/** Draw | (drawing+second over Output) | Properties; a floating preview and 3D view; a toolbar; an auto-hidden tool. */
const layout = (): DockLayout => ({
  root: h([1, 4, 1], stack('draw'), v([3, 1], stack('drawing', 'second'), stack('output')), stack('props')),
  floating: [window(10, stack('preview')), window(400, stack('view3d'))],
  toolbars: { top: [{ panes: ['status'] }] },
  autoHidden: [{ side: 'right', panes: ['hidden'], at: [] }],
});

const canonical = (value: DockLayout | DockLayoutSnapshot) => normalizeDockSnapshot(cloneDockSnapshot(toDockSnapshot(value)), PANES);

describe('maximizeDockPane: a docked stack (D1, D2)', () => {
  it('names the pane and changes nothing in the tree', () => {
    const before = canonical(layout());
    const after = maximizeDockPane(before, 'drawing', PANES);
    expect(after.maximized).toBe('drawing');
    expect(after.root).toEqual(before.root);
    expect(after.floating).toEqual(before.floating);
    expect(dockMaximizedPane(after)).toBe('drawing');
  });

  it('a stack-mate counts as maximised with it: the stack is the unit', () => {
    const after = maximizeDockPane(layout(), 'drawing', PANES);
    expect(isDockPaneMaximized(after, 'drawing')).toBe(true);
    expect(isDockPaneMaximized(after, 'second')).toBe(true);
    expect(isDockPaneMaximized(after, 'output')).toBe(false);
  });

  it('restore gives back exactly the layout it started from: tree, weights, active tabs', () => {
    const before = canonical({ ...layout(), root: h([1, 4, 1], stack('draw'), v([3, 1], { ...stack('drawing', 'second'), activePane: 'second' }, stack('output')), stack('props')) });
    const restored = restoreDockPane(maximizeDockPane(before, 'second', PANES), 'second', PANES);
    expect(restored).toEqual(before);
    expect(restoreDockLayout(maximizeDockPane(before, 'drawing', PANES), PANES)).toEqual(before);
  });

  it('a second docked maximise moves it (D3)', () => {
    const after = maximizeDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'output', PANES);
    expect(dockMaximizedPane(after)).toBe('output');
  });

  it('refuses a stack that is the whole tree, a toolbar, an auto-hidden or closed pane, and a pane it does not know', () => {
    const lone: DockLayout = { root: stack('drawing'), floating: [] };
    expect(maximizeDockPane(lone, 'drawing', PANES).maximized).toBeUndefined();
    ['status', 'hidden', 'closedOne', 'nobody'].forEach((pane) => {
      expect(maximizeDockPane(layout(), pane, PANES).maximized).toBeUndefined();
      expect(maximizeDockPane(layout(), pane, PANES).floating.some((w) => w.maximized)).toBe(false);
    });
  });

  it('refuses a stack holding a pane with `maximizable: false` (D5)', () => {
    const withFixed: DockLayout = { root: h([1, 1], stack('drawing'), stack('output', 'fixed')), floating: [] };
    expect(maximizeDockPane(withFixed, 'output', PANES).maximized).toBeUndefined();
    expect(dockPaneCanMaximize(PANES, 'fixed')).toBe(false);
    expect(dockPaneCanMaximize(PANES, 'status')).toBe(false);
    expect(dockPaneCanMaximize(PANES, 'drawing')).toBe(true);
  });
});

describe('maximizeDockPane: a floating window (D1, D3)', () => {
  it('flags the window and leaves its bounds: they are what restore gives back', () => {
    const before = canonical(layout());
    const after = maximizeDockPane(before, 'preview', PANES);
    expect(after.floating[0].maximized).toBe(true);
    expect(after.floating[0].bounds).toEqual(before.floating[0].bounds);
    expect(after.maximized).toBeUndefined();
    expect(isDockPaneMaximized(after, 'preview')).toBe(true);
    expect(dockMaximizedPane(after)).toBeNull();
    expect(restoreDockPane(after, 'preview', PANES)).toEqual(before);
  });

  it('each window maximises on its own, and beside a docked maximise', () => {
    const after = maximizeDockPane(maximizeDockPane(maximizeDockPane(layout(), 'preview', PANES), 'view3d', PANES), 'drawing', PANES);
    expect(after.floating.map((w) => w.maximized)).toEqual([true, true]);
    expect(after.maximized).toBe('drawing');
    const one = restoreDockPane(after, 'preview', PANES);
    expect(one.floating.map((w) => !!w.maximized)).toEqual([false, true]);
    expect(one.maximized).toBe('drawing');
    const none = restoreDockLayout(after, PANES);
    expect(none.floating.some((w) => w.maximized)).toBe(false);
    expect(none.maximized).toBeUndefined();
  });

  it('a pane in a window with a split maximises its window', () => {
    const split: DockLayout = { root: h([1, 1], stack('drawing'), stack('output')), floating: [window(10, h([1, 1], stack('preview'), stack('view3d')))] };
    expect(maximizeDockPane(split, 'view3d', PANES).floating[0].maximized).toBe(true);
  });

  it('refuses a toolbar window and a window holding a pane with `maximizable: false`', () => {
    const windows: DockLayout = { root: null, floating: [window(10, stack('status')), window(30, stack('fixed'))] };
    const after = maximizeDockPane(maximizeDockPane(windows, 'status', PANES), 'fixed', PANES);
    expect(after.floating.some((w) => w.maximized)).toBe(false);
  });
});

describe('intake and normalize (D1)', () => {
  it('every intake function carries both fields', () => {
    const value: DockLayout = { ...layout(), maximized: 'drawing', floating: [window(10, stack('preview'), { maximized: true })] };
    expect(toDockSnapshot(value).maximized).toBe('drawing');
    expect(toDockSnapshot(value).floating[0].maximized).toBe(true);
    const snapshot = toDockSnapshot(value);
    expect(cloneDockSnapshot(snapshot).maximized).toBe('drawing');
    expect(cloneDockSnapshot(snapshot).floating[0].maximized).toBe(true);
    expect(normalizeDockSnapshot(cloneDockSnapshot(snapshot), PANES).maximized).toBe('drawing');
    expect(normalizeFloatingLayout(window(10, stack('preview'), { maximized: true })).maximized).toBe(true);
  });

  it('drops a docked maximise naming a pane outside the tree: floating, auto-hidden, in a tray, closed or unknown', () => {
    ['preview', 'hidden', 'status', 'closedOne', 'nobody'].forEach((pane) => {
      expect(canonical({ ...layout(), maximized: pane }).maximized).toBeUndefined();
    });
  });

  it('drops a docked maximise whose stack is the whole tree, or that holds a pane that may not maximise', () => {
    expect(canonical({ root: stack('drawing', 'second'), floating: [], maximized: 'drawing' }).maximized).toBeUndefined();
    expect(canonical({ root: h([1, 1], stack('drawing'), stack('output', 'fixed')), floating: [], maximized: 'output' }).maximized).toBeUndefined();
  });

  it("drops a toolbar window's flag, and any flag that is not true", () => {
    const after = canonical({ root: null, floating: [window(10, stack('status'), { maximized: true }), window(30, stack('preview'), { maximized: 'yes' as unknown as boolean })] });
    expect(after.floating.some((w) => w.maximized)).toBe(false);
    expect(toDockSnapshot({ root: null, floating: [], maximized: 3 as unknown as string }).maximized).toBeUndefined();
  });

  it('a restored window carries no `maximized: false`', () => {
    const after = restoreDockPane(maximizeDockPane(layout(), 'preview', PANES), 'preview', PANES);
    expect('maximized' in after.floating[0]).toBe(false);
  });
});

describe('closing and auto-hiding the maximised stack (D9, Q3)', () => {
  it('closing one tab of several keeps the maximise, on a stack-mate', () => {
    const after = closeDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'drawing', PANES);
    expect(after.maximized).toBe('second');
    expect(isDockPaneMaximized(after, 'second')).toBe(true);
  });

  it('closing a tab the maximise does not name keeps it as it is', () => {
    const after = closeDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'second', PANES);
    expect(after.maximized).toBe('drawing');
  });

  it("closing the stack's last pane restores: the maximise is dropped", () => {
    const after = closeDockPanes(maximizeDockPane(layout(), 'drawing', PANES), ['drawing', 'second'], PANES);
    expect(after.maximized).toBeUndefined();
    const tool = closeDockPane(maximizeDockPane(layout(), 'output', PANES), 'output', PANES);
    expect(tool.maximized).toBeUndefined();
  });

  it('closing a maximised window drops it with the window', () => {
    const after = closeDockPane(maximizeDockPane(layout(), 'preview', PANES), 'preview', PANES);
    expect(after.floating.some((w) => w.maximized)).toBe(false);
  });

  it('auto-hiding the maximised stack drops the maximise', () => {
    const after = autoHideDockPane(maximizeDockPane(layout(), 'props', PANES), 'props', PANES);
    expect(after.maximized).toBeUndefined();
  });
});

describe('showing and opening while maximised (D9, Q9)', () => {
  it('a pane docked outside the maximised stack restores it first', () => {
    const after = showDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'output', PANES);
    expect(after.maximized).toBeUndefined();
  });

  it('a pane in the maximised stack keeps it, and comes to the front', () => {
    const after = showDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'second', PANES);
    expect(after.maximized).toBe('drawing');
    const front = after.root?.kind === 'split' && after.root.children[1].kind === 'split' ? after.root.children[1].children[0] : null;
    expect(front?.kind === 'stack' && front.activePane).toBe('second');
  });

  it('a floating pane keeps a docked maximise, and comes to the top', () => {
    const after = showDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'preview', PANES);
    expect(after.maximized).toBe('drawing');
    expect(after.floating[0].zIndex).toBeGreaterThan(after.floating[1].zIndex ?? 0);
  });

  it('an auto-hidden pane keeps a docked maximise: its slide-out opens over it', () => {
    const after = showDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'hidden', PANES);
    expect(after.maximized).toBe('drawing');
    expect(after.reveal).toBe('hidden');
  });

  it('a docked or auto-hidden pane restores every maximised window: they cover the docked area (Q9)', () => {
    const maxed = maximizeDockPane(maximizeDockPane(layout(), 'preview', PANES), 'view3d', PANES);
    expect(showDockPane(maxed, 'output', PANES).floating.some((w) => w.maximized)).toBe(false);
    expect(showDockPane(maxed, 'hidden', PANES).floating.some((w) => w.maximized)).toBe(false);
  });

  /** The 3D view's window stands high in the stacking order, as one raised by a press does. */
  const high = (): DockLayout => ({ ...layout(), floating: [window(10, stack('preview')), window(400, stack('view3d'), { zIndex: 50 })] });

  it('a floating pane is raised above a maximised window instead of restoring it', () => {
    const maxed = maximizeDockPane(high(), 'view3d', PANES);
    const after = showDockPane(maxed, 'preview', PANES);
    expect(after.floating[1].maximized).toBe(true);
    expect(after.floating[0].zIndex).toBeGreaterThan(after.floating[1].zIndex ?? 0);
  });

  it('a toolbar in a tray changes nothing: the trays are never covered', () => {
    const maxed = maximizeDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'preview', PANES);
    expect(showDockPane(maxed, 'status', PANES)).toEqual(maxed);
  });

  it('a closed pane that reopens docked outside the maximised stack restores it; into it, keeps it', () => {
    const closed = closeDockPane(layout(), 'output', PANES);
    const outside = openDockPane(maximizeDockPane(closed, 'drawing', PANES), 'output', PANES);
    expect(outside.maximized).toBeUndefined();
    const into = openDockPane(maximizeDockPane(closed, 'drawing', PANES), 'output', PANES, { kind: 'stack', with: 'drawing' });
    expect(into.maximized).toBe('drawing');
  });

  it('a closed pane that reopens floating keeps a docked maximise, and opens above a maximised window', () => {
    const maxed = maximizeDockPane(maximizeDockPane(high(), 'drawing', PANES), 'view3d', PANES);
    const after = openDockPane(maxed, 'closedOne', PANES);
    expect(after.maximized).toBe('drawing');
    const opened = after.floating.findIndex((w) => w.root?.kind === 'stack' && w.root.panes.includes('closedOne'));
    expect(after.floating[1].maximized).toBe(true);
    expect(after.floating[opened].zIndex).toBeGreaterThan(after.floating[1].zIndex ?? 0);
  });

  it('pinning a stack back into the tree restores a docked maximise and every maximised window', () => {
    const maxed = maximizeDockPane(maximizeDockPane(layout(), 'drawing', PANES), 'preview', PANES);
    const after = pinDockPane(maxed, 'hidden', PANES);
    expect(after.maximized).toBeUndefined();
    expect(after.floating.some((w) => w.maximized)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import type { DockLayout, DockLayoutNode, DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import { closeDockPane, closeDockPanes, dockOpenPanes, dockPaneAnchors, isDockPaneOpen, openDockPane } from './closing';
import { collectPaneNames } from './layout-tree';
import { normalizeDockSnapshot, toDockSnapshot } from './snapshot';

const stack = (...panes: string[]): DockStackNode => ({ kind: 'stack', panes, activePane: panes[0] });
const h = (sizes: number[], ...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'horizontal', sizes, children });
const v = (sizes: number[], ...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'vertical', sizes, children });

/** #474 D15 and the S5 edit sequences. */
describe('closing and reopening panes by name', () => {
  it('closes a pane and reopens it in the stack it shared', () => {
    const closed = closeDockPane({ root: h([0.5, 0.5], stack('a', 'b'), stack('c')) }, 'a');
    expect(isDockPaneOpen(closed, 'a')).toBe(false);
    expect(closed.closed).toEqual([{ pane: 'a', at: [{ kind: 'stack', with: 'b' }, { kind: 'beside', pane: 'c', zone: 'left', share: 0.5 }] }]);
    const reopened = openDockPane(closed, 'a');
    expect(reopened.root).toMatchObject({ children: [{ panes: ['b', 'a'], activePane: 'a' }, { panes: ['c'] }] });
    expect(reopened.closed).toBeUndefined();
  });

  it('follows the stack mate after it moved', () => {
    const closed = closeDockPane({ root: h([0.5, 0.5], stack('a', 'b'), stack('c')) }, 'a');
    const moved = normalizeDockSnapshot({ ...closed, root: h([0.5, 0.5], stack('c', 'b'), stack('d')) });
    expect(openDockPane(moved, 'a').root).toMatchObject({ children: [{ panes: ['c', 'b', 'a'] }, { panes: ['d'] }] });
  });

  it('reopens a lone pane left of the whole column it stood beside, with its share', () => {
    const closed = closeDockPane({ root: h([0.3, 0.7], stack('a'), v([0.5, 0.5], stack('b'), stack('c'))) }, 'a');
    const reopened = openDockPane(closed, 'a');
    expect(reopened.root).toMatchObject({ kind: 'split', direction: 'horizontal', children: [{ panes: ['a'] }, { kind: 'split', direction: 'vertical' }] });
    expect((reopened.root as DockSplitNode).sizes?.map((s) => Number(s.toFixed(2)))).toEqual([0.3, 0.7]);
  });

  it('tries the next anchor, then floats at (40, 40) sized by its content', () => {
    const first = closeDockPane({ root: h([0.3, 0.7], stack('a'), v([0.5, 0.5], stack('b'), stack('c'))) }, 'a');
    expect(first.closed?.[0].at.map((anchor) => (anchor.kind === 'beside' ? anchor.pane : anchor.kind))).toEqual(['b']);
    const empty = closeDockPanes(first, ['b', 'c']);
    expect(dockOpenPanes(empty)).toEqual([]);
    const reopened = openDockPane(empty, 'a');
    expect(reopened.floating).toEqual([{ bounds: { left: 40, top: 40 }, root: { kind: 'stack', panes: ['a'], activePane: 'a' }, activePane: 'a' }]);
  });

  it('closes a whole window so either pane brings the other back into its stack', () => {
    const layout: DockLayout = { root: stack('doc'), floating: [{ bounds: { left: 10, top: 20, width: 200, height: 150 }, root: stack('x', 'y') }] };
    const closed = closeDockPanes(layout, ['x', 'y']);
    expect(closed.floating).toEqual([]);
    const y = openDockPane(closed, 'y');
    expect(y.floating[0]).toMatchObject({ bounds: { left: 10, top: 20, width: 200, height: 150 }, root: { panes: ['y'] } });
    expect(openDockPane(y, 'x').floating[0].root).toMatchObject({ panes: ['y', 'x'] });
  });

  it('puts a toolbar back in its tray slot, or at the end of a shorter row', () => {
    const panes: DockPanesOptions = { t1: { kind: 'toolbar' }, t2: { kind: 'toolbar' }, t3: { kind: 'toolbar' } };
    const layout: DockLayout = { root: stack('doc'), toolbars: { top: [{ panes: ['t1', 't2', 't3'] }] } };
    const closed = closeDockPane(layout, 't2', panes);
    expect(closed.toolbars).toEqual({ top: [{ panes: ['t1', 't3'] }] });
    expect(openDockPane(closed, 't2', panes).toolbars).toEqual({ top: [{ panes: ['t1', 't2', 't3'] }] });
    const shorter = closeDockPane(closed, 't3', panes);
    expect(openDockPane(shorter, 't2', panes).toolbars).toEqual({ top: [{ panes: ['t1', 't2'] }] });
  });

  it('refuses a pane that may not close, and leaves an open pane where it is', () => {
    const layout: DockLayout = { root: h([0.5, 0.5], stack('a'), stack('b')) };
    expect(isDockPaneOpen(closeDockPane(layout, 'a', { a: { closable: false } }), 'a')).toBe(true);
    expect(openDockPane(layout, 'a').root).toEqual(normalizeDockSnapshot(toDockSnapshot(layout)).root);
  });

  it('opens a pane at an anchor the caller names', () => {
    const opened = openDockPane({ root: stack('a') }, 'n', null, { kind: 'beside', pane: 'a', zone: 'bottom', share: 0.25 });
    expect(opened.root).toMatchObject({ kind: 'split', direction: 'vertical', sizes: [0.75, 0.25], children: [{ panes: ['a'] }, { panes: ['n'] }] });
  });

  // #504 D2: a split kept nested in one that runs the same way is read as its flat form, so a pane remembers the
  // neighbour it had on screen, and comes back there. Read as the nest, it came back below the nest's first pane.
  it('reopens a pane that stood below a nest where it stood: at the bottom', () => {
    const panes: DockPanesOptions = { tools: { kind: 'tool', size: 'auto' } };
    const layout: DockLayout = { root: { kind: 'split', direction: 'vertical', children: [v([1, 1], stack('doc'), stack('sketch')), stack('tools')] } };
    const closed = closeDockPane(layout, 'tools', panes);
    expect(closed.closed?.[0].at).toEqual([{ kind: 'beside', pane: 'sketch', zone: 'bottom', share: 0.5 }]);
    const reopened = openDockPane(closed, 'tools', panes);
    expect(collectPaneNames(reopened.root)).toEqual(['doc', 'sketch', 'tools']);
  });

  it('anchors a pane to the neighbours it has in the flat form, with its share of the whole', () => {
    const root: DockLayoutNode = { kind: 'split', direction: 'vertical', children: [v([1, 3], stack('doc'), stack('sketch')), stack('tools')] };
    expect(dockPaneAnchors(toDockSnapshot({ root }), 'tools')).toEqual([{ kind: 'beside', pane: 'sketch', zone: 'bottom', share: 0.5 }]);
    expect(dockPaneAnchors(toDockSnapshot({ root }), 'sketch')).toEqual([
      { kind: 'beside', pane: 'tools', zone: 'top', share: 0.375 },
      { kind: 'beside', pane: 'doc', zone: 'bottom', share: 0.375 },
    ]);
  });

  it('forgets a closed entry once the pane is open again in a restored layout', () => {
    const restored = normalizeDockSnapshot({ root: stack('a'), floating: [], closed: [{ pane: 'a', at: [] }, { pane: 'z', at: [] }] });
    expect(restored.closed).toEqual([{ pane: 'z', at: [] }]);
  });
});

describe('intake of toolbars (#474 D9)', () => {
  const panes: DockPanesOptions = { bar: { kind: 'toolbar' }, doc: {} };

  it('moves a toolbar found in the tree to the first row of the top tray', () => {
    const snapshot = normalizeDockSnapshot(toDockSnapshot({ root: h([0.1, 0.9], stack('bar'), stack('doc')) }), panes);
    expect(snapshot.root).toMatchObject({ kind: 'stack', panes: ['doc'] });
    expect(snapshot.toolbars).toEqual({ top: [{ panes: ['bar'] }] });
  });

  it('keeps a floating toolbar window, and leaves the tree alone without pane options', () => {
    const floating = { bounds: { left: 0, top: 0 }, root: stack('bar') };
    expect(normalizeDockSnapshot(toDockSnapshot({ root: stack('doc'), floating: [floating] }), panes).floating).toHaveLength(1);
    expect(normalizeDockSnapshot(toDockSnapshot({ root: h([0.5, 0.5], stack('bar'), stack('doc')) })).toolbars).toBeUndefined();
  });

  it('floors a window only by what it holds: no floor and no height for a toolbar window (#474)', () => {
    const tiny = { left: 5, top: 6, width: 40, height: 10 };
    const snapshot = normalizeDockSnapshot(
      toDockSnapshot({ root: stack('doc'), floating: [{ bounds: tiny, root: stack('bar') }, { bounds: tiny, root: stack('note') }] }),
      { ...panes, note: { kind: 'tool' } },
    );
    expect(snapshot.floating.map((window) => window.bounds)).toEqual([
      { left: 5, top: 6, width: 40 },
      { left: 5, top: 6, width: 160, height: 120 },
    ]);
  });

  it('drops a legacy titles key on intake (#474 D5)', () => {
    expect(toDockSnapshot({ root: stack('doc'), titles: { doc: 'Doc' } } as DockLayout)).not.toHaveProperty('titles');
  });
});

/** #492 D4, D5: a splitter shares out the space it measures, and a window sized by its content gives it none. */
describe('intake of a floating window that holds a split (#492)', () => {
  const windowBounds = (root: DockLayoutNode, bounds: { left: number; top: number; width?: number; height?: number }, panes?: DockPanesOptions) =>
    normalizeDockSnapshot(toDockSnapshot({ root: stack('doc'), floating: [{ bounds, root }] }), panes).floating[0].bounds;

  it('gives each missing axis the floor of one window per stack along it', () => {
    expect(windowBounds(v([0.5, 0.5], stack('a'), stack('b')), { left: 5, top: 6 })).toEqual({ left: 5, top: 6, width: 160, height: 240 });
    expect(windowBounds(h([0.5, 0.5], stack('a'), stack('b')), { left: 5, top: 6 })).toEqual({ left: 5, top: 6, width: 320, height: 120 });
  });

  it('counts the stacks of nested splits along each axis', () => {
    // Two columns, the second split in three rows: 2 × 160 wide, 3 × 120 tall.
    const root = h([0.5, 0.5], stack('a'), v([1, 1, 1], stack('b'), stack('c'), stack('d')));
    expect(windowBounds(root, { left: 0, top: 0 })).toEqual({ left: 0, top: 0, width: 320, height: 360 });
  });

  it('keeps an axis the window has, and sizes only the missing one', () => {
    expect(windowBounds(v([0.5, 0.5], stack('a'), stack('b')), { left: 0, top: 0, width: 500 })).toEqual({ left: 0, top: 0, width: 500, height: 240 });
    expect(windowBounds(v([0.5, 0.5], stack('a'), stack('b')), { left: 0, top: 0, width: 500, height: 600 })).toEqual({ left: 0, top: 0, width: 500, height: 600 });
  });

  it('leaves a window whose root is one stack sized by its content (D5)', () => {
    expect(windowBounds(stack('a', 'b'), { left: 5, top: 6 })).toEqual({ left: 5, top: 6 });
  });

  it('sizes a split that is flattened to one stack by what is left (D5)', () => {
    // A split with one child is that child: one stack, sized by its content.
    expect(windowBounds(v([1], stack('a')), { left: 5, top: 6 })).toEqual({ left: 5, top: 6 });
  });

  it('leaves a toolbar window alone', () => {
    expect(windowBounds(stack('bar'), { left: 5, top: 6 }, { bar: { kind: 'toolbar' }, doc: {} })).toEqual({ left: 5, top: 6 });
  });
});

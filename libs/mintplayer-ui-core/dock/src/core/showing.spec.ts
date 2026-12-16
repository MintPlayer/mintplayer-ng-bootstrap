import { describe, expect, it } from 'vitest';
import type { DockFloatingStackLayout, DockLayout, DockLayoutNode, DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import { closeDockPane, dockOpenPanes, isDockPaneOpen, reconcileDockLayout, showDockPane } from './closing';
import { dockFitPanes } from './constraints';
import { compactFloatingZIndex, FLOATING_Z_CEILING, normalizeDockSnapshot } from './snapshot';

const stack = (...panes: string[]): DockStackNode => ({ kind: 'stack', panes, activePane: panes[0] });
const h = (sizes: number[], ...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'horizontal', sizes, children });
const win = (root: DockLayoutNode, zIndex?: number): DockFloatingStackLayout => ({
  bounds: { left: 10, top: 10, width: 200, height: 150 },
  root,
  ...(zIndex === undefined ? {} : { zIndex }),
});

/** #483 D8 (Q13). */
describe('showDockPane', () => {
  it('opens a closed pane where it last stood', () => {
    const closed = closeDockPane({ root: h([0.5, 0.5], stack('a', 'b'), stack('c')) }, 'a');
    const shown = showDockPane(closed, 'a');
    expect(shown.root).toMatchObject({ children: [{ panes: ['b', 'a'], activePane: 'a' }, { panes: ['c'] }] });
  });

  it('opens a closed pane at the anchor the caller names', () => {
    const shown = showDockPane({ root: stack('a') }, 'n', null, { kind: 'stack', with: 'a' });
    expect(shown.root).toMatchObject({ panes: ['a', 'n'], activePane: 'n' });
  });

  it('makes a docked pane the active tab of its stack', () => {
    const shown = showDockPane({ root: h([0.5, 0.5], stack('a', 'b'), stack('c')) }, 'b');
    expect(shown.root).toMatchObject({ children: [{ panes: ['a', 'b'], activePane: 'b' }, { activePane: 'c' }] });
  });

  it('makes a floating pane active in its window and raises the window above the others', () => {
    const layout: DockLayout = { root: stack('doc'), floating: [win(stack('x', 'y'), 20), win(stack('z'), 30)] };
    const shown = showDockPane(layout, 'y');
    expect(shown.floating[0]).toMatchObject({ activePane: 'y', root: { activePane: 'y' }, zIndex: 32 });
    expect(shown.floating[1].zIndex).toBe(30);
  });

  it('raises a window to at least 12 when no window had a zIndex yet', () => {
    const shown = showDockPane({ root: stack('doc'), floating: [win(stack('x'))] }, 'x');
    expect(shown.floating[0].zIndex).toBe(12);
  });

  it('leaves a toolbar in a tray as it is, and raises a floating toolbar', () => {
    const panes: DockPanesOptions = { t: { kind: 'toolbar' }, f: { kind: 'toolbar' } };
    const layout: DockLayout = { root: stack('doc'), toolbars: { top: [{ panes: ['t'] }] }, floating: [win(stack('f'), 14), win(stack('w'), 40)] };
    const shown = showDockPane(layout, 't', panes);
    expect(shown.toolbars).toEqual({ top: [{ panes: ['t'] }] });
    expect(showDockPane(layout, 'f', panes).floating[0].zIndex).toBe(42);
  });

  it('does not touch the layout it was given', () => {
    const layout: DockLayout = { root: h([0.5, 0.5], stack('a', 'b'), stack('c')) };
    const copy = JSON.parse(JSON.stringify(layout));
    showDockPane(layout, 'b');
    expect(layout).toEqual(copy);
  });

  // #498 D4: Mercator's phone layout went through here and came back weighted, so the dock never fitted it.
  it('hands back a split without weights without them, so the dock still fits it', () => {
    const panes: DockPanesOptions = { t: { kind: 'tool', size: 'auto' }, u: { kind: 'tool', size: 'auto' } };
    const layout: DockLayout = { root: { kind: 'split', direction: 'vertical', children: [stack('doc'), stack('t', 'u')] } };
    const shown = showDockPane(layout, 'u', panes);
    expect('sizes' in (shown.root as DockSplitNode)).toBe(false);
    expect(dockFitPanes(shown, panes)).toEqual(['t', 'u']);
    // Closing a pane beside them leaves the split as unweighted as it was.
    const three: DockLayout = { root: { kind: 'split', direction: 'vertical', children: [stack('doc'), stack('t', 'u'), stack('x')] } };
    expect(dockFitPanes(closeDockPane(three, 'x', panes), panes)).toEqual(['t', 'u']);
  });

  // #504: Mercator unfolds a drawing with a sketch below it into its phone layout, and brings it to the front here.
  // The nest came back merged into the tool split, weighted, and the tools took half the screen.
  it('hands back a nest under a split without weights as it was, so the dock still fits it', () => {
    const panes: DockPanesOptions = { tools: { kind: 'tool', size: 'auto' } };
    const nest: DockSplitNode = { kind: 'split', direction: 'vertical', sizes: [1, 1], children: [stack('drawing'), stack('sketch')] };
    const layout: DockLayout = { root: { kind: 'split', direction: 'vertical', children: [nest, stack('tools')] } };
    const shown = showDockPane(layout, 'sketch', panes);
    expect(shown.root).toMatchObject({ kind: 'split', children: [{ kind: 'split', sizes: [0.5, 0.5] }, { panes: ['tools'] }] });
    expect('sizes' in (shown.root as DockSplitNode)).toBe(false);
    expect(dockFitPanes(shown, panes)).toEqual(['tools']);
  });
});

/** #483 S6: a saved layout must not climb above Bootstrap's overlays. */
describe('floating zIndex compaction', () => {
  it('keeps numbers at or below the ceiling as they are', () => {
    const windows = [win(stack('a'), 30), win(stack('b'), FLOATING_Z_CEILING)];
    expect(compactFloatingZIndex(windows).map((w) => w.zIndex)).toEqual([30, FLOATING_Z_CEILING]);
  });

  it('renumbers 10 + 2 x rank in stacking order once one passes the ceiling', () => {
    const windows = [win(stack('a'), 900), win(stack('b'), 40), win(stack('c'))];
    // c has no zIndex: it stacks at 10 + its index, 12.
    expect(compactFloatingZIndex(windows).map((w) => w.zIndex)).toEqual([14, 12, 10]);
  });

  it('runs as part of normalizing a layout', () => {
    const normalized = normalizeDockSnapshot({ root: stack('doc'), floating: [win(stack('a'), 501), win(stack('b'), 499)] });
    expect(normalized.floating.map((w) => w.zIndex)).toEqual([12, 10]);
  });
});

/** #483 D9 (Q14). */
describe('reconcileDockLayout', () => {
  const saved: DockLayout = {
    root: h([0.5, 0.5], stack('a', 'gone'), stack('b')),
    floating: [win(stack('old'))],
    closed: [{ pane: 'c', at: [{ kind: 'stack', with: 'a' }] }, { pane: 'removed', at: [] }],
  };

  it('drops panes the app no longer has, with the windows they leave empty', () => {
    const { layout, dropped } = reconcileDockLayout(saved, { panes: ['a', 'b', 'c'] });
    expect(dropped.sort()).toEqual(['gone', 'old', 'removed']);
    expect(layout.root).toMatchObject({ children: [{ panes: ['a'] }, { panes: ['b'] }] });
    expect(layout.floating).toEqual([]);
    expect(layout.closed?.map((entry) => entry.pane)).toEqual(['c']);
  });

  it('records a new pane closed by default', () => {
    const { layout, added } = reconcileDockLayout(saved, { panes: ['a', 'b', 'c', 'n'] });
    expect(added).toEqual(['n']);
    expect(isDockPaneOpen(layout, 'n')).toBe(false);
    expect(layout.closed?.map((entry) => entry.pane)).toEqual(['c', 'n']);
  });

  it('places a new pane where place says, trying its anchors in order', () => {
    const { layout } = reconcileDockLayout(saved, {
      panes: ['a', 'b', 'c', 'n'],
      place: () => [{ kind: 'stack', with: 'nowhere' }, { kind: 'stack', with: 'b' }],
    });
    expect(layout.root).toMatchObject({ children: [{ panes: ['a'] }, { panes: ['b', 'n'], activePane: 'n' }] });
  });

  it('keeps the first place of a pane saved twice', () => {
    const { layout } = reconcileDockLayout({ root: h([0.5, 0.5], stack('a', 'b'), stack('b', 'c')) }, { panes: ['a', 'b', 'c'] });
    expect(layout.root).toMatchObject({ children: [{ panes: ['a', 'b'] }, { panes: ['c'], activePane: 'c' }] });
  });

  it('opens a pane that may not close, whether it was closed or new', () => {
    const paneOptions: DockPanesOptions = { c: { closable: false }, n: { closable: false } };
    const { layout } = reconcileDockLayout(saved, { panes: ['a', 'b', 'c', 'n'], paneOptions });
    expect(dockOpenPanes(layout).sort()).toEqual(['a', 'b', 'c', 'n']);
    expect(layout.root).toMatchObject({ children: [{ panes: ['a', 'c'] }, { panes: ['b'] }] });
    expect(layout.closed).toBeUndefined();
  });

  it('keeps floating windows inside the viewport when one is given, and only then', () => {
    const far: DockLayout = { root: stack('a'), floating: [{ bounds: { left: 1500, top: -40, width: 400, height: 300 }, root: stack('f') }] };
    expect(reconcileDockLayout(far, { panes: ['a', 'f'] }).layout.floating[0].bounds).toMatchObject({ left: 1500, top: -40 });
    const clamped = reconcileDockLayout(far, { panes: ['a', 'f'], viewport: { width: 1000, height: 600 } }).layout;
    expect(clamped.floating[0].bounds).toEqual({ left: 600, top: 0, width: 400, height: 300 });
  });

  it('reads anything that is not a layout as an empty one', () => {
    const { layout, dropped, added } = reconcileDockLayout('not a layout', { panes: ['a'], place: () => ({ kind: 'floating', bounds: { left: 0, top: 0 } }) });
    expect(dropped).toEqual([]);
    expect(added).toEqual(['a']);
    expect(dockOpenPanes(layout)).toEqual(['a']);
  });

  it('keeps the order in which tabs were used, without the panes that are gone (#487)', () => {
    const used: DockLayout = { root: { kind: 'stack', panes: ['a', 'b', 'c', 'd'], activePane: 'c', recent: ['c', 'a', 'd', 'b'] } };
    expect(reconcileDockLayout(used, { panes: ['a', 'b', 'd'] }).layout.root).toMatchObject({ activePane: 'a', recent: ['a', 'd', 'b'] });
    // What a saved layout holds may be anything.
    const odd = { root: { kind: 'stack', panes: ['a', 'b'], activePane: 'b', recent: 'a' } };
    expect(reconcileDockLayout(odd, { panes: ['a', 'b'] }).layout.root).toEqual({ kind: 'stack', panes: ['a', 'b'], activePane: 'b' });
  });

  it('moves a toolbar the layout holds in a stack to a tray', () => {
    const { layout } = reconcileDockLayout({ root: stack('a', 't') }, { panes: ['a', 't'], paneOptions: { t: { kind: 'toolbar' } } });
    expect(layout.toolbars).toEqual({ top: [{ panes: ['t'] }] });
  });
});

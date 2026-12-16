import { describe, expect, it } from 'vitest';
import type { DockLayout, DockLayoutNode, DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import {
  autoHideAllDockPanes,
  autoHideDockPane,
  dockAutoHideSide,
  dockStackAutoHideSide,
  isDockPaneAutoHidden,
  pinDockPane,
} from './auto-hide';
import { closeDockPane, dockOpenPanes, isDockPaneOpen, openDockPane, showDockPane } from './closing';
import { findStackContainingPane } from './layout-tree';
import { cloneDockSnapshot, normalizeDockSnapshot, toDockSnapshot } from './snapshot';

const stack = (...panes: string[]): DockStackNode => ({ kind: 'stack', panes, activePane: panes[0] });
const h = (sizes: number[], ...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'horizontal', sizes, children });
const v = (sizes: number[], ...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'vertical', sizes, children });

const PANES: DockPanesOptions = {
  drawing: { title: 'Drawing' },
  second: { title: 'Second drawing' },
  draw: { title: 'Draw', kind: 'tool' },
  modify: { title: 'Modify', kind: 'tool' },
  output: { title: 'Output', kind: 'tool' },
  props: { title: 'Properties', kind: 'tool' },
  pinned: { title: 'Pinned', kind: 'tool', canAutoHide: false },
  status: { title: 'Status', kind: 'toolbar' },
};

/** The side the stack holding `pane` hides to, in `root`. */
const sideOf = (root: DockLayoutNode, pane: string, panes: DockPanesOptions = PANES) =>
  dockAutoHideSide(root, findStackContainingPane(root, pane)!, panes);

/** S3: which stacks stand in an outer zone, and on which side (#494 D3). */
describe('dockAutoHideSide', () => {
  it('a palette left or right of the drawing hides to that side', () => {
    expect(sideOf(h([1, 4], stack('draw'), stack('drawing')), 'draw')).toBe('left');
    expect(sideOf(h([4, 1], stack('drawing'), stack('draw')), 'draw')).toBe('right');
  });

  it('a palette above or below the whole layout hides to the top or the bottom', () => {
    expect(sideOf(v([1, 4], stack('draw'), h([1, 4], stack('modify'), stack('drawing'))), 'draw')).toBe('top');
    expect(sideOf(v([4, 1], h([1, 4], stack('modify'), stack('drawing')), stack('output')), 'output')).toBe('bottom');
  });

  it('every palette of a column at the left hides to the left, the top one included', () => {
    const root = h([1, 4], v([1, 1], stack('draw'), stack('modify')), stack('drawing'));
    expect(sideOf(root, 'draw')).toBe('left');
    expect(sideOf(root, 'modify')).toBe('left');
  });

  it('Output under the drawing, in the centre column, hides to the bottom', () => {
    const root = h([1, 4], stack('draw'), v([3, 1], stack('drawing'), stack('output')));
    expect(sideOf(root, 'output')).toBe('bottom');
  });

  it('Properties right of one of two drawings side by side hides to the right', () => {
    expect(sideOf(h([2, 2, 1], stack('drawing'), stack('second'), stack('props')), 'props')).toBe('right');
    expect(sideOf(v([1, 1], stack('drawing'), h([3, 1], stack('second'), stack('props'))), 'props')).toBe('right');
  });

  it('a palette between two documents, or tabbed among them, has no side', () => {
    expect(sideOf(h([2, 1, 2], stack('drawing'), stack('props'), stack('second')), 'props')).toBeNull();
    expect(sideOf(h([1, 4], stack('draw'), stack('drawing', 'props')), 'props')).toBeNull();
  });

  it('a layout without documents decides by the root split; a lone stack has no side', () => {
    expect(sideOf(h([1, 1], v([1, 1], stack('draw'), stack('modify')), stack('props')), 'modify')).toBe('left');
    expect(sideOf(h([1, 1], v([1, 1], stack('draw'), stack('modify')), stack('props')), 'props')).toBe('right');
    expect(sideOf(stack('draw'), 'draw')).toBeNull();
  });

  it('a pane with no kind is a document', () => {
    expect(sideOf(h([1, 4], stack('draw'), stack('unknown')), 'draw')).toBe('left');
  });

  it('a stack holding a pane that may not auto-hide, or a document, offers no side', () => {
    const root = h([1, 4], stack('draw', 'pinned'), stack('drawing'));
    expect(dockStackAutoHideSide(root, findStackContainingPane(root, 'draw')!, PANES)).toBeNull();
    const plain = h([1, 4], stack('draw'), stack('drawing'));
    expect(dockStackAutoHideSide(plain, findStackContainingPane(plain, 'draw')!, PANES)).toBe('left');
  });

  // #504 D2: a split kept nested in one that runs the same way (one of them has no weights) is read as the flat split
  // it is on screen. A palette between the drawing and another palette is in the middle, nested or not.
  it('reads a nest as its flat form: a palette in the middle has no side', () => {
    const unweighted = (...children: DockLayoutNode[]): DockSplitNode => ({ kind: 'split', direction: 'vertical', children });
    const below = unweighted(v([1, 1], stack('drawing'), stack('draw')), stack('output'));
    expect(sideOf(below, 'draw')).toBeNull();
    expect(sideOf(below, 'output')).toBe('bottom');
    const column = unweighted(stack('drawing'), v([1, 1], stack('draw'), stack('output')));
    expect(sideOf(column, 'draw')).toBeNull();
    expect(sideOf(column, 'output')).toBe('bottom');
    // A nest of palettes alone at the edge still hides as one side.
    expect(sideOf(unweighted(v([1, 1], stack('draw'), stack('modify')), stack('drawing')), 'draw')).toBe('top');
  });
});

describe('autoHideDockPane and pinDockPane (#494 D1, D2, D4)', () => {
  const cad: DockLayout = { root: h([1, 4], v([1, 1], stack('draw'), stack('modify')), stack('drawing')) };

  it('hides the whole stack onto its side, with its share of the docked area and where it stood', () => {
    const hidden = autoHideDockPane({ root: h([1, 4], stack('draw', 'modify'), stack('drawing')) }, 'modify', PANES);
    expect(hidden.root).toMatchObject({ kind: 'stack', panes: ['drawing'] });
    expect(hidden.autoHidden).toEqual([
      { side: 'left', panes: ['draw', 'modify'], activePane: 'draw', at: [{ kind: 'beside', pane: 'drawing', zone: 'left', share: 0.2 }], share: 0.2 },
    ]);
    expect(isDockPaneAutoHidden(hidden, 'modify')).toBe(true);
    expect(isDockPaneOpen(hidden, 'modify')).toBe(true);
  });

  it('pins a palette back into its column', () => {
    const hidden = autoHideDockPane(cad, 'draw', PANES);
    expect(hidden.autoHidden?.[0]).toMatchObject({ side: 'left', panes: ['draw'], at: [{ kind: 'beside', pane: 'modify', zone: 'top' }] });
    const pinned = pinDockPane(hidden, 'draw', PANES);
    expect(pinned.autoHidden).toBeUndefined();
    expect(pinned.root).toMatchObject({ direction: 'horizontal', children: [{ direction: 'vertical', children: [{ panes: ['draw'] }, { panes: ['modify'] }] }, { panes: ['drawing'] }] });
  });

  it('pins along its side when nothing it stood beside is left', () => {
    const hidden = autoHideDockPane({ root: h([1, 4], stack('draw'), stack('drawing')) }, 'draw', PANES);
    const moved = { ...hidden, root: stack('second') };
    const pinned = pinDockPane(moved, 'draw', PANES);
    expect(pinned.root).toMatchObject({ direction: 'horizontal', children: [{ panes: ['draw'] }, { panes: ['second'] }] });
    expect((pinned.root as DockSplitNode).sizes?.[0]).toBeCloseTo(0.2, 5);
  });

  it('leaves a stack that may not hide where it is', () => {
    const middle = { root: h([2, 1, 2], stack('drawing'), stack('props'), stack('second')) };
    expect(autoHideDockPane(middle, 'props', PANES).autoHidden).toBeUndefined();
    expect(autoHideDockPane({ root: h([1, 4], stack('pinned'), stack('drawing')) }, 'pinned', PANES).autoHidden).toBeUndefined();
    expect(autoHideDockPane({ root: h([1, 4], stack('draw'), stack('drawing')) }, 'drawing', PANES).autoHidden).toBeUndefined();
  });

  it('auto-hides every tool stack that may hide, reading each side afresh', () => {
    const root = h([1, 4, 1], v([1, 1], stack('draw'), stack('modify')), v([3, 1], stack('drawing'), stack('output')), stack('pinned'));
    const all = autoHideAllDockPanes({ root }, PANES);
    expect(all.autoHidden?.map((group) => [group.side, group.panes.join()])).toEqual([
      ['left', 'draw'],
      ['left', 'modify'],
      ['bottom', 'output'],
    ]);
    expect(all.root).toMatchObject({ children: [{ panes: ['drawing'] }, { panes: ['pinned'] }] });
  });
});

describe('the layout carries auto-hidden groups (#494 D1)', () => {
  const layout: DockLayout = {
    root: stack('drawing'),
    autoHidden: [{ side: 'left', panes: ['draw', 'modify'], activePane: 'modify', at: [], share: 0.25 }],
  };

  it('through toDockSnapshot, cloning and normalizing', () => {
    const snapshot = normalizeDockSnapshot(cloneDockSnapshot(toDockSnapshot(layout)), PANES);
    expect(snapshot.autoHidden).toEqual(layout.autoHidden);
  });

  it('drops a pane open elsewhere, a duplicate, a bad side, a bad share and an empty group', () => {
    const messy = {
      root: stack('drawing', 'draw'),
      autoHidden: [
        { side: 'left', panes: ['draw', 'modify'], at: [], share: 4 },
        { side: 'right', panes: ['modify'], at: [] },
        { side: 'nowhere', panes: ['output'], at: [] },
        { side: 'top', panes: [], at: [] },
      ],
    } as unknown as DockLayout;
    const snapshot = normalizeDockSnapshot(cloneDockSnapshot(toDockSnapshot(messy)), PANES);
    expect(snapshot.autoHidden).toEqual([{ side: 'left', panes: ['modify'], activePane: 'modify', at: [] }]);
  });

  it('moves a toolbar out of a group into the top tray', () => {
    const snapshot = normalizeDockSnapshot(
      cloneDockSnapshot(toDockSnapshot({ root: stack('drawing'), autoHidden: [{ side: 'left', panes: ['status', 'draw'], at: [] }] })),
      PANES,
    );
    expect(snapshot.autoHidden).toEqual([{ side: 'left', panes: ['draw'], activePane: 'draw', at: [] }]);
    expect(snapshot.toolbars?.top?.[0].panes).toEqual(['status']);
  });

  it('counts auto-hidden panes as open', () => {
    expect(dockOpenPanes(layout)).toEqual(['drawing', 'draw', 'modify']);
  });
});

describe('closing and showing an auto-hidden pane (#494 D5, D14)', () => {
  const layout: DockLayout = { root: stack('drawing'), autoHidden: [{ side: 'left', panes: ['draw', 'modify'], activePane: 'draw', at: [] }] };

  it('a pane closed from its group reopens in that group', () => {
    const closed = closeDockPane(layout, 'modify', PANES);
    expect(closed.autoHidden).toEqual([{ side: 'left', panes: ['draw'], activePane: 'draw', at: [] }]);
    expect(closed.closed).toEqual([{ pane: 'modify', at: [{ kind: 'autoHidden', side: 'left', with: 'draw' }] }]);
    expect(openDockPane(closed, 'modify', PANES).autoHidden).toEqual([{ side: 'left', panes: ['draw', 'modify'], activePane: 'modify', at: [] }]);
  });

  it('the last pane of a group reopens on its strip in a group of its own', () => {
    const closed = closeDockPane({ root: stack('drawing'), autoHidden: [{ side: 'right', panes: ['props'], at: [] }] }, 'props', PANES);
    expect(closed.autoHidden).toBeUndefined();
    expect(openDockPane(closed, 'props', PANES).autoHidden).toEqual([{ side: 'right', panes: ['props'], activePane: 'props', at: [] }]);
  });

  it('showDockPane keeps the pane auto-hidden, makes it active and asks for it to slide out once', () => {
    const shown = showDockPane(layout, 'modify', PANES);
    expect(shown.autoHidden?.[0].activePane).toBe('modify');
    expect(shown.reveal).toBe('modify');
    // Normalizing (as anything that changes the layout next does) drops the request.
    expect(normalizeDockSnapshot(cloneDockSnapshot(shown), PANES).reveal).toBeUndefined();
  });
});

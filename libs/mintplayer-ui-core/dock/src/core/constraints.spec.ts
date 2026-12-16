import { describe, expect, it } from 'vitest';
import type { DockLayoutNode, DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import { dockFitPanes, dockNodeBounds, dockSplitConstraints, dockSplitPanes, dockSplitSignature, dockStackStartSize } from './constraints';
import { normalizeDockSnapshot, toDockSnapshot } from './snapshot';

const stack = (...panes: string[]): DockStackNode => ({ kind: 'stack', panes });
const split = (direction: 'horizontal' | 'vertical', children: DockLayoutNode[], sizes?: number[]): DockSplitNode => ({
  kind: 'split',
  direction,
  children,
  ...(sizes ? { sizes } : {}),
});

const panes: DockPanesOptions = {
  strip: { size: 'auto' },
  fixed: { size: 120 },
  narrow: { minWidth: 80 },
  wide: { minWidth: 200, maxWidth: 500 },
  capped: { maxWidth: 300 },
  tall: { minHeight: 150 },
  odd: { minWidth: 300, maxWidth: 100 },
};

/** #493 D2, D3: where a stack starts, when every pane agrees. */
describe('dockStackStartSize', () => {
  it('takes a size every pane agrees on', () => {
    expect(dockStackStartSize(stack('strip'), panes)).toBe('auto');
    expect(dockStackStartSize(stack('fixed'), panes)).toBe(120);
    expect(dockStackStartSize(stack('strip', 'fixed'), panes)).toBeNull();
    expect(dockStackStartSize(stack('fixed', 'a'), panes)).toBeNull();
    expect(dockStackStartSize(stack('a'), panes)).toBeNull();
  });
});

/** #493 D4, D5: bounds per axis, carried through nested splits. */
describe('dockNodeBounds', () => {
  it('gives a stack the dock minimum when no pane says otherwise', () => {
    expect(dockNodeBounds(stack('a'), 'width', panes, 48)).toEqual({ min: 48, max: null });
  });

  it('takes a stack’s largest minimum and smallest maximum on that axis, so a tab switch never resizes it', () => {
    expect(dockNodeBounds(stack('narrow', 'wide'), 'width', panes, 48)).toEqual({ min: 200, max: 500 });
    expect(dockNodeBounds(stack('wide', 'capped'), 'width', panes, 48).max).toBe(300);
    expect(dockNodeBounds(stack('narrow'), 'width', panes, 100).min).toBe(100);
  });

  it('reads only the bounds of its own axis', () => {
    expect(dockNodeBounds(stack('wide'), 'height', panes, 48)).toEqual({ min: 48, max: null });
    expect(dockNodeBounds(stack('tall'), 'height', panes, 48)).toEqual({ min: 150, max: null });
    expect(dockNodeBounds(stack('tall'), 'width', panes, 48)).toEqual({ min: 48, max: null });
  });

  it('lets a minimum win over a smaller maximum', () => {
    expect(dockNodeBounds(stack('odd'), 'width', panes, 48)).toEqual({ min: 300, max: 300 });
  });

  it('gives a column the largest of its panes’ minimums across it, wherever it stands', () => {
    // A palette alone and the same palette in a column keep one minimum width (bug 1).
    const column = split('vertical', [stack('wide'), stack('narrow')]);
    expect(dockNodeBounds(column, 'width', panes, 48)).toEqual({ min: 200, max: 500 });
    expect(dockNodeBounds(split('vertical', [stack('narrow'), stack('a')]), 'width', panes, 48)).toEqual({ min: 80, max: null });
  });

  it('sums its children along its own axis', () => {
    const row = split('horizontal', [stack('wide'), stack('narrow'), stack('a')]);
    expect(dockNodeBounds(row, 'width', panes, 48)).toEqual({ min: 328, max: null });
    expect(dockNodeBounds(split('horizontal', [stack('wide'), stack('capped')]), 'width', panes, 48)).toEqual({ min: 248, max: 800 });
  });

  it('alternates sum and maximum through three levels', () => {
    // A column holding a row of two palettes over a third.
    const tree = split('vertical', [split('horizontal', [stack('wide'), stack('narrow')]), stack('a')]);
    expect(dockNodeBounds(tree, 'width', panes, 48).min).toBe(280);
    expect(dockNodeBounds(tree, 'height', panes, 48).min).toBe(96);
  });
});

describe('dockSplitConstraints', () => {
  it('locks nothing: no stack has a size unless it is being fitted', () => {
    const row = split('horizontal', [stack('strip'), stack('fixed'), stack('a')]);
    expect(dockSplitConstraints(row, panes, 48).map((c) => c.size)).toEqual([null, null, null]);
  });

  it('gives a stack being fitted its starting size for one frame', () => {
    const row = split('horizontal', [stack('strip'), stack('fixed'), stack('a')]);
    expect(dockSplitConstraints(row, panes, 48, ['strip', 'fixed', 'a']).map((c) => c.size)).toEqual(['auto', 120, null]);
  });

  it('gives each child the bounds of the split’s own axis, a nested split its panes’ bounds', () => {
    const row = split('horizontal', [stack('wide'), split('vertical', [stack('narrow'), stack('tall')])]);
    expect(dockSplitConstraints(row, panes, 48)).toEqual([
      { size: null, minSize: 200, maxSize: 500 },
      { size: null, minSize: 80, maxSize: null },
    ]);
  });
});

/** #493 D2: a layout whose split has no weights fits its sized stacks once. */
describe('dockFitPanes', () => {
  it('lists the sized stacks of a split without sizes', () => {
    const root = split('horizontal', [stack('strip'), stack('a'), stack('fixed')]);
    expect(dockFitPanes({ root, floating: [] }, panes)).toEqual(['strip', 'fixed']);
  });

  it('leaves a split with sizes alone: those are the user’s', () => {
    const root = split('horizontal', [stack('strip'), stack('a')], [1, 3]);
    expect(dockFitPanes({ root, floating: [] }, panes)).toEqual([]);
  });

  it('treats sizes of the wrong length as missing, and looks into nested splits and floating windows', () => {
    const root = split('horizontal', [split('vertical', [stack('strip'), stack('a')]), stack('b')], [1]);
    const floating = [{ bounds: { left: 0, top: 0 }, root: split('vertical', [stack('fixed'), stack('c')]) }];
    expect(dockFitPanes({ root, floating }, panes)).toEqual(['strip', 'fixed']);
  });

  // #504: every layout the dock is given is normalized first, and so is every helper's result. A same-direction child
  // merged into a split without weights gave that split weights, and its sized stacks were never fitted.
  describe('after normalization (#504 D1)', () => {
    const fitted = (root: DockLayoutNode) => dockFitPanes(normalizeDockSnapshot(toDockSnapshot({ root, floating: [] })), panes);
    const nest = (parent?: number[], child?: number[]) =>
      split('vertical', [split('vertical', [stack('doc'), stack('strip')], child), stack('fixed')], parent);

    it('fits the tools below two documents that share the rest 1:1 (the issue’s layout)', () => {
      const root = split('vertical', [split('vertical', [stack('drawing'), stack('sketch')], [1, 1]), stack('strip')]);
      expect(fitted(root)).toEqual(['strip']);
    });

    it('fits the sized stacks of both splits when neither has weights', () => {
      expect(fitted(nest())).toEqual(['fixed', 'strip']);
    });

    it('fits the child’s sized stacks under a weighted parent', () => {
      expect(fitted(nest([0.7, 0.3]))).toEqual(['strip']);
    });

    it('fits nothing when both splits carry weights: those are the app’s', () => {
      expect(fitted(nest([0.7, 0.3], [1, 1]))).toEqual([]);
    });
  });
});

/** #498 D1: whether a pane being fitted still has a split to be fitted in is read from the layout, never the DOM. */
describe('dockSplitPanes', () => {
  it('lists the panes of every stack that stands in a split, docked or floating', () => {
    const root = split('horizontal', [split('vertical', [stack('a', 'b'), stack('c')]), stack('d')]);
    const floating = [
      { bounds: { left: 0, top: 0 }, root: split('vertical', [stack('e'), stack('f')]) },
      { bounds: { left: 0, top: 0 }, root: stack('g') },
    ];
    // A set: the order is the walk's, a split before its children.
    expect(dockSplitPanes({ root, floating }).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('leaves out a stack that is the whole dock or a whole window', () => {
    expect(dockSplitPanes({ root: stack('a'), floating: [{ bounds: { left: 0, top: 0 }, root: stack('b') }] })).toEqual([]);
    expect(dockSplitPanes({ root: null, floating: [] })).toEqual([]);
  });
});

/** #498 D2: what a split renders, so the DOM at a path is known to show the split the layout has there. */
describe('dockSplitSignature', () => {
  const at = (direction: 'horizontal' | 'vertical', ...children: DockLayoutNode[]) => dockSplitSignature(split(direction, children));

  it('is the same for the same direction, the same stacks and the same front tabs', () => {
    expect(at('vertical', stack('a', 'b'), stack('c'))).toBe(at('vertical', stack('a', 'b'), stack('c')));
  });

  it('differs for another direction, another stack, another order or another front tab', () => {
    const base = at('vertical', stack('a', 'b'), stack('c'));
    expect(at('horizontal', stack('a', 'b'), stack('c'))).not.toBe(base);
    expect(at('vertical', stack('a', 'd'), stack('c'))).not.toBe(base);
    expect(at('vertical', stack('c'), stack('a', 'b'))).not.toBe(base);
    expect(at('vertical', { kind: 'stack', panes: ['a', 'b'], activePane: 'b' }, stack('c'))).not.toBe(base);
  });

  it('ignores the weights, and a nested split’s inside (it has its own)', () => {
    const nested = (...panes: string[]) => split('horizontal', [stack(...panes), stack('z')]);
    expect(dockSplitSignature(split('vertical', [nested('a'), stack('c')], [1, 3]))).toBe(at('vertical', nested('b'), stack('c')));
    expect(at('vertical', nested('a'), stack('c'))).not.toBe(at('vertical', split('vertical', [stack('a'), stack('z')]), stack('c')));
  });

  it('cannot be faked by pane names that hold its separators', () => {
    expect(at('vertical', stack('a,b'), stack('c'))).not.toBe(at('vertical', stack('a', 'b'), stack('c')));
    expect(at('vertical', stack('a"]', 'x'))).not.toBe(at('vertical', stack('a'), stack('x')));
  });
});

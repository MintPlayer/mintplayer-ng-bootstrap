import { describe, expect, it } from 'vitest';
import type { DockPanesOptions, DockSplitNode, DockStackNode } from '../dock-layout';
import { dockSplitConstraints, dockStackConstraint } from './constraints';

const stack = (...panes: string[]): DockStackNode => ({ kind: 'stack', panes });

/** #474 D14 and S2: a stack's constraint along its parent split's axis, from its panes. */
describe('dockStackConstraint', () => {
  const panes: DockPanesOptions = {
    strip: { size: 'auto' },
    fixed: { size: 120 },
    narrow: { minSize: 80 },
    wide: { minSize: 200, maxSize: 500 },
    capped: { maxSize: 300 },
  };

  it('is flexible with the dock minimum when no pane says otherwise', () => {
    expect(dockStackConstraint(stack('a'), panes, 48)).toEqual({ size: null, minSize: 48, maxSize: null });
  });

  it('takes a size every pane agrees on', () => {
    expect(dockStackConstraint(stack('strip'), panes, 48).size).toBe('auto');
    expect(dockStackConstraint(stack('fixed'), panes, 48).size).toBe(120);
    expect(dockStackConstraint(stack('strip', 'fixed'), panes, 48).size).toBeNull();
    expect(dockStackConstraint(stack('fixed', 'a'), panes, 48).size).toBeNull();
  });

  it('takes the largest minimum and the smallest maximum, so a tab switch never resizes it', () => {
    expect(dockStackConstraint(stack('narrow', 'wide'), panes, 48)).toEqual({ size: null, minSize: 200, maxSize: 500 });
    expect(dockStackConstraint(stack('wide', 'capped'), panes, 48).maxSize).toBe(300);
    expect(dockStackConstraint(stack('narrow'), panes, 100).minSize).toBe(100);
  });
});

describe('dockSplitConstraints', () => {
  it('gives a nested split only the dock minimum along its parent axis', () => {
    const split: DockSplitNode = {
      kind: 'split',
      direction: 'horizontal',
      children: [stack('fixed'), { kind: 'split', direction: 'vertical', children: [stack('wide'), stack('a')] }],
    };
    expect(dockSplitConstraints(split, { fixed: { size: 120 }, wide: { minSize: 400 } }, 48)).toEqual([
      { size: 120, minSize: 48, maxSize: null },
      { size: null, minSize: 48, maxSize: null },
    ]);
  });
});

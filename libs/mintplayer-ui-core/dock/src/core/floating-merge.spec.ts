import { describe, expect, it } from 'vitest';
import { growFloatingForMerge } from './geometry';

/**
 * #474 gap 4: a window docked onto the edge of another floating window grows
 * that window by its own size, instead of halving what the target showed.
 */
describe('growFloatingForMerge', () => {
  const host = { width: 1200, height: 800 };
  const target = { left: 300, top: 100, width: 216, height: 258 };
  const incoming = { width: 200, height: 150 };

  it('grows to the right by the incoming width', () => {
    const { bounds, share } = growFloatingForMerge(target, incoming, 216, 'right', host);
    expect(bounds).toEqual({ left: 300, top: 100, width: 416, height: 258 });
    expect(share).toBeCloseTo(200 / 416);
  });

  it('grows to the left and moves its left edge', () => {
    const { bounds } = growFloatingForMerge(target, incoming, 216, 'left', host);
    expect(bounds).toEqual({ left: 100, top: 100, width: 416, height: 258 });
  });

  it('grows downwards by the incoming height, and upwards moving its top edge', () => {
    expect(growFloatingForMerge(target, incoming, 258, 'bottom', host).bounds).toEqual({ left: 300, top: 100, width: 216, height: 408 });
    expect(growFloatingForMerge(target, incoming, 258, 'top', host).bounds).toEqual({ left: 300, top: 0, width: 216, height: 408 });
  });

  it('takes the share against the node it splits, not the whole window', () => {
    // The target window holds two stacks side by side; the incoming one docks below the right one (120px tall).
    const { share } = growFloatingForMerge(target, incoming, 120, 'bottom', host);
    expect(share).toBeCloseTo(150 / 270);
  });

  it('stays inside the host', () => {
    const { bounds } = growFloatingForMerge({ left: 1000, top: 700, width: 200, height: 100 }, incoming, 200, 'right', host);
    expect(bounds).toEqual({ left: 800, top: 700, width: 400, height: 100 });
    const wide = growFloatingForMerge({ left: 0, top: 0, width: 1100, height: 100 }, incoming, 1100, 'right', host);
    expect(wide.bounds.width).toBe(1200);
  });

  it('grows the top edge no higher than the host', () => {
    const { bounds } = growFloatingForMerge({ left: 0, top: 50, width: 200, height: 100 }, incoming, 100, 'top', host);
    expect(bounds).toEqual({ left: 0, top: 0, width: 200, height: 250 });
  });
});

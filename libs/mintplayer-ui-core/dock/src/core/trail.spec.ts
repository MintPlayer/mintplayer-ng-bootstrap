import { describe, expect, it } from 'vitest';
import { DOCK_TRAIL_LIMIT, EMPTY_DOCK_TRAIL, addTrailStep, replaceTrailStep, trailTarget, type DockTrail } from './trail';

const all = () => true;
const walk = (...panes: string[]) => panes.reduce<DockTrail>((trail, pane) => addTrailStep(trail, pane), EMPTY_DOCK_TRAIL);
const back = (trail: DockTrail, isOpen: (pane: string) => boolean = all): DockTrail => ({ ...trail, at: trailTarget(trail, -1, isOpen) ?? trail.at });

describe('the trail behind Back and Forward (#487)', () => {
  it('starts at the pane that was in front before the first step', () => {
    expect(addTrailStep(EMPTY_DOCK_TRAIL, 'b', 'a')).toEqual({ steps: ['a', 'b'], at: 1 });
    expect(addTrailStep(EMPTY_DOCK_TRAIL, 'a', 'a')).toEqual({ steps: ['a'], at: 0 });
    expect(addTrailStep(EMPTY_DOCK_TRAIL, 'a')).toEqual({ steps: ['a'], at: 0 });
  });

  it('keeps every step in order, also the same pane twice, but not twice in a row', () => {
    expect(walk('a', 'b', 'b', 'a')).toEqual({ steps: ['a', 'b', 'a'], at: 2 });
  });

  it('drops the way forward on a new step, and keeps it when the user stays', () => {
    const at = back(walk('a', 'b', 'c'));
    expect(addTrailStep(at, 'b')).toEqual({ steps: ['a', 'b', 'c'], at: 1 });
    expect(addTrailStep(at, 'd')).toEqual({ steps: ['a', 'b', 'd'], at: 2 });
  });

  it('counts a walk as the tab where it stops, and as nothing when it ends where it began', () => {
    const first = addTrailStep(walk('a'), 'b');
    expect(replaceTrailStep(first, 'c')).toEqual({ steps: ['a', 'c'], at: 1 });
    expect(replaceTrailStep(first, 'a')).toEqual({ steps: ['a'], at: 0 });
  });

  it('keeps the last 50 steps', () => {
    const trail = walk(...Array.from({ length: DOCK_TRAIL_LIMIT + 5 }, (_, i) => `p${i}`));
    expect(trail.steps).toHaveLength(DOCK_TRAIL_LIMIT);
    expect(trail.steps[0]).toBe('p5');
    expect(trail.at).toBe(DOCK_TRAIL_LIMIT - 1);
  });

  it('passes over a pane that is not open, and over the one the user is in', () => {
    const trail = walk('a', 'b', 'a');
    expect(trailTarget(trail, -1, all)).toBe(1);
    // Without "b" the step before it is "a" again, where the user already is.
    expect(trailTarget(trail, -1, (pane) => pane !== 'b')).toBeNull();
  });

  it('leads nowhere past either end', () => {
    expect(trailTarget(EMPTY_DOCK_TRAIL, -1, all)).toBeNull();
    expect(trailTarget(EMPTY_DOCK_TRAIL, 1, all)).toBeNull();
    expect(trailTarget(walk('a', 'b'), 1, all)).toBeNull();
  });
});

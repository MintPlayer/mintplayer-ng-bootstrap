/**
 * Back and Forward (#487 D10): the panes the user was in, in order, over every
 * stack, and the place in that row. Not a stack's `recent`: that holds each
 * pane once, per stack, and is part of the layout. This is the session's, as a
 * browser tab's history is.
 */
export interface DockTrail {
  readonly steps: readonly string[];
  /** The current step; -1 before the first. */
  readonly at: number;
}

export const EMPTY_DOCK_TRAIL: DockTrail = { steps: [], at: -1 };

/** How many steps are kept; the oldest go first. */
export const DOCK_TRAIL_LIMIT = 50;

/** The steps up to `count`, and `pane` after them unless it is the last one already. The way forward goes. */
function stepAfter(trail: DockTrail, count: number, pane: string): DockTrail {
  const kept = trail.steps.slice(0, count);
  const steps = (kept[kept.length - 1] === pane ? kept : [...kept, pane]).slice(-DOCK_TRAIL_LIMIT);
  return { steps, at: steps.length - 1 };
}

/**
 * The user went to `pane`. Where they are already adds nothing, and keeps the
 * way forward. `from` starts the row: the pane to come back to from the first
 * step, which was in front before anything was recorded.
 */
export function addTrailStep(trail: DockTrail, pane: string, from: string | null = null): DockTrail {
  if (trail.at < 0) {
    const steps = from !== null && from !== pane ? [from, pane] : [pane];
    return { steps, at: steps.length - 1 };
  }
  return trail.steps[trail.at] === pane ? trail : stepAfter(trail, trail.at + 1, pane);
}

/** The current step was on the way to `pane`: a walk along the tabs counts where it stops. */
export function replaceTrailStep(trail: DockTrail, pane: string): DockTrail {
  return trail.at < 0 ? addTrailStep(trail, pane) : stepAfter(trail, trail.at, pane);
}

/**
 * Where Back (`-1`) or Forward (`1`) leads, or null at the end of the row. A
 * pane that is not open is passed over, and so is the one the user is in.
 */
export function trailTarget(trail: DockTrail, delta: -1 | 1, isOpen: (pane: string) => boolean): number | null {
  const here = trail.steps[trail.at];
  let at = trail.at + delta;
  while (at >= 0 && at < trail.steps.length && (trail.steps[at] === here || !isOpen(trail.steps[at]))) at += delta;
  return at >= 0 && at < trail.steps.length ? at : null;
}

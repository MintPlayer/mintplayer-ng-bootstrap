export interface PinchStep {
  /** The fingers' distance against the step before. */
  readonly scale: number;
  /** The middle between the fingers, and how far it moved. Client px. */
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

/**
 * Two fingers as steps of zoom and pan. Pure: the caller passes the pointers. Shared by every surface that zooms, so there is
 * one pinch in this workspace (the flowchart and the hierarchy chart).
 */
export class PinchGesture {
  readonly #fingers = new Map<number, { x: number; y: number }>();

  /** How many fingers are down. */
  get count(): number {
    return this.#fingers.size;
  }
  get pinching(): boolean {
    return this.#fingers.size === 2;
  }
  has(id: number): boolean {
    return this.#fingers.has(id);
  }
  down(id: number, x: number, y: number): void {
    this.#fingers.set(id, { x, y });
  }
  /** Null unless two fingers are down and this is one of them. */
  move(id: number, x: number, y: number): PinchStep | null {
    if (!this.#fingers.has(id)) return null;
    const before = this.#measure();
    this.#fingers.set(id, { x, y });
    const after = this.#measure();
    if (!before || !after || before.distance === 0) return null;
    return { scale: after.distance / before.distance, x: after.x, y: after.y, dx: after.x - before.x, dy: after.y - before.y };
  }
  /** A finger is lifted, or the browser took it. */
  up(id: number): void {
    this.#fingers.delete(id);
  }
  clear(): void {
    this.#fingers.clear();
  }

  #measure() {
    if (!this.pinching) return null;
    const [a, b] = [...this.#fingers.values()];
    return { distance: Math.hypot(b.x - a.x, b.y - a.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
}

/** Wheel movement in px, whatever unit the engine reports it in. `page`: the height of the surface. */
export function wheelPixels(event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode'>, page: number): { x: number; y: number } {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? page || 400 : 1;
  return { x: event.deltaX * unit, y: event.deltaY * unit };
}

/** The zoom factor of one Ctrl+wheel event. A trackpad's pinch arrives as one too. Clamped: engines report 1 to 100 px a notch. */
export function wheelFactor(event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode'>, page: number): number {
  return Math.exp(-Math.max(-100, Math.min(100, wheelPixels(event, page).y)) * 0.005);
}

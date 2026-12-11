/**
 * The sortable engine's public shapes (#483 D2). A move names the consumer's own objects: the item
 * that moved and the lists it left and joined, by the value each list was given (an array, a group
 * object), never by an element or a generated id (Q11).
 */

/** How a list lays out its items: a column, a row, or rows that wrap (a toolbar, a tag cloud). */
export type SortableOrientation = 'vertical' | 'horizontal' | 'wrap';

export interface SortablePosition<L = unknown> {
  /** The list, as the consumer gave it. */
  readonly list: L;
  /** The index in that list: in `to`, the final index, after the item left its old place. */
  readonly index: number;
}

export interface SortableMove<T = unknown, L = unknown> {
  readonly item: T;
  readonly from: SortablePosition<L>;
  readonly to: SortablePosition<L>;
}

/** What an announcement is about; positions are 1-based, as a person counts them. */
export interface SortableAnnouncement {
  /** The item's name (`itemLabel`, else its text). */
  readonly item: string;
  readonly position: number;
  readonly count: number;
  /** The list's name (its `label`), or '' when it has none. */
  readonly list: string;
  /** Whether the item is in another list than the one it started in. */
  readonly otherList: boolean;
}

/**
 * Every string the engine speaks or writes (F10). Pass a partial set: what is missing falls back to
 * the English defaults (`DEFAULT_SORTABLE_MESSAGES`).
 */
export interface SortableMessages {
  /** The help every item's handle (or the item) is described by. */
  readonly instructions: string;
  /** The handle's accessible name. */
  readonly handle: (item: string) => string;
  /** Space on a handle picked the item up. */
  readonly pickedUp: (a: SortableAnnouncement) => string;
  /** The arrows moved a picked-up item (nothing changed yet). */
  readonly moving: (a: SortableAnnouncement) => string;
  /** The move was made: a drop, an Alt chord, Enter after a pick-up. */
  readonly moved: (a: SortableAnnouncement) => string;
  /** Escape put it back. */
  readonly cancelled: (a: SortableAnnouncement) => string;
  /** `canDrop` or `confirmDrop` refused the place. */
  readonly refused: (a: SortableAnnouncement) => string;
}

/** A point in viewport coordinates. */
export interface SortablePoint {
  readonly x: number;
  readonly y: number;
}

/** The part of a DOMRect the hit test reads. */
export interface SortableRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

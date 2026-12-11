import type { SortableOrientation, SortablePoint, SortableRect } from './types';

/**
 * Where a dragged item would land among `rects`, the other items of the list in order (the dragged
 * one left out, so the result is the final index, #483 D2). Spike S3: a midpoint rule, by rows in a
 * wrapping list. Pure, so it is tested without layout.
 */
export function insertionIndex(rects: readonly SortableRect[], point: SortablePoint, orientation: SortableOrientation, rtl = false): number {
  if (rects.length === 0) return 0;
  const midX = (r: SortableRect) => (r.left + r.right) / 2;
  const midY = (r: SortableRect) => (r.top + r.bottom) / 2;
  const beforeInline = (r: SortableRect) => (rtl ? midX(r) > point.x : midX(r) < point.x);
  if (orientation === 'vertical') return rects.filter((r) => midY(r) < point.y).length;
  if (orientation === 'horizontal') return rects.filter(beforeInline).length;

  const rows = sortableRows(rects);
  // The row under the point, else the nearest one by its vertical centre.
  const row =
    rows.find((r) => point.y >= r.top && point.y <= r.bottom) ??
    rows.reduce((best, r) => (Math.abs((r.top + r.bottom) / 2 - point.y) < Math.abs((best.top + best.bottom) / 2 - point.y) ? r : best));
  return row.start + rects.slice(row.start, row.end).filter(beforeInline).length;
}

export interface SortableRow {
  /** Index of the row's first item. */
  readonly start: number;
  /** One past its last item. */
  readonly end: number;
  readonly top: number;
  readonly bottom: number;
}

/** Consecutive items whose vertical extents overlap form a row; a new row starts below the last. */
export function sortableRows(rects: readonly SortableRect[]): SortableRow[] {
  return rects.reduce<SortableRow[]>((rows, rect, index) => {
    const last = rows[rows.length - 1];
    const middle = (rect.top + rect.bottom) / 2;
    if (last && middle >= last.top && middle <= last.bottom) {
      rows[rows.length - 1] = { ...last, end: index + 1, top: Math.min(last.top, rect.top), bottom: Math.max(last.bottom, rect.bottom) };
      return rows;
    }
    return [...rows, { start: index, end: index + 1, top: rect.top, bottom: rect.bottom }];
  }, []);
}

export interface SortableIndicator {
  /** A line along the inline axis (between rows of a column) or along the block axis (between items of a row). */
  readonly axis: 'inline' | 'block';
  readonly x: number;
  readonly y: number;
  /** The line's length. */
  readonly length: number;
}

/**
 * Where to draw the insertion line for `index` among `rects` (the dragged item left out), in viewport
 * coordinates. `list` is the list's own box, for an empty list and for a column's line length.
 */
export function indicatorAt(
  rects: readonly SortableRect[],
  index: number,
  orientation: SortableOrientation,
  list: SortableRect,
  rtl = false,
): SortableIndicator {
  if (orientation === 'vertical') {
    const y = rects.length === 0 ? list.top : index < rects.length ? rects[index].top : rects[rects.length - 1].bottom;
    return { axis: 'inline', x: list.left, y, length: list.right - list.left };
  }
  if (rects.length === 0) {
    return { axis: 'block', x: rtl ? list.right : list.left, y: list.top, length: Math.max(0, list.bottom - list.top) };
  }
  const before = index < rects.length ? rects[index] : null;
  const after = before ? null : rects[rects.length - 1];
  const rect = (before ?? after) as SortableRect;
  // Before an item: its leading edge; after the last: its trailing edge.
  const leading = rtl ? rect.right : rect.left;
  const trailing = rtl ? rect.left : rect.right;
  return { axis: 'block', x: before ? leading : trailing, y: rect.top, length: rect.bottom - rect.top };
}

import { describe, expect, it } from 'vitest';
import { indicatorAt, insertionIndex, sortableRows } from './hit-test';

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });

/** #483 S3: midpoints, by rows in a wrapping list. */
describe('insertionIndex', () => {
  const column = [box(0, 0, 100, 20), box(0, 20, 100, 20), box(0, 40, 100, 20)];
  const row = [box(0, 0, 50, 30), box(50, 0, 50, 30), box(100, 0, 50, 30)];

  it('counts the items whose middle is above the point in a column', () => {
    expect(insertionIndex(column, { x: 50, y: 5 }, 'vertical')).toBe(0);
    expect(insertionIndex(column, { x: 50, y: 15 }, 'vertical')).toBe(1);
    expect(insertionIndex(column, { x: 50, y: 45 }, 'vertical')).toBe(2);
    expect(insertionIndex(column, { x: 50, y: 99 }, 'vertical')).toBe(3);
  });

  it('counts the items whose middle is before the point in a row, mirrored right to left', () => {
    expect(insertionIndex(row, { x: 10, y: 10 }, 'horizontal')).toBe(0);
    expect(insertionIndex(row, { x: 80, y: 10 }, 'horizontal')).toBe(2);
    // Right to left the first item is on the right: the point at x=80 is after items at 125 and 75.
    const rtl = [box(100, 0, 50, 30), box(50, 0, 50, 30), box(0, 0, 50, 30)];
    expect(insertionIndex(rtl, { x: 80, y: 10 }, 'horizontal', true)).toBe(1);
    expect(insertionIndex(rtl, { x: 140, y: 10 }, 'horizontal', true)).toBe(0);
  });

  it('finds the row first in a wrapping list, then the place in it', () => {
    const wrapped = [box(0, 0, 50, 30), box(50, 0, 50, 30), box(0, 30, 50, 30), box(50, 30, 50, 30)];
    expect(sortableRows(wrapped).map((r) => [r.start, r.end])).toEqual([[0, 2], [2, 4]]);
    expect(insertionIndex(wrapped, { x: 80, y: 10 }, 'wrap')).toBe(2);
    expect(insertionIndex(wrapped, { x: 10, y: 45 }, 'wrap')).toBe(2);
    expect(insertionIndex(wrapped, { x: 90, y: 45 }, 'wrap')).toBe(4);
    // Below every row: the nearest row.
    expect(insertionIndex(wrapped, { x: 10, y: 200 }, 'wrap')).toBe(2);
  });

  it('puts the item first in an empty list', () => {
    expect(insertionIndex([], { x: 10, y: 10 }, 'vertical')).toBe(0);
  });
});

describe('indicatorAt', () => {
  const list = box(0, 0, 100, 60);
  const column = [box(0, 0, 100, 20), box(0, 20, 100, 20)];

  it('draws a line across the column above the item, or below the last', () => {
    expect(indicatorAt(column, 1, 'vertical', list)).toEqual({ axis: 'inline', x: 0, y: 20, length: 100 });
    expect(indicatorAt(column, 2, 'vertical', list)).toEqual({ axis: 'inline', x: 0, y: 40, length: 100 });
    expect(indicatorAt([], 0, 'vertical', list)).toEqual({ axis: 'inline', x: 0, y: 0, length: 100 });
  });

  it('draws a line along the row at the leading edge, mirrored right to left', () => {
    const row = [box(0, 0, 50, 30), box(50, 0, 50, 30)];
    expect(indicatorAt(row, 1, 'horizontal', list)).toEqual({ axis: 'block', x: 50, y: 0, length: 30 });
    expect(indicatorAt(row, 2, 'horizontal', list)).toEqual({ axis: 'block', x: 100, y: 0, length: 30 });
    expect(indicatorAt(row, 0, 'horizontal', list, true)).toEqual({ axis: 'block', x: 50, y: 0, length: 30 });
  });
});

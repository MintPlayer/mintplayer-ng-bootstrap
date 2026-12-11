import { describe, expect, it } from 'vitest';
import { applySortableMove } from './apply';

describe('applySortableMove (#483)', () => {
  it('reorders within one list, to the final index', () => {
    const list = ['a', 'b', 'c'];
    expect(applySortableMove(list, { item: 'a', from: { list, index: 0 }, to: { list, index: 2 } })).toEqual(['b', 'c', 'a']);
    expect(applySortableMove(list, { item: 'c', from: { list, index: 2 }, to: { list, index: 0 } })).toEqual(['c', 'a', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('takes each list its half of a move between two', () => {
    const todo = ['a', 'b'];
    const done = ['c'];
    const move = { item: 'b', from: { list: todo, index: 1 }, to: { list: done, index: 0 } };
    expect(applySortableMove(todo, move)).toEqual(['a']);
    expect(applySortableMove(done, move)).toEqual(['b', 'c']);
  });

  it('returns a list the move does not name unchanged, and ignores a stale origin', () => {
    const other = ['x'];
    const list = ['a', 'b'];
    expect(applySortableMove(other, { item: 'a', from: { list, index: 0 }, to: { list, index: 1 } })).toBe(other);
    expect(applySortableMove(list, { item: 'z', from: { list, index: 0 }, to: { list: other, index: 0 } })).toBe(list);
  });
});

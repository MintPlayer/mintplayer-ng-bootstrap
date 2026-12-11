import type { SortableMove } from './types';

/**
 * `list` after `move` (#483): the item leaves `from` when `list` is the list it left, and joins at
 * `to.index` when `list` is the list it joined. A move within one list does both. Call it on every
 * list a move may touch; a list the move does not name comes back as the same array, so a framework
 * sees nothing changed there.
 *
 * Lists are compared by identity, as the engine reports them: pass the array each list was given.
 */
export function applySortableMove<T>(list: readonly T[], move: SortableMove<unknown, unknown>): readonly T[] {
  const left = move.from.list === list && list[move.from.index] === move.item ? list.filter((_, i) => i !== move.from.index) : list;
  if (move.to.list !== list) return left;
  const index = Math.max(0, Math.min(move.to.index, left.length));
  return [...left.slice(0, index), move.item as T, ...left.slice(index)];
}

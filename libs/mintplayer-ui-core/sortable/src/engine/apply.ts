import type { SortableMove } from './types';

/**
 * `list` after `move` (#483): the item leaves `from` when `list` is the list it left, and joins at
 * `to.index` when `list` is the list it joined. A move within one list does both. Call it on every
 * list a move may touch; a list the move does not name comes back as the same array, so a framework
 * sees nothing changed there.
 *
 * Lists are compared by identity, as the engine reports them: pass the array each list was given.
 * `same` is for a framework that hands out stand-ins for one object (Vue's proxies; its front passes it).
 */
export function applySortableMove<T>(
  list: readonly T[],
  move: SortableMove<unknown, unknown>,
  same: (a: unknown, b: unknown) => boolean = Object.is,
): readonly T[] {
  const left = same(move.from.list, list) && same(list[move.from.index], move.item) ? list.filter((_, i) => i !== move.from.index) : list;
  if (!same(move.to.list, list)) return left;
  const index = Math.max(0, Math.min(move.to.index, left.length));
  return [...left.slice(0, index), move.item as T, ...left.slice(index)];
}

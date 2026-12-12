import { applySortableMove as apply, type SortableMove } from '@mintplayer/ui-core/sortable';
import { toRaw } from 'vue';

/**
 * `list` after `move`: without the item if it left this list, with it if it joined, and `list` itself when the
 * move does not concern it. Give every connected list the same move.
 *
 * A list kept in a `ref` is a reactive proxy, while a move names the array behind it (the component works with
 * raw values), so this compares what the proxies stand for.
 */
export function applySortableMove<T>(list: readonly T[], move: SortableMove<unknown, unknown>): readonly T[] {
  const raw = toRaw(list);
  const next = apply(raw, move, (a, b) => toRaw(a) === toRaw(b));
  return next === raw ? list : next;
}

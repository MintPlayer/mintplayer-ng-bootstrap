/**
 * The overflow math of a strip that moves what does not fit into a "More" menu (the priority nav,
 * the button bar), as pure functions over numbers so it can be tested without layout. The
 * component feeds them the measured widths.
 */

/**
 * Orders items in overflow order: the first item returned is the first to overflow.
 *
 * A LOWER priority number means MORE important (priority 1 stays visible longest). Items
 * without a priority are least important and overflow before any prioritized item. Ties are
 * broken by declaration order: the last-declared overflows first when overflowing from the
 * end, the first-declared when overflowing from the start.
 */
export function computeOverflowOrder<T extends { priority: number | null }>(items: readonly T[], fromEnd: boolean): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const pa = a.item.priority;
      const pb = b.item.priority;
      if (pa === null && pb !== null) return -1;
      if (pa !== null && pb === null) return 1;
      if (pa !== null && pb !== null && pa !== pb) return pb - pa;
      return fromEnd ? b.index - a.index : a.index - b.index;
    })
    .map(({ item }) => item);
}

/**
 * How far a width may exceed the strip and still count as fitting. The item widths come from a
 * separate measure strip and the strip width from the live one, and each is rounded on its own
 * (float32 layout values, Firefox's 1/60px app units), so a row of items laid out at exactly its
 * own width can measure a hair wider than itself. Half a pixel is above every such rounding error
 * and below one device pixel at a DPR of 2. Issue #428.
 */
export const SUBPIXEL_TOLERANCE: number = 0.5;

/**
 * A strip whose items sit in groups (#483, the button bar's joined button groups). Within a group
 * consecutive items are `gap` apart (−1px for Bootstrap's joined borders); between two groups the
 * distance is the group gap, separator included. A group with no visible item takes no room at
 * all. Spike S5 measured this to the pixel in three engines, provided the overflowed items are not
 * rendered in the strip (a hidden one still shifts its neighbour's joined border).
 */
export interface OverflowGroups<K> {
  /** Each item's group; items of one group must be contiguous in `sequence`. */
  of: ReadonlyMap<K, unknown>;
  /** Every item key in the strip's own (document) order. */
  sequence: readonly K[];
  /** The distance between the last item of one group and the first of the next. */
  gap: number;
}

export interface OverflowLayout<K = string> {
  /** Width of the visible strip. 0 means not measured yet. */
  stripWidth: number;
  /** Width of the More toggle. */
  moreWidth: number;
  /** The strip's column gap: between two items (of one group, when there are groups). */
  gap: number;
  /** Measured width per item key. */
  widths: ReadonlyMap<K, number>;
  /** Item keys in overflow order (see computeOverflowOrder). */
  order: readonly K[];
  /** The distance between the last visible item and the More toggle. Default `gap`. */
  moreGap?: number;
  /** Groups of items (#483). Without them every two items are `gap` apart. */
  groups?: OverflowGroups<K>;
}

/** The width the items not in `hidden` take, gaps included (no More toggle). */
export function visibleStripWidth<K>(layout: OverflowLayout<K>, hidden: ReadonlySet<K>): number {
  const sequence = layout.groups?.sequence ?? [...layout.widths.keys()];
  const visible = sequence.filter((key) => !hidden.has(key));
  const between = (a: K, b: K) =>
    layout.groups && layout.groups.of.get(a) !== layout.groups.of.get(b) ? layout.groups.gap : layout.gap;
  return visible.reduce((sum, key, i) => sum + (layout.widths.get(key) ?? 0) + (i === 0 ? 0 : between(visible[i - 1], key)), 0);
}

/**
 * The ids of the items that do not fit. When every item fits there is no More toggle. Once one
 * overflows the toggle appears after the last visible item (`moreGap` before it, unless nothing is
 * left). Items are kicked in overflow order until the rest and the toggle fit.
 */
export function computeOverflowIds<K>(layout: OverflowLayout<K>): Set<K> {
  const { stripWidth, moreWidth, widths, order } = layout;
  if (stripWidth === 0 || widths.size === 0) return new Set();
  const fits = (width: number) => width <= stripWidth + SUBPIXEL_TOLERANCE;
  if (fits(visibleStripWidth(layout, new Set()))) return new Set();

  const moreGap = layout.moreGap ?? layout.gap;
  const result = order.reduce(
    (acc, id) => {
      if (acc.done) return acc;
      const items = visibleStripWidth(layout, acc.hidden);
      const left = widths.size - acc.hidden.size;
      if (fits(items + (left > 0 ? moreGap : 0) + moreWidth)) return { ...acc, done: true };
      return { hidden: new Set([...acc.hidden, id]), done: false };
    },
    { hidden: new Set<K>(), done: false },
  );
  return result.hidden;
}

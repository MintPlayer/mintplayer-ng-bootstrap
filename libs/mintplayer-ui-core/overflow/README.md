# `@mintplayer/ui-core/overflow`

The math of a strip that moves what does not fit into a "More" menu: the priority nav's and the button
bar's (#483 D5, moved here from `priority-nav`, which still re-exports it). Pure functions over numbers,
so they are tested without layout; the component measures and feeds them.

## Order

```ts
computeOverflowOrder(items: { priority: number | null }[], fromEnd: boolean): typeof items
```

The first item returned is the first to overflow. A **lower** priority number is **more** important
(priority 1 stays visible longest); an item without one overflows before any prioritized item. Ties go by
declaration order: the last-declared first when overflowing from the end.

## Which items overflow

```ts
computeOverflowIds<K>(layout: OverflowLayout<K>): Set<K>

interface OverflowLayout<K> {
  stripWidth: number;               // the room the strip has
  moreWidth: number;                // the More toggle's width
  gap: number;                      // between two items
  widths: ReadonlyMap<K, number>;   // each item's own width, measured on a copy where nothing is hidden
  order: readonly K[];              // overflow order, from computeOverflowOrder
  moreGap?: number;                 // before the toggle; default gap
  groups?: OverflowGroups<K>;       // items that sit in joined groups (the button bar)
}
```

When everything fits there is no toggle. Once one item overflows, the toggle takes its place after the
last visible item, and items are kicked in `order` until the rest and the toggle fit. Widths may exceed
the strip by `SUBPIXEL_TOLERANCE` (half a pixel) and still fit (#428: the measure copy and the live strip
round apart).

**Groups.** With `groups: { of, sequence, gap }` (each item's group, the items in strip order, the gap
between two groups), consecutive items of one group are `gap` apart, two groups the group gap apart, and
a group with no visible item takes no room. Spike S5 measured this to the pixel in Chromium, Firefox and
WebKit, as long as an overflowed item is **not rendered** in the strip (a hidden one still shifts its
neighbour's joined border). `visibleStripWidth(layout, hidden)` is the width the visible rest takes.

## Measuring

```ts
observeOverflow(host, { targets: () => [host, strip, more, measureCopy], measure }): () => void
```

Calls `measure` whenever the fit can change: a resize of any target (re-observed after every DOM change
under the host, since the measured items come and go with the data), a window resize, and one first
animation frame. `measure` must write state only when its result changed, or a resize it causes would loop.
Returns the disposer.

# `@mintplayer/ui-core/priority-nav`

The priority navigation's core: a strip of links that moves what does not fit into a "More" menu,
least important first (#428, #429).

The overflow math (`computeOverflowOrder`, `computeOverflowIds`, `SUBPIXEL_TOLERANCE`, `OverflowLayout`)
moved to `@mintplayer/ui-core/overflow` in #483, so the button bar shares it; this entry still re-exports
it. The overflow entry's README documents it, together with the grouped layout and `observeOverflow`.

## Where the More panel opens

In the browser's top layer, as a native popover (#512). No ancestor cuts it off: not an `overflow: hidden` box, not a
dock's toolbar, not a transformed parent. In the DOM it stays inside the nav, so your own component styles still reach it,
and <kbd>Tab</kbd> goes from More into its items.

- It stands under the nav's end edge, or above the nav when there is more room there. When every item has moved into it,
  it stands under the start edge, where More is then.
- It is never higher than the room on its side, less a small margin, and scrolls from there. A `max-height` of your own
  makes it lower.
- What opens from inside it (a dropdown, a tooltip, a modal) opens over it, and More stays open behind it.
- It closes on <kbd>Escape</kbd>, on a press outside it, after an action, when its last item fits in the strip again, and
  when the nav itself is moved in the page, as the dock does with a toolbar. The focus goes back to More if it was in the
  panel. If the window grows and the focused item moves into the strip, the focus goes with it.

**Styling it.** `.priority-nav-overflow` is the panel: its colours, padding, `min-width` and `max-height` are yours to
set. Don't set `position`, `inset`, `top` or `left`: unlayered CSS beats the component's, so the panel would no longer
follow the nav.

**Without JavaScript** More is a button with `popovertarget`, and the browser opens the same panel. CSS anchor positioning
puts it at the nav. A browser without anchor positioning shows it in the middle of the screen, and one without popovers
shows the items under the strip. Which items stand in the strip is then up to `hideBelow` and `collapseAt`, since nothing
measures.

**Without popover support, but with JavaScript,** the panel is positioned in the nav, and a container can cut it off.

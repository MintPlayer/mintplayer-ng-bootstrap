# `@mintplayer/ui-core/priority-nav`

The priority navigation's core: a strip of links that moves what does not fit into a "More" menu,
least important first (#428, #429).

The overflow math (`computeOverflowOrder`, `computeOverflowIds`, `SUBPIXEL_TOLERANCE`, `OverflowLayout`)
moved to `@mintplayer/ui-core/overflow` in #483, so the button bar shares it; this entry still re-exports
it. The overflow entry's README documents it, together with the grouped layout and `observeOverflow`.

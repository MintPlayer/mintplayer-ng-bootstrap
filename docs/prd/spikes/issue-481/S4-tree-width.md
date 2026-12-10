# S4: an initial tree width that locks nothing (#481)

Run 2026-12-10, headless, in Chromium, Firefox and WebKit, against the dev servers of the three demos (Drawing
library section, 1280 × 900). Script: [`s4-tree-width.mjs`](./s4-tree-width.mjs).

The emulation of PRD D7's `initialSize`, with no code change: a stylesheet added at `DOMContentLoaded`, before
any front hydrates, gives the tree's splitter pane `flex: 0 0 <basis>`, as the server HTML would carry it.
Three cases: no basis (today), `240px` and `25%`.

## Measured (27 of 27 runs alike; the numbers are Chromium's, the other engines match to the pixel)

| | today | `240px` | `25%` |
|---|---|---|---|
| Tree at `DOMContentLoaded`, before hydration (ng / React, Vue) | 555 / 499 | 240 / 240 | 280 / 252 |
| Tree after hydration | 555 / 499 | 240 / 240 | 280 / 252 |
| Divider focusable, ArrowRight moves it | yes | yes | yes |
| After ArrowRight | 667 / 600 | 352 / 341 | 391 / 352 |
| Window 1280 → 1000 (split 1118 → 838, 1006 → 726) | 499 / 431 | 263 / 245 | 293 / 253 |
| 390 px wide: tree in the split / drawer open, width | 0 / yes, 320 | 0 / yes, 320 | 0 / yes, 320 |

- **No jump.** The width is there at first paint, and the splitter's first measurement (`sync()`) adopts it:
  the same width after hydration in all three fronts. Today the tree takes half the split (555 of 1118 px).
- **Nothing locks.** No `data-size` is written, so the divider stays in the tab order and its keys move it
  (10 % of the split per ArrowRight).
- **The narrow layout still wins**: below 36 rem the tree leaves the split and the Folders drawer opens at
  320 px, with or without a basis.
- **A window resize rescales proportionally, px or %.** 352 × 838 / 1118 = 264 (measured 263). Without
  `data-min-size`/`data-max-size` the splitter's `rescale()` calls `rescaleSizes()`, which keeps each pane's
  share. So "a px width survives a window resize" is not true: the unit only matters for the restored value
  at load.

## Reading the code (the write-back)

- `resizeEnd` emits each pane's px once, at the end of a drag or a key move. `setPanelSizes()` emits nothing.
  A consumer that writes the emitted width back into `initialSize` therefore cannot loop: the initial size is
  read only before the first measurement, and re-setting it later changes nothing on screen.
- A ResizeObserver rescale (window resize) does not emit `resizeEnd`. The model then holds the last width the
  user chose, not the rescaled one. For restoring a layout after a reload, that is the right value.
- `initialSize` must not be read as a limit: `rescale()` switches to `fitSizes()` as soon as any pane has
  `data-size`, `data-min-size` or `data-max-size`. Give it its own attribute (`data-initial-size`) or only the
  custom property.

## Decides

- D7 holds: `initialSize` on the splitter panel, a CSS length used as the flex basis until the first
  measurement, after which the splitter adopts it; the file manager's `treeSize` model passes it through and
  writes back the px of `resizeEnd`.
- Q5: **px**. The splitter rescales proportionally while the window changes, whatever the unit. px restores
  exactly what the user left on the same screen, and `%` is still accepted for an initial value written by
  hand.

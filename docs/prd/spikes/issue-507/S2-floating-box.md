# S2: the box of a maximised floating window (#507 D7, Q4, Q9)

**Question.** Can a maximised window take the root grid's `docked` area (inside the toolbar trays, over the strips)
in CSS alone, so the server renders it right, or must the dock measure the area and write it as a box?

**Today.** `.dock-floating-layer` is `position: absolute; inset: 0; z-index: 5` over the whole `.dock` grid
(`'top top top' / 'left docked right' / 'bottom bottom bottom'`, `auto minmax(0, 1fr) auto` both ways), and a window
is absolute in it at `--dock-left/top/width/height`. An absolutely positioned box cannot be a subgrid, and a window is
not a child of the root grid, so `grid-area: docked` on it means nothing.

**Probe** (2026-12-17, `/enterprise/dock`, the CAD dock: a 44px top tray, a 31px bottom tray, one auto-sized window;
Chromium and Firefox, style injected):

```css
.dock[data-s2] > .dock-floating-layer {
  position: relative; inset: auto; grid-area: 1 / 1 / -1 / -1;
  display: grid; grid-template-rows: subgrid; grid-template-columns: subgrid;
}
.dock[data-s2] .dock-floating[data-s2-max] {
  position: absolute; grid-area: docked; inset: 0; width: auto; height: auto; max-width: none; max-height: none;
}
```

| | Chromium | Firefox |
|---|---|---|
| layer (in flow, spanning the grid) | 81,1 823×446: the dock's box | 81,3564 1118×446: the dock's box |
| `.dock-docked` | 81,45 823×371 | 81,3608 1118×371 |
| maximised window | 81,45 823×371 | 81,3608 1118×371 |
| trays, docked area, other layers | unchanged | unchanged |
| a control in an `inert` `.dock-docked` takes focus | no | no |

The layer has no in-flow content, so spanning every track adds nothing to the `auto` tracks (and `.dock` has
`contain: size`). It is the same box as `inset: 0`, so a window that is not maximised is placed exactly as before;
`z-index: 5` on a positioned grid item still makes the stacking context the windows share.

**Answer: CSS.** The layer becomes that in-flow subgrid for good (no state switches it), and a maximised window is
placed by `grid-area: docked`, which the subgrid inherits from the root's named areas. The server renders the
maximised window where the client will, with no measuring and nothing to redo on a resize.

**Consequences for the build.**
- `--dock-left/top/width/height` stay on the window (they are its restore box); the maximised rule overrides them.
- No resize handles while maximised (D7), and the size observer skips a maximised window, so `visual.floatingSizes`
  keeps its restored size: `floatingBox()` then still answers "the window as it will be restored", which the drag
  that restores it (S3) needs.
- `inert` works as needed in both engines: the dock writes it on `.dock-docked` while a maximised window covers it,
  and on each window below the highest maximised one. It is an attribute in the bags, so the server writes it too.

# S1: a docked stack covers the tree without moving it (#507 D6)

**Question.** Can the maximised stack fill the tree cell where it stands, or does it need a layer of its own (or a
re-rooted tree)?

**Probe** (2026-12-17, `/enterprise/dock`, dock #0, panel-3 in a vertical split inside a horizontal one; Chromium
and Firefox, style injected):

```css
.dock-docked[data-s1] > .dock-split { visibility: hidden; }
.dock-docked[data-s1] [data-s1-path] { position: static !important; }   /* the .splitter-pane / .dock-split between */
.dock-docked[data-s1] .dock-stack[data-s1-max] { visibility: visible; position: absolute; inset: 0; z-index: 1; }
```

The chain from the stack up is `.dock-stack` → `.splitter-pane` (relative, `overflow: hidden`) → `bs-splitter-panel`
(`display: contents`) → `.splitter` (static) → `.dock-split` (relative) → … → the root `.dock-split` (relative, grid
area `tree`). Made static, the positioned ancestors in between stop being the containing block, and a non-positioned
`overflow: hidden` box does not clip an absolutely positioned descendant whose containing block lies outside it.

| | Chromium | Firefox |
|---|---|---|
| tree cell | 81,476 1103×382 | 81,478 1118×382 |
| lifted stack | 81,476 1103×382 | 81,478 1118×382 |
| a hidden stack's tab takes focus | no | no |

- The splitters' panels keep their pixels (365/730/730/730 wide before and during).
- A viewport resize while lifted rescales the hidden splitters by their weights (272/543, the same 1:2), and after
  the lift is taken away the panels are exactly where the resize left them: nothing to push on restore.
- The floating windows stay above (a press in the middle hit a window's title); the rest of the stack takes presses.

**Answer: lift in place.** No second rendering, no re-rooting: the pane host never moves, so an iframe, a canvas or
a WebGL context in the maximised pane keeps its state. `visibility: hidden` on the tree takes the rest out of the tab
order and the accessibility tree together, and it inherits, so only the stack sets `visible` again.

**Consequences for the build.**
- The view marks the path: `data-maximized-path` on every nested `.dock-split` between the root and the stack, and
  `data-maximized` on the stack. The splitter renders its own `.splitter-pane`s, so the sheet reaches the ones on the
  path with an anchored `/*! @mps-global */` rule, `.splitter-pane:has(> [data-maximized-path], > [data-maximized])`
  under `.dock-docked[data-maximized]`: never a pane of a consumer's splitter inside the maximised pane, which would
  lose its own containing block.
- A stack in `visual.fitting` (#493's one-frame content size) would collapse once lifted out of flow. The fit of a
  pane in the maximised stack waits until restore, and the docked splitters push nothing new while it is lifted (they
  keep their weights; S1 shows the hidden splitters rescale on their own).

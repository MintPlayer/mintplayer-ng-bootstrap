# S2 — A split in a window sized by its content (#492)

**Question.** The investigation found that `.dock-split` has the same `height: 100%` as the stack. Does a window
sized by its content whose root is a split have the same bug, and can the user get one?

**How.** The harness scenes `tall-split` and `two-tabs`; `probe-split.mjs` prints every box from the window down,
`probe-move.mjs` presses M then B on a tab of an auto-sized window with two tabs and reads the layout the dock
keeps. Chromium.

## Measured

- **It is worse than the stack: the whole window collapses.** A split of two tool stacks in an auto-sized window
  is 164×**51**: its chrome, and 16px for the split. Each splitter panel gets 4px, and the panes 0px. With the S1
  root rule it is exactly the same.
- **Why no CSS rule helps.** The splitter writes each panel's size in pixels, as its share of the space it
  measures. A window sized by its content offers it no space, and the panels' content is what would size the window:
  a loop that settles at nothing.
- **The user can get there by keyboard.** An auto-sized window with two tabs (182×199): focus the second tab, M,
  then B. The window becomes 164×51 with two 4px stacks, and the layout keeps `bounds: { left: 40, top: 20 }` with no
  size, so it stays like that and is saved like that.

## Every way a split gets into a window

Read in `dock.core.ts` at `4dc29bd9a`:

| Route | What happens to the window's size |
|---|---|
| A pane from elsewhere docks beside a stack in the window (pointer or keyboard) | `growForMerge` grows the window by the pane's size and writes **both axes in pixels** (`:2446`): fine |
| The same, when the incoming pane was not measured (`incoming` null) | `growForMerge` returns before writing anything: **stays auto** |
| A pane moves beside another **inside the same window** (`within`, `:2423`) | "keeps its size": nothing is written, an auto window **stays auto**. The keyboard move targets the pane's own stack by default (`targetPath ?? move.sourcePath`), so M then an edge key on a tab does this |
| A whole window dropped onto a stack in another window (`:2477`) | `growForMerge` with the source window's box: pixels, unless it is null |
| The app's own layout, or a stored one, with a split root and no `width` / `height` | taken as it is: **auto** |

## What it settles

- **A window whose root is a split always has a size.** The core gives it one where it makes the split: the size the
  window has on screen, as the "keeps its size" comment already promises. For a layout that arrives without one,
  `normalizeDockSnapshot` gives the missing axis a size from the tree: `FLOATING_INTAKE_MINIMUM` (160 × 120, the
  smallest window whose chrome works) for each stack along that axis, so a split of two stacks one above the other
  is 160 × 240. It is a floor that works, not a guess at what the content wants; the user resizes it.
- **A window that measured nothing keeps the axis auto** rather than write 0, so the normalization above gives it
  the floor instead of the 160 × 120 floor of one stack.

## After the fix (`probe-move.mjs none`)

- **First attempt: 160 × 240, not 182 × 199.** The size was kept in the `within` branch of `handleDrop`, after
  `removePaneFromLocation` had taken the pane out of its stack. The dock keys a window's measurement by the panes it
  holds (`measuredFloatingSize`: `size.panes === measuredPanes(window)`), so the measurement no longer matched, the
  box came back 0 × 0, nothing was written, and only the D4 floor sized the window. Not wrong, but not "keeps its
  size".
- **Kept before the pane leaves its stack: 182 × 199**, `bounds: { left: 40, top: 20, width: 182, height: 199 }`,
  two stacks of 78px.
- **Then grown by the split stack instead** (the PRD's revised D2, after the demo's e2e showed two palettes with 8px
  of content each): **182 × 363**, two stacks of 160px, the 164px stack less the divider.

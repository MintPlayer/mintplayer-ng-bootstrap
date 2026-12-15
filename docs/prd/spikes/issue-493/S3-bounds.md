# S3 — per-axis bounds that nested splits carry (#493 D4, D5)

**Question.** Today a nested split gets no constraint at all (`{ size: null, minSize: minPaneSize }`), so a column
holding a palette with a minimum width can be dragged narrower than that palette. How should bounds combine?

## Decision (`dockNodeBounds`, `core/constraints.ts`)

Bounds are per axis (`minWidth`, `maxWidth`, `minHeight`, `maxHeight` on the pane), because a pane's size along
"its split" changes meaning when it is moved from a column to a row.

- **A stack:** its panes' largest minimum (at least `minPaneSize`) and smallest maximum on that axis. A tab
  switch therefore never resizes a stack (#474 D14 kept).
- **A split along the axis:** the sum of its children's minimums; the sum of their maximums, or none if any child
  is unbounded.
- **A split across the axis:** the largest of their minimums, the smallest of their maximums.
- **Where a minimum exceeds a maximum** (a pane `{ minWidth: 300, maxWidth: 100 }`, or a column that holds a wide
  palette and a capped one), the minimum wins: the panel is never made smaller than the content's floor.

`dockSplitConstraints` gives each child of a split its bounds along the split's axis, which the splitter
already enforces (`minSize` / `maxSize` per panel, `fitSizes` sharing a change in proportion and dropping
minimums in proportion when the host is too small for them all).

## Notes

- Dividers are not added to a split's sum. The splitter measures its panels without them, and a divider is a few
  pixels against minimums of 48 px and up; counting them would make the root's minimum depend on the theme.
- The spec table (`constraints.spec.ts`) covers a stack, a column, a row, a nested row inside a column, and the
  minimum-wins case.

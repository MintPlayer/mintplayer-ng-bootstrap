# S2 — From pane options to split constraints (#474)

Settled by working through the cases against the tree code (`core/layout-tree.ts`, `core/sizes.ts`).
Nothing needed a browser. The table below becomes the spec of `dockChildConstraints` (M4).

## The rule

A pane's `size`, `minSize` and `maxSize` apply **along the axis of the split that directly holds its
stack**. That has one consequence that simplifies everything: a child that is itself a split carries
**no** pane constraint along its parent's axis.
- Normalize flattens same-direction splits, so a nested split always runs across its parent.
- The panes inside that nested split constrain the other axis.
- So a nested split gets only the dock's `minPaneSize`.

For a stack child:
- **min** = the largest of `minPaneSize` and every pane's `minSize`;
- **max** = the smallest pane `maxSize`, or none;
- **size** = the panes' common `size` when every pane has the same one, otherwise weighted.

## Cases

| Case | Result |
|---|---|
| A stack of one pane with `size: 'auto'` | auto |
| `size: 'auto'` and `size: 120` in one stack | weighted (they disagree) |
| `minSize` 80 and 200 in one stack | min 200, so switching tabs never resizes it |
| `maxSize` 300 and no max | max 300 |
| `[A, V-split[B (minSize 400), C]]` in a horizontal split | the V-split's width min is `minPaneSize`; B's 400 constrains its height |
| The host is smaller than the sum of the minimums | the engine drops the minimums in proportion (S1) |
| A fixed child beside an intersection handle | `planIntersectionResize` and `equalizeAtDivider` skip the inert divider; the handle's pairs omit it |
| Normalize flattens two horizontal splits, one holding a fixed child | the weight is carried as is; the fixed child stays fixed, because its constraint comes from its panes, not from its weight |
| A pane's options change | only the view changes; the layout and its weights stay as they are |
| A floating window's root stack | no parent split, so no constraint: the window's bounds size it |

## What it settles

- D14 holds as proposed. The one addition is that constraints are per axis, and nested splits carry
  only the dock minimum.
- The stored weights of fixed and auto children are kept as they are and never rewritten:
  `splitResizeEnd` maps pixels back onto the flexible children only. So the layout and the screen
  cannot drift apart.

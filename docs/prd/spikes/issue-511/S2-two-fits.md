# S2 — Two fits in one layout, and weights that never reach the screen (#511)

**Question.** Mercator's right column is a vertical split without weights in a horizontal one. Its palettes wrap, so their
height depends on the column's width. If the outer split is fitted in the same layout, is the inner one measured at the
right width, with S1's `release` in place?

A second question came up on the way: do the weights the dock stores match what it shows?

## Harness

Two more scenes in the S1 harness. Both end in this layout, without weights at either level, with `tools` and `wrap`
`size: 'auto'`:

```
horizontal(tools, sheet, vertical(wrap, drawing))
```

`wrap` holds four boxes that wrap: one row in a column of 400px (the stack is 75px high), two in a column of 100px.

- `nested`: before it stood `horizontal[0.1, 0.8, 0.1](explorer, sheet, vertical(props, drawing))`, so the column was
  100px wide.
- `nested-control`: before it stood one stack.

Two more candidates, both on top of `release`:

| `FIX` | What it adds |
|---|---|
| `order` | `fitPending` skips a split while a split around it still holds a stack being fitted, read from the dock's state |
| `push` | `fitPending` skips a split until every split around it has been given its weights; and `pushSplitSizes` waits while the split still shows a locked panel |

Each row also compares the weights the dock stored with the ones the panes show (`SHOWN` when they differ).

## Results (2026-12-18)

**1. The nested fit.** The height of `wrap`, whose content asks for 75px in the end (Lit and Vue, in every engine run):

| | `none` | `retry` | `strip` | `release` | `order` | `push` |
|---|---|---|---|---|---|---|
| `nested` | 296* > **299** | 296* > 123* > **124** | 296* > **124** | 123* > **124** | 123* > 75* > **75** | 123* > 75* > **75** |

`retry` and `strip` ran in Chromium and Firefox, the others in WebKit too. `nested-control` is 75px everywhere.

**2. React, when it renders the end of a fit late.** It does so most often in WebKit:

```
release  nested   123* > 75* > 75 > 75{74.5}     stored [0.209, 0.791], which is 124px
order    count    72* > 58 > 73{73}
order    nested   123* > 75* > 68 > 75{75}
push     nested   123* > 75* > 75{76} > 75{75}
```

- The first row ends at 75px on screen while the layout says 124px. A check of the screen alone calls it right.
- `58` and `68` are frames in which the pane is neither locked nor sized.

**3. One half of `push` without the other.** Waiting with the push, but with `order`'s check on the state, fails `nested` in
React: 0 of 4 runs, 124px. The state says the outer fit is done before its weights are on screen.

**4. `push` in full:** every scene of S1 and both of these, in three fronts and three engines, twice each: 180 of 180 end
right. No row has a frame like `58` or `68`, and in none do the stored and the shown weights differ. `order`, run beside it
on the same machine, still had one of each.

## What it means

- **No fix for the fitted pane alone is enough for this shape.** The palette loses the old panel's height, but it is
  measured in a column that still has the old width. The dock pushes no weights into a split that is being fitted (#504
  S3), so the column gets its width only from the outer fit.
- **"Outer first" has to mean "on screen"**, not "done in the state": D2 reads what the dock pushed, and D3 makes sure that a
  push has landed. They belong together.
- **One frame shows the palette at 123px** (two rows, as the old width asks for). Clearing the other panels' inline sizes
  as well would avoid it here, but a split with weights would then jump to even shares for a frame.
- **Mercator is exposed to this if it drops its `sizes`.** With them, the dock pushes the column's width in the render, so
  only S1's defect is left, in the column's height. This is from reading the code; S5 in the plan checks it in Mercator.

# S4 — Does the dock hand out weights it invented? (#498, PRD Q1)

**Question (Q1).** Until a split is fitted, the dock's state holds even weights for it, which normalization
wrote. Does an app ever get them back, and give them to the dock again, so the fit is lost?

## Answer: yes, through three doors, so D4 is in

1. **The dock's own helpers** (S1). `showDockPane`, `openDockPane`, `closeDockPane`, `reconcileDockLayout` and
   the auto-hide helpers end in `normalizeDockSnapshot`, which wrote `sizes` into every split. Mercator's
   `unfoldDrawing` calls `showDockPane` on the phone layout and gets `[0.5, 0.5]`: the dock never fits it.
2. **`captureLayout()` and the Lit `layout` property** before the fit has run: the state's even weights. A layout
   saved then is weighted for good.
3. **A model write before the fit** (any `commit()`, such as a slide-out the layout asks for): it reports the whole
   layout, with the even weights of a split still waiting.

Fixing one door leaves the others. The rule that closes all three is in the data:

## D4: normalization never invents weights

`normalizeLayoutNode` keeps a split without valid `sizes` without them (it drops an array of the wrong length,
which was never the app's choice). It writes weights only where they carry information: the split had valid
ones (they are renormalized), or a same-direction child was flattened into it (the product keeps every panel
where it was). Readers already go through `normalizeSizesArray`, which gives even weights for a missing array;
`pushSplitSizes`, the one that required `sizes`, now pushes the normalized weights.

So the state, every report and every helper keep "the app gave no weights" until the fit writes real ones, and
the fit reports them once (#493 D2). Proven red, then green:

- `layout-tree.spec.ts`: a split without weights keeps none, also when a child goes; wrong-length weights are
  dropped; flattening still writes them.
- `showing.spec.ts`: `showDockPane` and `closeDockPane` hand back a split the dock still fits.
- `mp-dock-manager.spec.ts`: `captureLayout()` before the fit has no weights, and the helper's layout is fitted.

## What it does not cover

Weights the app writes itself (Mercator's `splitOf` writes `[1, 1]`, S1) are the app's choice: the dock keeps them,
as #493 decided. That half is MintPlayer.Spark's to fix, reported on #498.

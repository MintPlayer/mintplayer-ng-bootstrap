# S1 — Mercator's trigger (#498)

**Question.** Why does Mercator's phone layout get even weights, when the dock fits a split the app gives without
`sizes`? Which of the candidates fires: a frame on the old DOM, a fit never asked for, or a fit lost to a second
layout?

## Answer

**A fit never asked for.** The split reaches the dock with `sizes`, and a split with `sizes` is the app's choice,
never fitted (#493). They come from two places:

1. **Mercator's own code.** The editor's `unfoldDrawing` (`editor.component.ts:369`, MintPlayer.Spark) runs
   `foldSketches`, which rebuilds every split through `splitOf` (`sketch-panes.ts:50-53`). `splitOf` always writes
   `sizes`, and `weightsOf` (`:47`) gives a split without them a weight of 1 per child. So the phone's split
   leaves `foldSketches` as `sizes: [1, 1]`.
2. **The dock's own helper.** `unfoldDrawing` then calls `showDockPane` (`:372`), which normalizes the layout
   (`closing.ts:224` → `normalizeDockSnapshot` → `normalizeLayoutNode`, `layout-tree.ts:368`), and normalization
   writes even weights into every split: `sizes: [0.5, 0.5]`. Even if Mercator's `splitOf` kept "no sizes", the
   dock's helper would add them.

Both run in the same Angular tick as `arrange` (the editor's effects at `editor.component.ts:265-293`), so the
dock never sees the split without `sizes`, never puts the tool stack in `fitting`, and never renders
`data-size`: exactly what the issue measured.

## Evidence

`mercator-fold.mjs` bundles Mercator's real `sketch-panes.ts` (its three constants from `tool-windows.ts`
stubbed: that file pulls in the whole command catalogue) with this repo's `showDockPane` and `dockFitPanes`, and
runs them on the layout `defaultToolLayout` builds for a narrow dock (`tool-windows.ts:217-227`):

```
node docs/prd/spikes/issue-498/mercator-fold.mjs C:/Repos/MintPlayer.Spark

defaultToolLayout (narrow)                   sizes "none"     fitted: true
foldSketches(layout)                         sizes [1,1]      fitted: false
unfoldSketches(foldSketches(layout))         sizes [1,1]      fitted: false
showDockPane(layout) (ui-core)               sizes [0.5,0.5]  fitted: false
showDockPane(unfoldSketches(...)) (ui-core)  sizes [0.5,0.5]  fitted: false
```

The harness (`harness.ts`, S2) reproduces both in every front and every engine: the `helper` scene (the split
through `showDockPane`) and the `weights` scene (the split with `[1, 1]`) are never fitted, 296/296px, while the
same split without `sizes` is fitted to its content (487/105px).

## What it means for the decisions

- **D4 is in** (PRD Q1, by S4's rule): an app loses a fit through a layout the dock itself handed out. The dock
  must not invent weights, in normalization nor in its helpers.
- **Mercator has its own share:** `splitOf` should write `sizes` only when the split it rebuilds had them. That
  is a change in MintPlayer.Spark, reported on #498 for the Mercator session; this repository cannot make it.
- The DOM-based drop (PRD §2, D1) is real but is not what Mercator hit: S2 measures where it bites.

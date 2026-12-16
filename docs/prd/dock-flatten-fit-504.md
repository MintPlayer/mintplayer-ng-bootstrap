# PRD — Dock: flattening a split never costs a sized stack its fit (#504); the #498 spike builds again (#505)

Issues: [#504](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/504),
[#505](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/505) · Plan:
[dock-flatten-fit-504-plan.md](./dock-flatten-fit-504-plan.md) · Spikes: `docs/prd/spikes/issue-504/` ·
Status: **Implemented, 2026-12-16** (branch `fix/504-505-dock-flatten-fit`). Three read-only investigators looked
into it: one at what relies on flattening, one at every reader and writer of `sizes`, and one at the earlier
decisions and Mercator's code. Spikes S1–S3 answered the questions in §9. S3 also found a frame the fit itself
painted wrong since #493, in every front and engine, which D5 fixes.

## 1. The problem

**#504.** A sized tool stack (`size: 'auto'`) in a split without weights is fitted to its content (#493, #498).
Normalization flattens a child split that runs the same way as its parent, and it writes weights for the merged
split whenever it does. From then on the split has weights, so the dock no longer fits it, and the tool stack gets
a weighted share instead of its content's size. The issue's probe (master `f4bc62a20`):

```
vertical(vertical[1,1](drawing, sketch), tools)       fitted as given: [ 'tools' ]
after normalization: vertical[0.25,0.25,0.5](drawing, sketch, tools)   fitted: []
```

The flat form `vertical[0.5,0.5,1](drawing, sketch, tools)` is weighted, so it is not fitted either. An app
therefore can't say "these two documents share the room 1:1, and the tools below them are fitted". In Mercator
(MintPlayer.Spark), on a phone, opening a second sketch *below* the drawing gives the tools half the screen.
Opening it *beside* the drawing nests a horizontal split, which is never flattened, so there the tools stay
fitted. Mercator's library-update PRD (D23) leaves this to the dock.

**#505.** `docs/prd/spikes/issue-498/mercator-fold.mjs` stubs Mercator's `./tool-windows` with three constants.
Since MintPlayer.Spark#862, Mercator's `sketch-panes.ts` imports `isRecord` from it too (defined at
`tool-windows.ts:378`), and the bundle fails: `No matching export in "stub:tool-windows" for import "isRecord"`.

## 2. What the code does today (master `f4bc62a20`)

Paths are under `libs/mintplayer-ui-core/dock/src/` unless they say otherwise.

- **Flattening writes weights.** `normalizeLayoutNode` (`core/layout-tree.ts:335-386`) merges every same-direction
  child into its parent (:356-368). It writes the product of the two splits' weights whenever it flattens (:377,
  `weighted || flattens`), and `normalizeSizesArray` (`core/sizes.ts:21`) gives even weights to a split that has
  none. #498 D4 made flattening the one exception to "normalization never invents weights", because the product
  keeps every panel where it was.
- **Every layout goes through it:**
  - `adopt` (`dock.core.ts:3244`);
  - the first state (:3307);
  - `normalize()` after every dock operation (:376);
  - every helper (`core/closing.ts`, `core/auto-hide.ts`), through `normalizeDockSnapshot` (`core/snapshot.ts:225`,
    :238).
- **Only an unweighted split is fitted.** A layout from outside fits only the sized stacks of a split without weights
  (`dockFitPanes`, `core/constraints.ts:102-114`, #493 §9). The fit commit (`fitPending`, `dock.core.ts:1119-1161`)
  writes the measured weights of the split that holds the fitted stack (:1152). It then calls `commit()` (:394),
  which does not normalize.
- **So flattening costs a fit whenever one of the two splits has no weights.** Before the fit, every row keeps its
  pixels. Only the fit is lost:

  | parent | child | today |
  |---|---|---|
  | weights | weights | flattened by the product: exact, and neither split is fitted anyway |
  | none | weights | flattened with weights: the parent's sized stacks lose their fit (#504) |
  | none | none | flattened with even weights: the sized stacks of both lose their fit |
  | weights | none | flattened with the child's even shares: the child's sized stacks lose their fit |

- **The dock's own intake still fits a nest it is handed directly** (found by the red run, M1). `adopt` (:3216) and
  the first state (:3309) take the fit from the layout *as given*. `fitPending` fits a pane it is fitting in any
  split, weighted or not. So the fit is lost through the other doors that #498 S4 listed:
  - **the helpers.** `showDockPane`, `openDockPane`, `closeDockPane`, `reconcileDockLayout` and the auto-hide
    functions hand the nest back flattened, with weights. Mercator's unfold route goes through `showDockPane`
    (S1).
  - **what the dock hands out before the fit.** `captureLayout()`, the model write in `replaceLayout` and
    `layoutChange` all carry the flattened weights, so a layout kept from them is not fitted again.

  A nest that is handed in directly is fitted inside the *flattened* split. A child without weights under a weighted
  parent then takes its fitted stack's room from all of its new siblings, not just from within its own share:
  `h[0.75,0.25](h(draw, editor), explorer)` came out as `[0.133, 0.52, 0.347]`, where nested it is
  `[0.1, 0.65, 0.25]`.

- **Nothing else enforces "no split has a same-direction child"** (investigator 1). Only normalization does. These
  all accept a nested split:
  - docking: `dockNodeBeside` (`core/layout-tree.ts:132`), `dockNodeAtEdge` (:173) and `dockNodeBesideAncestor`
    (:206);
  - the auto-hide side and share (`core/auto-hide.ts:53-87`);
  - closing's anchors (`core/closing.ts:69-85`);
  - the resize gestures (`dock.core.ts:1255`, :1287-1330, `core/resize.ts`);
  - `dockSplitSignature` (`core/constraints.ts:140`) and paths.

  Pane content is keyed by name (`paneHosts`, `dock.core.ts:379-388`), so it survives a change of shape. But some
  of these give a different answer for a nest than for its flat form:
  - **`dockAutoHideSide`.** In `vertical(vertical(doc, tool), tool2)`, `tool` is the last child of the lowest split
    that holds a document, so it gets the side `bottom`. Flat, it is a middle child and gets none.
  - **`dockNodeAtEdge` and `dockNodeBesideAncestor`.** They pick the highest ancestor whose parent runs along the
    axis, and a nest adds a candidate.
  - **A divider drag.** The outer divider of a nest moves the whole inner group in proportion. Flat, it moves only
    its neighbour.
  - **`sideShare`** (`core/auto-hide.ts:80`). It multiplies both levels, which is correct. A level without weights
    reads even shares, as any unweighted split does today.
- **Specs that flatten a split without weights:** `core/layout-tree.spec.ts:577` and :675. The "gap" specs (:747,
  :765, :786, :806) and :850 flatten weighted splits into weighted ones, and stay as they are.

## 3. Requirements

- **R1.** A sized stack in a split without weights is fitted, however the app nests the layout and whatever the dock
  normalizes. A split with weights stays the app's choice and is never refitted (#493).
- **R2.** Normalization never writes weights a split did not have. This is #498 D4 without its exception.
- **R3.** A layout that is nested only because a split has no weights behaves like its flat form, wherever that
  difference is visible to the user (D2).
- **R4.** Every library stays zoneless (`CLAUDE.md`). Nothing here may assume the front has rendered by a frame.

## 4. Decisions

- **D1. Flatten only what stays exact.** Normalization merges a same-direction child only when the parent and the
  child both carry valid weights. The product is then exact, and neither split is fitted, since a split with
  weights never is. Otherwise the child stays nested, with its weights or without them. Normalization stays
  idempotent: a kept nest has a split without weights, so it is kept again.

  | parent | child | with D1 |
  |---|---|---|
  | weights | weights | flattened by the product, as today |
  | none | weights | nested: the parent's sized stacks are fitted, and the child keeps its shares of the rest |
  | none | none | nested: both splits' sized stacks are fitted |
  | weights | none | nested: the child's sized stacks are fitted within the child's share |

  Mercator's `vertical(vertical[1,1](drawing, sketch), tools)` stays as given. The tools are fitted, and the
  drawing and the sketch share the rest 1:1. A flat split with weights for every child is still the app's choice
  and is not fitted.
- **D2. A kept nest is a layout detail.** Wherever the dock decides something from the shape, it reads a
  same-direction chain as the one split it would flatten into, so a nest behaves like its flat form. That covers
  the auto-hide side, the ancestor an edge dock or a dock beside a stack picks, and the anchors a closed pane
  remembers. S2 lists every such function and measures each against its flat form. Whether the divider gesture
  must read through the chain too is Q2.
- **D3. A kept nest is merged in the commit that weights it (S3, Q1).** The fit commit writes the outer split's
  weights, and the end of a divider drag, a corner drag or an intersection double-click writes either split's. Each
  of these normalizes before it commits (`commitWeights()`), so once both splits have weights the nest is merged
  exactly, in the same render as the change that weighted it. The dock never hands out a weighted nest, so an app
  that gives its layout back (a two-way binding) normalizes to what the dock already has, and changes nothing.

  S3 measured why it has to be then and not later. A merge reshapes the split: the dock renders its panels anew
  and re-seats the pane hosts in them (their content loses focus; an `iframe` reloads). Left to "the next
  normalization", that reshape came with the next layout the app gave, whatever it was: `showDockPane` of a pane
  already in front, a no-op, re-seated every host in the split and painted one frame at stale sizes. In the fit's
  commit it comes in the frames the layout arrives in, where the hosts are seated anyway.
- **D5. The dock pushes weights in the render that needs them, not a frame later (S3; a #493 bug).** The dock pushed
  each split's weights into its splitter only in its layout frame, a frame after the render. A render that changes
  a split's panels (a merge, a pane added, a fitted panel that stops being content-sized) was painted for one frame
  at the sizes the splitter had before. S3 found it in the fit of a flat split without weights, which #504 doesn't
  touch: `240/196/44 > 195/151/135 > 239/195/46` px, the tools at an even share for a frame, in Lit, React and Vue,
  in Chromium, Firefox and WebKit. Two changes:
  - `afterRender` pushes the weights too. It runs in the dock's MutationObserver callback: after the render and
    before the paint, in every front (Lit, Vue and React alike, and zoneless Angular, whose render is in a task).
  - A split with a stack being fitted gets no push: the fit writes its weights, and its commit's render pushes them.
    Pushed before, the even fallback was painted around the content-sized panel (Vue, which attaches a new
    splitter in the same tick, showed it as soon as the first push moved to the render).
  - A splitter whose panels are not all rendered yet gets no push either, like one whose `data-children` is stale
    (#498 D2). In Lit the splitter renders its panels a microtask after the dock: sizes pushed before then were
    stored but not applied, and keyed as pushed, so the panels' own render pushed nothing (found by the Lit spec).
- **D4. The #498 spike builds again (#505).** The stub in `docs/prd/spikes/issue-498/mercator-fold.mjs` exports
  `isRecord`, defined as Mercator defines it: `(value) => typeof value === 'object' && value !== null`. The comments
  at `mercator-fold.mjs:19` and `mercator-fold.ts:2-3` name all four imports. The probe also gains Mercator's
  vertical sketch case, `withSketchBeside(..., 'vertical')`, for S1.

**Rejected**

| Alternative | Why not |
|---|---|
| A `null` per child in `sizes` (#504 fix 2) | It goes against three earlier decisions: #474 D13 rejected `sizes` that mix kinds, #493 D2 rejected a per-child "still auto" flag, and #493 G5 keeps a saved layout to weights only. It also breaks consumers that do arithmetic on `sizes` (Mercator's `weightsOf`, `sketch-panes.ts:47`). And it is not exact either. Take a parent with weights `[0.7, 0.3]` whose unweighted child holds a document A and a sized stack T, of height `t`. Nested, A gets `0.7H − t`; flat, with a `null` for T, it gets `0.7(H − t)` |
| Remember where the weights came from (#504 fix 3) | A snapshot can't carry that without a hidden flag in the layout |
| Fit sized stacks in every weighted split | It reverses #493: a saved layout would no longer reopen as it was saved |
| Flatten unless a split without weights holds a sized stack (a rule that reads `panes`) | `panes` can arrive after the layout (#498 S1). A layout normalized before then would be flattened with weights and lose its fit for good. It also hands out weights the split never had (#498 D4) |

## 5. Spikes

Notes go to `docs/prd/spikes/issue-504/`, as for #492–#498.

- **S1. Mercator and the matrix.** Fix the stub first (D4). Then run `mercator-fold` with the vertical sketch case
  against Spark's current master (fetched) and against MintPlayer.Spark#863. Record which layout Mercator hands the
  dock, and whether the dock fits it, before and after D1. Add a ui-core probe of the four cases, with a sized stack
  at each level, recording which panes `dockFitPanes` fits after normalization. Output: the red baseline, and the
  answer to Q3.
- **S2. Behaviour that depends on the shape.** Go through every function §2 lists and compare a nest with its flat
  form, including the divider drag, the keyboard resize and the corner and intersection resize. Record each as a
  row: same, or different, and how D2 handles it. Output: D2's scope, and the answer to Q2.
- **S3. The flatten after the fit, in the four fronts.** Use the #498 harness (`spikes/issue-498/harness.ts`), and
  extend it. A kept nest renders, fits and commits; then a normalization flattens it. Check three things:
  - Does any panel move (px)?
  - Does pane content keep its focus and its scroll position?
  - Do the splits re-render cleanly under their new paths and `data-children`?

  Do this for Angular, React, Vue and Lit, zoneless. Output: the answer to Q1.

## 6. Out of scope

- **Mercator's splice into a split that runs the same way** (`sketch-panes.ts:107-111`). In a tool split without
  weights it writes `[0.5, 0.5, 1]`, which are the app's own weights, and the dock keeps them (#493). After the
  release, Mercator nests instead, as its stack case at :103 already does (S1 confirms this), and closes D23 of its
  library-update PRD. That step happens in MintPlayer.Spark.
- **Weights the app gives a split** are never refitted (#493).

## 7. Tests

Tests come first, as in #492–#498: written before the fix, and recorded red by one targeted run.

- **ui-core `core/layout-tree.spec.ts`:**
  - the four cases of D1;
  - idempotence with a kept nest;
  - a chain of three same-direction splits.

  :577 and :675 change, because they flatten splits without weights.
- **ui-core `core/constraints.spec.ts`:**
  - the issue's probe: once normalized, `dockFitPanes` gives `['tools']`;
  - the other three cases.
- **ui-core helper specs** (`showing`, `closing`, `auto-hide`): a helper's result keeps the nest, and its fit.
- **ui-core, D2's functions:** each answers a nest as its flat form (the rows of S2).
- **Lit `mp-dock-manager.spec.ts`:**
  - the issue's layout, through `showDockPane`, is fitted (with stubbed rects, as in the #493 and #498 describes),
    merged in the fit's commit, and an echo of it changes nothing (the pane content stays the same node);
  - before the fit, the dock hands out the nest as it was given;
  - a nest without weights under a weighted parent is fitted within its share;
  - D5: a split the render reshapes has its weights pushed before the next frame (frames held).
- **e2e:** none new. S3 measured the same sequence in Lit, React and Vue, in three engines; Angular runs the same
  core, and its zoneless render is a task like React's (#498 S2). One existing ng spec changes: the #494 slide-out
  resize read the slide-out's width once, right after a key, and failed 1 run in 6 in Chromium, when the zoneless
  render of that key came later. It now polls for the narrower width (`dock-auto-hide.spec.ts`).

## 8. Docs

- **The dock README** (`libs/mintplayer-ui-core/dock/README.md:43-55`). A split that runs the same way as its
  parent is merged into it only when both have weights. To have documents weighted and the tools fitted in one
  direction, nest them: `vertical(vertical[2,1](a, b), tools)`.
- **The doc comments:** `normalizeLayoutNode` (`core/layout-tree.ts:318-334`) and `normalizeDockSnapshot`
  (`core/snapshot.ts:180-197`).
- **`CHANGELOG.md`:** an entry under [Unreleased], Fixed.
- **The #498 PRD:** a pointer at D4, "revised by #504 D1".

## 9. Questions the spikes answer

- **Q1 (S3).** Does a kept nest flatten only at the next normalization, or right after the dock writes weights
  itself (the fit commit, the end of a resize)?
  **Answer: right after (D3).** A merge reshapes the split and re-seats its pane hosts. At the next normalization
  it rode on whatever layout the app gave next, a no-op `showDockPane` included. With D5 the merge in the fit's
  commit is painted in place: `240/196/44` px every frame, in Lit, React and Vue, in Chromium, Firefox and WebKit
  (`spikes/issue-504/S3-merge-after-fit.md`).
- **Q2 (S2).** Should the outer divider of a kept nest move the inner group in proportion (as nested) or only its
  neighbour (as flat)? In other words, must the gesture read through the chain too?
  **Answer: in proportion; the divider stays per split.** A nest with a sized stack is merged once fitted (D3), and
  the end of any drag weights it, so what lasts is a nest the app gave without weights or sized stacks. Its outer
  divider moves the group as the app nested it (`spikes/issue-504/S2-shape.md`).
- **Q3 (S1).** Does D1 alone fit Mercator's tools in its vertical sketch case, or does Mercator's splice need its
  own change?
  **Answer: both.** D1 alone fits the unfold route, where Mercator hands over the nest. The splice route writes
  `[0.5, 0.5, 1]` itself, the app's own weights, which the dock keeps; Mercator nests there instead (§6,
  `spikes/issue-504/S1-mercator-and-matrix.md`).

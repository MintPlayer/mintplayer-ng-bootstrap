# S1 — Mercator's sketch below the drawing, and the four ways a nest carries weights (#504, PRD Q3)

**Question (Q3).** Does D1 alone fit Mercator's tools when a second sketch opens below the drawing on a phone, or
does Mercator's own code need a change too?

Both probes run Mercator's real code or the dock's real code, bundled by esbuild against the workspace sources:

```
node docs/prd/spikes/issue-504/run.mjs docs/prd/spikes/issue-504/matrix.ts
node docs/prd/spikes/issue-498/mercator-fold.mjs <MintPlayer.Spark editor folder's checkout>
```

The Mercator probe ran against the editor folder of MintPlayer.Spark `origin/master` (`e1b2bd72e`, #862) and of
#863 (`571d9f2d1`), each extracted with `git archive`. The two print the same; #863 changes only `withWindowsKept`.
The #498 probe builds again once its stub exports `isRecord` (#505, D4).

## The matrix (master `f4bc62a20`, before the fix)

The layout is `vertical(vertical(doc, inner), outer)`, where `inner` and `outer` are `size: 'auto'` tool stacks.

| parent | child | as given, the dock fits | normalized | then it fits |
|---|---|---|---|---|
| `[0.7, 0.3]` | `[0.6, 0.4]` | nothing | `v[0.42,0.28,0.3](doc, inner, outer)` | nothing |
| none | `[1, 1]` | `outer` | `v[0.25,0.25,0.5](doc, inner, outer)` | **nothing** |
| none | none | `outer`, `inner` | `v[0.25,0.25,0.5](doc, inner, outer)` | **nothing** |
| `[0.7, 0.3]` | none | `inner` | `v[0.35,0.35,0.3](doc, inner, outer)` | **nothing** |

Three of the four lose every fit. Every result is idempotent, and every one keeps the panels' pixels before the
fit. Only the first row is exact: there, neither split was going to be fitted anyway.

## Mercator's two ways to a sketch below the drawing

Phone layout: `defaultToolLayout` (narrow), `vertical(drawing, tools)`, with no weights.

| route | as Mercator hands it over | fitted | after the dock normalizes it | fitted |
|---|---|---|---|---|
| `withSketchBeside(layout, sketch:2, drawing, 'vertical')` (`editor.component.ts:416`) | `v[0.5,0.5,1](drawing, sketch:2, tools)` | no | `v[0.25,0.25,0.5](…)` | no |
| `unfoldSketches(foldSketches(layout), kept, …)` (`:369`), a kept tree with the sketch below | `v(v[1,1](drawing, sketch:2), tools)` | yes | `v[0.25,0.25,0.5](…)` | **no** |

## Answer

**D1 fixes the unfold route on its own.** Mercator hands over the nested form, which is fitted. The dock is what
merges it, with weights, and so loses the fit. Under D1 the nest stays nested (the parent has no weights), and the
tools are fitted.

**The splice route needs Mercator's change.** `withSketchBeside` splices the sketch into the tool split, because that
split runs the same way (`sketch-panes.ts:107-111`). It writes `[0.5, 0.5, 1]` itself, because `splitOf` writes
weights whenever the parts are uneven. Those are the app's own weights, and the dock keeps them (#493). In a split
without weights, Mercator should nest the pair (`{ kind: 'split', direction, children: [stack, opened], sizes:
[1, 1] }`, as its stack case at :103 already does) instead of splicing it. The dock then keeps that nest, and
fits the tools. That is a step in MintPlayer.Spark (PRD §6), and it closes D23 of its library-update PRD.

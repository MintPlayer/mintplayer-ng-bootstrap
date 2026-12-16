# Plan — Dock: flattening a split never costs a sized stack its fit (#504); the #498 spike builds again (#505)

PRD: [dock-flatten-fit-504.md](./dock-flatten-fit-504.md)

Status: **Implemented, 2026-12-16.** Branch `fix/504-505-dock-flatten-fit`, from `master` at `f4bc62a20` (after
#499). One pull request for both issues.

**Every library stays zoneless (PRD R4).** The spikes and the Angular specs run zoneless, and zone.js is never
added to make something pass.

Spike notes go in `docs/prd/spikes/issue-504/`. S1 reuses `docs/prd/spikes/issue-498/mercator-fold.mjs`, and S3
reuses the #498 harness (`vite.config.mts`, `harness.ts`, `probe.mjs`).

**Tests first**, as in #492–#498: the new specs are written before the fix and recorded red by one targeted run.
The sweep runs once, at the end. Push once.

| Milestone | Scope | Done |
|---|---|---|
| M0 | #505: the spike's stub exports `isRecord`; the comments name the four imports (D4) | yes |
| S1 | Mercator and the matrix: the vertical sketch case against Spark master and #863; the four cases in a ui-core probe; answers Q3 | yes: `spikes/issue-504/S1-mercator-and-matrix.md` |
| S2 | Behaviour that depends on the shape: every function in PRD §2, nest against flat form; answers Q2 | yes: `spikes/issue-504/S2-shape.md` |
| S3 | The flatten after the fit, in the four fronts (zoneless): panels in place, focus and scroll kept, clean re-render; answers Q1 | yes: `spikes/issue-504/S3-merge-after-fit.md`; found D5 |
| M1 | Specs, red: `layout-tree`, `constraints`, the helpers, D2's functions, the Lit dock | yes: 15 red in ui-core, 3 in Lit |
| M2 | D1 in `normalizeLayoutNode`; D3 as Q1 decides; D5 | yes |
| M3 | D2, the functions S2 lists | yes |
| M4 | Docs: the dock README, the doc comments, `CHANGELOG.md`, the pointer in the #498 PRD | yes |
| M5 | Sweep and pull request: compile-components-check, the dock unit specs (ui-core, Lit), the conformance specs, the dock e2e in the ng and React demos (Chromium, Firefox) | yes: ui-core 1120 and Lit 86 specs pass; ng e2e 104 pass with the #494 slide-out spec made to poll (8/8 after), React e2e 31 pass |

## Traps (from #492–#498)

- `apps/ng-bootstrap-demo-e2e/playwright.config.ts` reuses a dev server already running on :4200 outside CI, so a
  stale bundle passes or fails for the wrong reason. Stop the old server first.
- After a core or template change, rerun `nx run mintplayer-ui-core:compile-components`. After a Lit front's inputs
  change, rerun `nx run mintplayer-web-components:cem --skip-nx-cache`.
- jsdom measures every box as 0. The Lit specs stub `getBoundingClientRect` (`mp-dock-manager.spec.ts`, the #493 and
  #498 describes).
- A frame before the render can't be faked with a synchronous `requestAnimationFrame` stub. Hold the front's render
  instead (`holdRender`). `holdFrames` honours `cancelAnimationFrame` since #498.
- A Lit model write from a consumer's own input is quiet (no `layoutchange`). To see what the dock hands out, read
  `captureLayout()` or the `layout` property.
- Spark's local checkout may lag its remote. Fetch it, and run S1 against `origin/master` in a worktree, never
  against whatever branch is checked out.

After the release, Mercator nests instead of splicing into a tool split without weights (PRD §6), reruns its phone
e2e, and closes D23 of its library-update PRD. That happens in MintPlayer.Spark.

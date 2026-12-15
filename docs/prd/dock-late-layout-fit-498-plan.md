# Plan — Dock: a split's `'auto'` stack is fitted however late the app's layout arrives; every library is zoneless (#498)

PRD: [dock-late-layout-fit-498.md](./dock-late-layout-fit-498.md)

Status: **Draft, 2026-12-15.** Investigation done; S1 is next. Branch `fix/498-dock-late-layout-fit`, from `master`
at `b680b21fb` (after #492, #493 and #494).

**Requirement for every milestone (owner, 2026-12-15): every library is compatible with zoneless Angular.**
Nothing may assume the framework has rendered by a given frame, timer or microtask (PRD §3, D5). The ng demo and
the Angular specs run zoneless, and so do the spikes; zone.js is never added to make something pass.

Spike notes go to `docs/prd/spikes/issue-498/`. The #492 harness (`docs/prd/spikes/issue-492/harness.mjs`: the
real Lit dock from source, served on 127.0.0.1:4792, needs `compile-components` and `codegen`) is the starting
point for the Lit probes.

**Tests first**, as in #492 and #493: the new specs are written before the fix and recorded red by one targeted
run. The sweep runs once, at the end. Push once.

| Milestone | Scope |
|---|---|
| S1 | Mercator's trigger: the late layout in the zoneless ng demo and in Mercator against local libraries; a trace of every `adopt`, `fit`, frame and render; three engines |
| S2 | Each front's render timing against the dock's next frame (zoneless Angular, React, Vue, Lit), inside and outside input delivery, with a frame pending or not; answers Q2 (which demos get the scene and an e2e) |
| S3 | The rendered gate: the split's signature (D2), SSR and hydration in four fronts, the observer waking on a same-shape render, the stale path and `pushed` cases |
| S4 | The echo: what `layoutChange` carries during a fit, what Mercator and the demos do with it; answers Q1 (D4 in or out) |
| S5 | Zoneless audit of every library: no zone.js or `NgZone`; every frame, timer or microtask after a state change that reads the DOM, with file:line |
| M1 | Specs (red): Lit late layout with the frame before the render, the stale split (D2), the echo (D4, if in); the zoneless conformance spec; specs for what S5 found |
| M2 | D1–D3 in `dock.core.ts` and the split's bag in `dock.ts`; D4 if in |
| M3 | D5: the fixes S5 lists, in their cores and fronts |
| M4 | The late-layout scene and its e2e: the ng demo, and React and Vue as S2 decides (PRD Q2) |
| M5 | Docs: the dock README, `CLAUDE.md` (zoneless), `CHANGELOG.md` |
| M6 | Sweep: compile-components-check, codegen, the dock unit specs (ui-core, Lit), the S5 components' specs, the dock e2e in the demos that got one (Chromium, Firefox); the pull request |

## Traps (from #492–#494)

- `apps/ng-bootstrap-demo-e2e/playwright.config.ts` reuses a running dev server on :4200 outside CI: a stale
  bundle passes or fails for the wrong reason. Stop the old server first.
- After a core or template change, rerun `nx run mintplayer-ui-core:compile-components`; after a Lit front's
  inputs change, `nx run mintplayer-web-components:cem --skip-nx-cache`.
- jsdom measures every box as 0: the Lit specs stub `getBoundingClientRect` (`mp-dock-manager.spec.ts:225-271`).
- The demo's dock surface has `min-height: 24rem` (`dock.component.scss:7`): a "phone" scene needs its own
  height.

After the release: Mercator reruns its phone e2e on MintPlayer.Spark#862, in that repository.

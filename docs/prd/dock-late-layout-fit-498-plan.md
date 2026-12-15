# Plan — Dock: a split's `'auto'` stack is fitted however late the app's layout arrives; every library is zoneless (#498)

PRD: [dock-late-layout-fit-498.md](./dock-late-layout-fit-498.md)

Status: **Implemented, 2026-12-15.** Branch `fix/498-dock-late-layout-fit`, from `master` at `b680b21fb` (after
#492, #493 and #494). Spikes S1–S5 done, M1–M5 done; M6 is the sweep and the pull request.

**Requirement for every milestone (owner, 2026-12-15): every library is compatible with zoneless Angular.**
Nothing may assume the framework has rendered by a given frame, timer or microtask (PRD §3, D5). The ng demo and
the Angular specs run zoneless, and so do the spikes; zone.js is never added to make something pass.

Spike notes are in `docs/prd/spikes/issue-498/`, with the harness that measured S1 and S2 (`mercator-fold.mjs`;
`vite.config.mts` + `harness.ts` + `probe.mjs`, the three fronts on 127.0.0.1:4798).

**Tests first**, as in #492 and #493: the new specs were written before the fix and recorded red by one targeted
run. The sweep runs once, at the end. Push once.

| Milestone | Scope | Done |
|---|---|---|
| S1 | Mercator's trigger | a fit never asked for: Mercator's `foldSketches` `[1, 1]`, the dock's `showDockPane` `[0.5, 0.5]` |
| S2 | Each front's render timing against the dock's frame; answers Q2 | React drops a late fit (7/12, WebKit 0/4); Lit and Vue never: ng and React demos get the scene |
| S3 | The rendered gate: the split's signature, SSR, the observer | `data-children` (JSON, one level) in the split's bag; the observer wakes on it and `data-size` |
| S4 | The echo; answers Q1 | D4 in, in normalization: helpers, `captureLayout()` and model writes all handed out invented weights |
| S5 | Zoneless audit of every library | no zone use; the dock's frame and the phone/OTP `focus()` microtask assumed the render |
| M1 | Specs, red | Lit (D1, D2, D4 ×2), ui-core (`constraints`, `layout-tree`, `showing`), the zoneless conformance spec, the phone/OTP focus specs |
| M2 | D1–D4 | `dock.core.ts` (`fitPending`, `pushSplitSizes`, `pushKey`, `fit`, the observer), `dock.ts` (the split's bag), `core/constraints.ts` (`dockSplitPanes`, `dockSplitSignature`), `core/layout-tree.ts` (D4) |
| M3 | D5 fixes | `BsPhoneInputFocusDirective`, `BsOtpInputFocusDirective`: `afterNextRender` |
| M4 | The late-layout scene and its e2e | ng and React demos, "A layout that arrives late"; `dock-late-layout.spec.ts` in both e2e projects |
| M5 | Docs | the dock README, `CLAUDE.md` (zoneless), `CHANGELOG.md` |
| M6 | Sweep and pull request | compile-components-check, codegen, the dock unit specs (ui-core, Lit), the phone and OTP specs, the conformance specs, the dock e2e in the ng and React demos (Chromium, Firefox) |

## Traps (from #492–#494, and this one)

- `apps/ng-bootstrap-demo-e2e/playwright.config.ts` reuses a running dev server on :4200 outside CI: a stale
  bundle passes or fails for the wrong reason. Stop the old server first.
- After a core or template change, rerun `nx run mintplayer-ui-core:compile-components`; after a Lit front's
  inputs change, `nx run mintplayer-web-components:cem --skip-nx-cache`.
- jsdom measures every box as 0: the Lit specs stub `getBoundingClientRect` (`mp-dock-manager.spec.ts`, #493 and
  #498 describes).
- The demo's dock surface has `min-height: 24rem` (`dock.component.scss:7`): a "phone" scene needs its own
  height.
- **A frame before the render cannot be faked with a synchronous `requestAnimationFrame` stub**: the frame would
  run inside `replaceLayout`, before `fit`. Hold the front's render instead (`holdRender` in the Lit spec).
- **A Lit model write from a consumer's own input is quiet** (`syncModel`, no `layoutchange`): to see what the
  dock hands out before a fit, read `captureLayout()` or the `layout` property, not the event.

After the release: Mercator keeps `sizes` absent in `splitOf` for a split that had none and reruns its phone e2e on
MintPlayer.Spark#862, in that repository.

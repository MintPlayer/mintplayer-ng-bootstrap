# S5 — Zoneless audit (#498 D5)

**Question.** Owner, 2026-12-15: every library must work in a zoneless Angular app. What, anywhere in `libs/`,
assumes the zone, or assumes a frame or a microtask comes after Angular has rendered?

## (a) The zone itself: nothing

No `zone.js` in `package.json` or any library, no `NgZone`, `onStable`, `onMicrotaskEmpty`, `runOutsideAngular` or
`provideZoneChangeDetection`. The ng demo, `libs/mintplayer-ng-bootstrap/src/test-setup.ts` and the other Angular
libraries' test setups use `provideZonelessChangeDetection`. `_conformance/zoneless.spec.ts` (ui-core) keeps it so.

## (b) Timing: what a zoneless render changes

A zoneless app renders in a task Angular schedules when a signal it reads changes: it races a `setTimeout` against
a `requestAnimationFrame`. So a microtask always runs before that render, a frame asked for *after* the change
usually after it, and a frame asked for *before* the change (a pending, coalesced one) can run first. Every
deferred DOM read in `libs/`, by kind:

| kind | where | verdict |
|------|-------|---------|
| bounded frame retry until the element exists | calendar, timepicker, hierarchy `focusLater`, file-manager `whenRendered`, sortable `focus.ts` | safe: it retries until the render |
| observer-driven, idempotent re-measure | overlay `anchored` / popover, ribbon, datatable `afterRender`, query-builder `sync`, splitter `sync`, tile-manager `measure`, virtual-window | safe: the render itself triggers it |
| microtask with a MutationObserver behind it | `select.core.ts:108`, `timeline.core.ts:243` | safe: the observer catches the render |
| frame asked for after the state change | query-builder refocus (two frames), tree-select chip focus, datatable `resetWidth`, scrollspy `revealActive` | safe: the frame comes after the change |
| other | tile-manager focus (existing elements), `focus-restore` (waits for an upgrade), radio and typeahead accessors (`afterNextRender`), click-outside, focus-on-load (a 10 ms timer after view init), the Lit `core-directive` | safe |
| **a frame that decides on the DOM before the render** | the dock's `fitPending` / `pushSplitSizes` (a coalesced frame asked for before the new layout) | **fixed: D1-D3** |
| **a microtask that waits for a render** | `BsOtpInputFocusDirective`, `BsPhoneInputFocusDirective`: `focus()` before the first render retried in `queueMicrotask` | **fixed: `afterNextRender`** |

## The focus directives

`focus()` on `bs-phone-input` moves into `input[type=tel]`. Asked before Angular has rendered (a component created
and focused in the same task), the field has no `type` yet: its bag lands in the update pass. The retry ran in a
microtask, which in a zoneless app always comes before that pass, so the focus was lost. It now waits with
`afterNextRender`, Angular's own "after the render", correct with and without a zone. The OTP twin finds its input
in the creation pass already (its spec was green before the change); it uses the same hook, so neither depends on
when the update pass runs. Specs: `phone-input-value-accessor.spec.ts` (red before), `otp-input-value-accessor.spec.ts`.

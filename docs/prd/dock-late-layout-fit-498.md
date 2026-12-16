# PRD — Dock: a split's `'auto'` stack is fitted however late the app's layout arrives; every library is zoneless (#498)

Issue: [#498](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/498) · Plan:
[dock-late-layout-fit-498-plan.md](./dock-late-layout-fit-498-plan.md) · Spikes: `docs/prd/spikes/issue-498/` ·
Status: **Accepted and implemented, 2026-12-15.** Investigated by three read-only investigators (core timing,
front render timing, tests and repro); spikes S1–S5 measured the rest and answered both questions (§9). D1–D5 are
in, D4 generalized by S1 and S4: normalization never invents weights. §2 is the code before the fix.

## 1. The problem

The fitting step of #493 (D2) promises that "the first state and every adopted `layout` input fit the sized stacks
of each split that has no valid `sizes`" (#493 PRD §9). Mercator (MintPlayer.Spark#862, on ng-bootstrap 22.41.0 /
ui-core 1.18.0) gives its layout late, and the split is not fitted:

1. Until the dock has a size: `{ root: { kind: 'stack', panes: ['drawing'] } }`.
2. Once its width says "narrow": a vertical split of the drawing's stack and a stack of 12 tool panes, no `sizes`,
   every tool pane `size: 'auto'`.

On a phone (390 × 844) the tool stack gets half the docked area: 206px for one 44px row of buttons. No
`.splitter-pane` ever carried `data-size`, so the stack was never rendered content-sized and never measured. With
22.40.0 (before #493) the stack was as tall as its content: **this is a regression of #493.** Mercator's e2e
`On_a_phone_the_lassos_check_and_cross_stay_clear_of_Enter_…` fails on it.

## 2. What the code does today (master `b680b21fb`)

Paths are under `libs/mintplayer-ui-core/dock/src/` unless they say otherwise.

- **The fit.** `adopt` (`dock.core.ts:3182`) replaces the layout (`replaceLayout`, :3216, which asks for a layout
  frame at :3224), then puts the sized stacks of every unweighted split into `visual.fitting` (`fit`, :1087, from
  `dockFitPanes`, `core/constraints.ts:102`). While a stack is fitting, its splitter panel renders at its `size`
  (`dockSplitConstraints`, `dock.ts:782`). The layout frame (`scheduleLayoutFrame`, :3113, one
  `requestAnimationFrame`) runs `fitPending` (:1102), which measures the panel and writes the split's weights.
- **The defect: "gone" is read from the DOM.** `fitPending` lists the panes of every `.dock-split` the DOM holds
  *now* (`inSplits`, :1144-1148) and marks every fitting pane outside them done (:1149-1150). A split the
  framework has not rendered yet counts as gone, so its panes are dropped without being measured, and the split
  renders with even weights. #493's S1 meant "a pane that left every split before its fit (closed, floated)"
  (`spikes/issue-493/S1-starting-share.md`); that is a question about the layout, answered from the DOM.
- **The frame assumes the framework has rendered.** Nothing checks that the DOM shows the layout the frame acts
  on. `fitPending` and `pushSplitSizes` (:1060) find a node by the split's positional `data-path`, so a split
  still showing the *previous* layout at the same path resolves to the new node:
  - with the same number of children and an old panel carrying `data-size`, the fit measures old content and marks
    the pane done (:1124-1141);
  - `pushSplitSizes` records the new weights against an old splitter (`pushed`, :1068/:1080); when the framework
    reuses that element, the real push is skipped.
- **The wait is counted, not woken.** A split that is waiting retries for 10 frames (`fitAttempts`, :1153-1154),
  a budget shared by every split and never reset by `fit`. Two paths neither drop nor reschedule: a split without
  a splitter yet (:1115) and `!(total > 0)` (:1138). The MutationObserver (:3135-3143) wakes `afterRender` on
  child-list changes and two attributes only, so a re-render that changes attributes alone does not wake it.
- **The echo.** `replaceLayout` writes the normalized layout through the `layout` model at once (:3222).
  Normalization gives every split even weights (`core/layout-tree.ts:368`). So `layoutChange` tells the app
  `sizes: [0.5, 0.5]` before the fit has measured anything. An app that gives that layout back hands the dock a
  split *with* weights, which is never fitted. Mercator round-trips every layout (`layoutChanged`, and its
  `withWindowsKept` timer) and keeps it in `localStorage` (MintPlayer.Spark
  `apps/Mercator/Mercator/ClientApp/src/app/editor/editor.component.ts:304-307, 426-435`).
- **Same code, every split.** Nested splits and the splits of floating windows go through the same
  `ownAll('.dock-split')` + `resolveSplitNode` (`core/layout-tree.ts:410-424`); `dockFitPanes` reads floating
  windows too. The other callers of `fit` (edge dock :1014, a drop beside a stack :2424, a floating window docked
  :2506) share the frame and its race.

### 2.1 When each front renders (investigation, to be measured in S2)

Every front hands inputs to the core through `coreRuntime.inputs()` → `inputsChanged` (`dock.core.ts:3294`) →
`adopt`:

| Front | Delivers inputs | Renders a state change made in `adopt` | Risk |
|---|---|---|---|
| Angular (zoneless) | `effect()` (`libs/mintplayer-ng-bootstrap/machine/src/core.ts:168`) | in the same `ApplicationRef.tick`, which loops until clean | low inside a tick; a state change made in a frame or observer callback renders in a tick scheduled by Angular's setTimeout/rAF race |
| React | `useEffect` without deps (`libs/mintplayer-react-bootstrap/machine/src/core.ts:95`) | a later Scheduler task, not ordered against rAF | **highest** |
| Vue | `watch`, pre flush (`libs/mintplayer-vue-bootstrap/machine/src/core.ts:108`) | the same scheduler flush (microtask) | low |
| Lit | `hostUpdated()` (`libs/mintplayer-web-components/machine/src/core-controller.ts:148`) | `requestUpdate`, a microtask | low |

The investigators disagreed on Mercator's trigger: the core-timing read was "a frame already pending fires on the
old DOM"; the front-timing read was "Angular renders before that frame, so another cause, such as the echo".

**Measured (S1, S2).** Mercator's trigger is neither: the split reaches the dock *with* `sizes`, so no fit is ever
asked for. Mercator's `foldSketches` rebuilds it with `[1, 1]`, and the dock's own `showDockPane`, which
`unfoldDrawing` calls next, normalizes it to `[0.5, 0.5]` (`S1-mercators-trigger.md`). The DOM-based drop is real
too, in React: a late split was fitted 7 of 12 times (WebKit 0 of 4) against 12 of 12 for Lit and Vue
(`S2-fronts.md`).

## 3. Requirement: every library is zoneless (owner, 2026-12-15)

**All libraries of the workspace must be compatible with zoneless Angular** (`provideZonelessChangeDetection`).
Today zone.js is no dependency, no library uses `NgZone`, and the ng demo (`apps/ng-bootstrap-demo/src/app/app.config.ts:28`)
and every Angular spec setup (`libs/mintplayer-ng-bootstrap/src/test-setup.ts:28`, the demo's, ng-animations')
run zoneless. Mercator runs zoneless too.

What zoneless changes is *when* Angular renders: a change made outside a tick renders in a tick that Angular
schedules by racing a `setTimeout` against a `requestAnimationFrame`. So no core and no front may assume the
framework has rendered by a given frame, timer or microtask. A core that reads the DOM after a state change must
check that the DOM shows that state, or be woken by the render. React's concurrent scheduling, Vue's flush and
Lit's update cycle give the same lesson; zoneless Angular is the case this workspace and Mercator run.

## 4. Decisions

- **D1. A fit waits for its split; "gone" is read from the layout.** `fitPending` marks a pane done only when
  it is in no split of the current layout: `dockSplitPanes(work)` (`core/constraints.ts`), the panes of every stack
  that stands in a split, docked or floating. A pane whose split is in the layout but not on screen yet keeps
  fitting. Then a layout that arrives late, before or after the dock attaches, is fitted once it has rendered, in
  every front, however late the framework renders it.
- **D2. A frame acts only on a split that shows its node.** Each `.dock-split` carries `data-children`,
  `dockSplitSignature(node)`: JSON of the split's direction and, per child, a stack's front tab and panes or a
  nested split's direction (one level: a nested split has its own). The split's bag writes it (`dock.ts`
  `nodeView`), so the server renders it too and hydration matches. `fitPending` skips a split whose attribute does
  not match the node it resolves at that path, and `pushSplitSizes` retries it like an unattached splitter; the
  `pushed` key carries the signature (`pushKey`), so a re-used element is pushed again (`S3-signature.md`).
- **D3. The render wakes the wait.** The MutationObserver's `attributeFilter` gains `data-children` and
  `data-size`, so a front that renders the new split into the old elements, or makes a stack content-sized, wakes
  the layout frame. The two silent stalls (:1115, :1138) now wait like the rest: whatever fitting pane is still in
  a split and not done is waiting. The 10-frame budget stays as the fallback for a dock that renders nothing new
  (no size yet: its ResizeObserver restarts it), and every `fit` that adds a pane resets it.
- **D4. The dock never invents weights (S4: in, and generalized by S1; revised by #504 D1, which drops the
  flattening exception below: `docs/prd/dock-flatten-fit-504.md`).** `normalizeLayoutNode` keeps a split
  without valid `sizes` without them, and drops an array of the wrong length; it writes weights only for a split
  that had them, or one that flattens a same-direction child (the product keeps every panel in place). So the
  state, `captureLayout()`, every model write and every helper (`showDockPane`, `openDockPane`, `closeDockPane`,
  `reconcileDockLayout`, the auto-hide functions) hand such a split back without `sizes` until a fit or a resize
  writes real ones. `pushSplitSizes` pushes `normalizeSizesArray(node.sizes)` (even weights for none), as it pushed
  the normalized even weights before. The helpers' own placements with a known share (`dockNodeBeside`,
  `dockNodeAtEdge`, `insertWeight`) are unchanged: those are weights the dock decided.
- **D5. Zoneless, everywhere (§3).** No library uses zone.js or the zone API: `ui-core/_conformance/zoneless.spec.ts`
  keeps it so (every library's sources, specs and test setups; the workspace `package.json`). S5 listed every
  deferred DOM read (`S5-zoneless-audit.md`); two assumed the render: the dock's frame (D1–D3) and the phone and
  OTP inputs' `focus()` before the first render, retried in a microtask. Those now wait with `afterNextRender`.
  `CLAUDE.md` carries the rule.

## 5. Spikes

Notes go to `docs/prd/spikes/issue-498/`, as for #492–#494. Results:

| spike | note | result |
|-------|------|--------|
| S1 | `S1-mercators-trigger.md` | a fit never asked for: Mercator's `foldSketches` writes `[1, 1]`, the dock's `showDockPane` writes `[0.5, 0.5]` (`mercator-fold.mjs` runs Mercator's real code) |
| S2 | `S2-fronts.md` | the harness (`harness.ts`, `probe.mjs`): Lit and Vue 12/12, React 7/12 for a late split (WebKit 0/4); a split with `sizes` 0/12 everywhere |
| S3 | `S3-signature.md` | `data-children` (JSON, one level); same HTML on server and client; the MutationObserver wakes on it and on `data-size` |
| S4 | `S4-provisional-weights.md` | three doors hand out invented weights (helpers, `captureLayout()`, a model write): D4 in, in normalization |
| S5 | `S5-zoneless-audit.md` | no zone use anywhere; two deferred reads assumed the render: the dock, and the phone and OTP `focus()` |

- **S1. Mercator's trigger.** Reproduce the issue's sequence in the zoneless ng demo (a lone stack, then the
  split once the dock has a size), and Mercator's own (`whenStill`, `arrange`, `layoutChanged`'s round trip)
  against a local build of the libraries. Trace every `adopt`, `fit`, layout frame, `visual.fitting` change, and
  whether the DOM holds the split and `data-size` when the frame runs. Which candidate fires: a frame on the old
  DOM, a fit never asked for (the echo, or `panes` arriving after the layout), or a fit lost to a second
  layout? Chromium, Firefox, WebKit.
- **S2. Each front's render timing**, zoneless Angular, React, Vue and Lit: when a state change reaches the DOM
  relative to the dock's next frame, made in `adopt` (inside the framework's input delivery) and made in a frame
  or an observer callback (outside it), with and without a frame already pending. Output: which fronts drop a
  fit on master. Table §2.1 is the investigation's reading; this measures it.
- **S3. The rendered gate.** The signature's format (D2) and its cost; identical server and client HTML in all
  four fronts; the MutationObserver wakes on a same-shape re-render; the stale-path wrong weights and the
  `pushed` key reproduced or ruled out; whether a splitter that has rendered but not attached is observable.
- **S4. The echo.** What `layoutChange` carries while a split is being fitted, and what consumers do with it:
  Mercator's `localStorage` keep, `layoutChanged` / `withWindowsKept`, `arrange(again)`; the demos' save and
  restore (`restoreStaleLayout`). Whether a split without `sizes` in the reported layout breaks anything: the
  README's `layoutChange` contract, `captureLayout`, the Lit and e2e specs. Output: D4 in or out.
- **S5. Zoneless audit of every library.** (a) Confirm no zone.js and no `NgZone`, `onStable`,
  `onMicrotaskEmpty` or `runOutsideAngular` in any library, and write the conformance spec. (b) Every
  `requestAnimationFrame`, `setTimeout`, `queueMicrotask` and `afterNextRender` in ui-core and the fronts that
  follows a state change and reads the DOM: does it assume the render? List with file:line; the ones that do are
  fixed here (D5).

## 6. Out of scope

- Fitting a split *with* `sizes`: they are the user's or the app's choice and are never refitted (#493).
- Mercator's layouts already kept with even weights in a browser's `localStorage`: a split with `sizes` is not
  refitted. Mercator can drop the `sizes` of its tool split once, after the release; a step in MintPlayer.Spark.
- **Mercator's `splitOf` (`sketch-panes.ts:50-53`) writes `sizes` into every split it rebuilds**, `[1, 1]` for one
  that had none (S1). That is the app's own choice of weights, which the dock keeps (#493): `splitOf` should keep
  `sizes` absent when the split it folds had none. A change in MintPlayer.Spark, reported on #498.

## 7. Tests

Tests first, as in #492 and #493: written before the fix and recorded red by one targeted run (2026-12-15).

- **Lit (`mp-dock-manager.spec.ts`, jsdom)**, `a split the app gives late is fitted once it is on screen (#498)`.
  The front's render is held back (`holdRender`: the update that delivers the input passes, the one the state
  change asks for waits) and the frames with it (`holdFrames`), so the dock's frame runs before Lit renders the new
  layout, as in React. A synchronous `requestAnimationFrame` stub would not do it: the frame would run inside
  `replaceLayout`, before `fit`. Red on master, each for its own reason:
  - D1: a lone stack, then a split without `sizes`: `0.5` (the fit dropped) for `120 / 900`;
  - D2: a split being fitted, then another at the same path: `120 / 900` (the old split's stack measured) for
    `200 / 900`;
  - D4: `captureLayout()` before the fit: `[0.5, 0.5]` for none; a split through `showDockPane`: `0.5`.
- **ui-core**: `constraints.spec.ts` (`dockSplitPanes`, `dockSplitSignature`), `layout-tree.spec.ts` (a split
  without weights keeps none, also when a child goes; wrong-length weights are dropped; flattening still writes
  them, a guard green before), `showing.spec.ts` (`showDockPane` and `closeDockPane` hand back a fittable split).
- **e2e (`dock-late-layout.spec.ts`)**, ng demo (zoneless) and React demo (S2: React drops the fit), the
  "A layout that arrives late" section: the palettes' stack is as tall as its content, its divider moves, and
  "Arrange again" fits it again. Chromium and Firefox.
- **Conformance**: `ui-core/_conformance/zoneless.spec.ts` (D5), a guard green before.
- **S5's fix**: `phone-input-value-accessor.spec.ts` (red on master: the focus fell to `<body>`) and
  `otp-input-value-accessor.spec.ts` (green before: the OTP input exists in the creation pass).

## 8. Docs

- The dock README: a layout may arrive late; a split without `sizes` is fitted once it has rendered, and the dock
  never invents weights for it (D4).
- `CLAUDE.md`, "Zoneless (every library)", after the Bootstrap layering rules: no zone API, and no core or front
  assumes the framework has rendered by a given frame, timer or microtask (§3).
- `CHANGELOG.md` [Unreleased]: "Fixed" (the dock, the phone and OTP focus, and §10: nothing writes once destroyed,
  a re-attach starts clean); "Changed" (D4, the zoneless spec).
- `CLAUDE.md`, "What a generated front looks like": an attach lives until it is torn down (§10, L1–L3).
- After the release, Mercator drops `sizes` from `splitOf` for a split that had none and reruns its phone e2e on
  MintPlayer.Spark#862: steps in that repository.

## 9. Questions the spikes answer

The owner left both to the spikes (2026-12-15). Each has a rule, so the spike's result decides it; the answer and
its evidence are recorded here and in the spike's notes.

**Answers.** **Q1: D4 is in** (S4): an app loses a fit through weights the dock handed out (the helpers, which is
Mercator's case, `captureLayout()`, a model write), and nothing reads `sizes` without `normalizeSizesArray` but
`pushSplitSizes` and the intersection planner, which already took a missing array (`intersection-sizing.ts:161`).
**Q2: the ng and React demos** get the scene and the e2e (S2: React fits a late split 7 of 12 times on master);
Vue fits it 12 of 12 times, so it is covered by the Lit spec.

- **Q1. D4: does the dock report a split it is still fitting without `sizes`?** That changes what `layoutChange`
  carries for a frame or two. **S4 answers it.** D4 is in when S4 shows an app can lose a fit through the echo
  (Mercator's round trip or keep, or a demo's save and restore), and nothing that reads the reported layout breaks
  on a split without `sizes`. It is out when the echo cannot lose a fit once D1–D3 are in, or when a consumer
  depends on the provisional weights; then the README says what the provisional weights are.
- **Q2. Which demos get the late-layout scene and an e2e?** **S2 answers it.** The ng demo always gets both: it is
  Mercator's front, and the zoneless requirement (§3) is checked there. React and Vue get the scene and an e2e
  when S2 shows that front can drop a fit on master; a front S2 shows cannot is covered by the Lit spec (the core
  path) alone.

## 10. Found along the way: an attach lives until it is torn down (2026-12-16)

**The trigger.** CI on the PR failed `tests / ng-bootstrap` with an unhandled `EnvironmentTeardownError`: the
worker closed while a console write was still pending. The write was Angular's
`NG0953: Unexpected emit for destroyed OutputRef`, six to seven times after `phone-input-value-accessor.spec.ts`,
and master logs the same lines. Every spec there destroys its phone input while the number rules are still loading. The
load's `.then` (`phone-input.core.ts` `loadRules`) then writes the `value` model and emits `phoneChange` through
the `api` it captured. No front's `takeUntilDestroyed` was missing; the core had none of its own. The owner asked
for the proper fix over a quick one (2026-12-16).

**The audit.** Two read-only passes over every core with a promise, timer, frame or microtask (23 cores, about 90
sites) found two classes:

- **Writes after the teardown.** These cores would lose their work if the old attach's writes were dropped,
  because they never redo it: phone-input (`rulesWanted` kept per element), code-snippet's copy (a timer kept per
  element), the tree controller (`loadingIds` set before the await, cleared only in its `.then`), tile-manager (a
  report deferred to a microtask after a render) and the dock (its layout frames were never cancelled).
- **State a re-attach inherits stuck, already on master.** React StrictMode (mount, unmount, mount) and a moved Lit
  element tear an attach down and attach the same element again with the state it left. A disposer that cancelled
  a timer, animation or request left the state that work would have cleared, and nothing cleared it any more. The
  cases: otp-input `revealed`, every `OverlayPresence` user's phase (tooltip, dropdown, popover, context menu,
  button-bar menu), typeahead's list and status, toast `entering`/`leaving`, code-snippet `copied`, hierarchy and
  tree-select `loading`, the dock's drag visuals, query-builder `dragging`, and the announcements of every
  `Announcer` user, theme-toggle and placeholder. The owner chose to fix them in this PR (2026-12-16).

**Decisions.**

- **L1. One api per attach, live until it is torn down** (`component.ts`). `coreRuntime` gives each attach its own
  `api` with an `AbortSignal`, `CoreApi.signal`, the core's `takeUntilDestroyed`. `dispose()` runs the attach's
  disposer first (it may still tidy its own state), then aborts the signal. From then on that api's `setState` and
  `emit` write nothing, in every front, since all four (and `elementCore`) go through `coreRuntime`. The Lit
  bridge attaches only a connected element: Lit still runs an update that was pending when the element was
  removed, and `CoreController.hostUpdated` attached it again from there, right after `hostDisconnected` had
  torn it down. The Lit phone-input spec found it; the removed field's second attach loaded the rules again.
- **L2. Per-element bookkeeping is per attach.** phone-input and code-snippet key their runtimes by the `api`, not
  the element, so a new attach starts with nothing in flight and asks again. The tile-manager reports a deferred
  event through whichever attach owns the machine when it fires (`owners`), and the dock's `frame()` does nothing
  once its attach is gone.
- **L3. A disposer clears the state its cancelled work would have cleared; restarted work goes in the attach.**
  Each disposer that cancels a timer, frame, gesture or request also sets the state that work would have set.
  It never writes a model and never emits, since in Angular an emit from a disposer is NG0953 itself. Shared
  pieces do it once: `OverlayPresence.dispose()` reports `closed` (a modal or offcanvas opens again from its
  `open` input on the next attach), and `Announcer.destroy()` clears its text (each core destroys it before
  unsubscribing). Work the new attach must redo starts in `attach`: the tree controller asks again for the loads
  its slice lists.

**Tests**, red on master where master was wrong:

- `component/src/component.spec.ts` (L1);
- `_conformance/reattach.spec.ts`, one row per core of the second class plus the dock;
- `presence.spec.ts`, `announcer.spec.ts` (its old "stops its timers" test pinned the stale text) and
  `tooltip.core.spec.ts` (its old "cancels a pending hide" test pinned the phase a disposed tooltip kept);
- the Lit bridge, `core-controller.spec.ts`: a removed element is not attached again by an update still
  pending (red), and a moved one is (a guard);
- `treeview.core.spec.ts` and `tile-manager.core.spec.ts` (guards green before, which L1 alone would break);
- the Lit phone input: removed while loading reports nothing (red), and moved while loading still formats (a
  guard);
- the Lit dock: a frame after removal measures nothing (its frame stub now honours `cancelAnimationFrame`, as a
  browser does; before, it ran the splitter's cancelled frame too);
- the ng phone input: destroyed while loading, no NG0953 (red).

`hostCore` gains `detach()` for these: it tears the attach down and keeps the element, as StrictMode and a moved
Lit element do.

# PRD — Dock: a split's `'auto'` stack is fitted however late the app's layout arrives; every library is zoneless (#498)

Issue: [#498](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/498) · Plan:
[dock-late-layout-fit-498-plan.md](./dock-late-layout-fit-498-plan.md) · Spikes: `docs/prd/spikes/issue-498/` ·
Status: **Draft, 2026-12-15.** Investigated by three read-only investigators (core timing, front render timing,
tests and repro). D1–D3 and D5 are proposed from what they found; D4 waits for S4. Spikes S1–S5 settle the rest,
the two open questions included (§9: the owner left them to the spikes).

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

The investigators disagree on Mercator's trigger: the core-timing read is "a frame already pending fires on the old
DOM"; the front-timing read is "Angular renders before that frame, so another cause, such as the echo". S1
settles it. The fix below does not depend on the answer.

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

## 4. Decisions (proposed)

- **D1. A fit waits for its split; "gone" is read from the layout.** `fitPending` marks a pane done only when
  it is in no split of the current layout (`work`: the docked tree and every floating window). A pane whose split
  is in the layout but not on screen yet keeps fitting. Then a layout that arrives late, before or after the
  dock attaches, is fitted once it has rendered, in every front, however late the framework renders it.
- **D2. A frame acts only on a split that shows its node.** Each `.dock-split` carries a signature of the node
  it renders (proposed: `data-children`, its children's panes, written by the split's bag at `dock.ts:784`, so the
  server renders it too and hydration matches). `fitPending` and `pushSplitSizes` compare it with the node they
  resolve at that path, and wait on a mismatch. That removes the stale split at the same path (wrong weights) and
  the `pushed` key recorded against an old element. S3 picks the format.
- **D3. The render wakes the wait; nothing counts down.** A split that is not rendered yet does not spend
  frames: the MutationObserver wakes the frame when it renders (its `attributeFilter` gains the signature, so a
  re-render of the same elements wakes it too). The two silent stalls (:1115, :1138) wait like the rest. A dock
  without a size still waits for its ResizeObserver, as today. A frame budget stays only where nothing in the DOM
  changes (a splitter that has rendered but not attached, if S3 finds one), reset by every `fit`.
- **D4. (Pending S4.) The dock does not report a weight it has not decided.** While a split is being fitted,
  the layout written through `layoutChange` (and `captureLayout`) carries that split without `sizes`; its
  weights are reported once the fit has measured them. Then an app that stores or round-trips the layout cannot
  turn the provisional even weights into "the app's choice". `DockSplitNode.sizes` is optional already
  (`dockFitPanes` checks it). Only if S4 shows the echo loses a fit, or no consumer depends on the provisional
  weights; otherwise D1–D3 suffice and D4 is dropped.
- **D5. Zoneless, everywhere (§3).** No library imports zone.js or the `NgZone` API; a conformance spec keeps it
  so. Every core and front that schedules a frame, timer or microtask after a state change and then reads the DOM
  is listed by S5. Each one that assumes the render has happened is fixed in this pull request, the dock's way
  (check that the DOM shows the state, or be woken by the render).

## 5. Spikes

Notes go to `docs/prd/spikes/issue-498/`, as for #492–#494.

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

## 7. Tests

Tests first, as in #492 and #493: written before the fix and recorded red by one targeted run.

- **Lit (`mp-dock-manager.spec.ts`, jsdom)**: a lone stack, then a split without `sizes` holding a `size: 'auto'`
  stack, with the dock's frame forced to run before Lit renders (a stubbed `requestAnimationFrame` that runs at
  once). Red on master: the panes leave `fitting` unmeasured. Green: the stack renders with `data-size` and its
  stubbed size becomes its weight. Also a split of the previous layout at the same path (D2) and, if D4 is in, a
  layout echoed back during the fit.
- **e2e, ng demo (zoneless; `dock-tools.spec.ts`)**: a layout that arrives late, as Mercator gives it; the tool
  stack is as tall as its content. Chromium and Firefox. The same in the React and Vue e2e where S2 shows that front
  can drop a fit.
- **Conformance**: no library imports zone.js or the `NgZone` API (D5).
- What S5 fixes gets a spec of its own, in its component's existing suite.

## 8. Docs

- The dock README: a split without `sizes` is fitted once it has rendered, however late the app's layout arrives
  (and D4's reporting rule, if it is in).
- `CLAUDE.md`, beside the headless-core rules: every library is zoneless, and no core or front assumes the
  framework has rendered by a given frame or timer (§3).
- `CHANGELOG.md` [Unreleased]: a "Fixed" entry; D4 under "Changed" if it is in.
- After the release, Mercator reruns its phone e2e on MintPlayer.Spark#862: a step in that repository.

## 9. Questions the spikes answer

The owner left both to the spikes (2026-12-15). Each has a rule, so the spike's result decides it; the answer and
its evidence are recorded here and in the spike's notes.

- **Q1. D4: does the dock report a split it is still fitting without `sizes`?** That changes what `layoutChange`
  carries for a frame or two. **S4 answers it.** D4 is in when S4 shows an app can lose a fit through the echo
  (Mercator's round trip or keep, or a demo's save and restore), and nothing that reads the reported layout breaks
  on a split without `sizes`. It is out when the echo cannot lose a fit once D1–D3 are in, or when a consumer
  depends on the provisional weights; then the README says what the provisional weights are.
- **Q2. Which demos get the late-layout scene and an e2e?** **S2 answers it.** The ng demo always gets both: it is
  Mercator's front, and the zoneless requirement (§3) is checked there. React and Vue get the scene and an e2e
  when S2 shows that front can drop a fit on master; a front S2 shows cannot is covered by the Lit spec (the core
  path) alone.

# PRD — Dock: a tool stack is fitted to its own content (#511); Priority nav: the More panel is never cut off (#512)

Issues: [#511](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/511) ·
[#512](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/512) · Plan:
[dock-refit-priority-nav-menu-511-512-plan.md](./dock-refit-priority-nav-menu-511-512-plan.md) · Spikes:
`docs/prd/spikes/issue-511/`, `docs/prd/spikes/issue-512/` · Status: **Decided with the owner,
2026-12-18 (§8), and implemented. Open: S5, and the owner's checks (plan, M10).**

Three read-only investigators read `master` 67c9eae59: the dock and the splitter, the priority nav and the overlays, and
the earlier decisions with Mercator's code (MintPlayer.Spark, `origin/feat/mercator-command-ui`, cea985fdf). The main
session reproduced both issues in Chromium, Firefox and WebKit and tried the candidate fixes there (S1–S4, S8). Both issues
are real. **Each proposes a fix that turned out not to be enough:**

- #511's two fixes both leave a nested tool stack fitted wrongly, and paint a frame at the old width (S1, S2).
- #512's `position: fixed` puts the panel in the wrong place inside the dock, and the dock cuts it off (S3).

## 1. The problems

**#511.** An app replaces the dock's layout with one without `sizes`. A tool stack with a `size` lands where another
panel stood. The dock fits it to the width of that panel, not to its own, and keeps that as a weight.

**#512.** The priority nav's "More" panel is `position: absolute` in the nav. In a container that clips, such as the
dock's toolbars, nothing of it shows. The owner added two popups with the same weakness: the typeahead's list and the
navbar's dropdown on a wide screen.

## 2. What the code does today

Paths are under `libs/mintplayer-ui-core/`.

### 2.1 The fit (#511)

- The splitter gives a panel that isn't locked an inline `flex: 0 1 auto` and a px size (`splitter/src/splitter.core.ts`,
  `apply`, :176). A panel with `data-size` is locked, and `apply` takes the inline size off. But it runs in the
  splitter's next animation frame: its MutationObserver only schedules one (:427-439).
- The dock measures the stack it fits in a frame too (`dock/src/dock.core.ts`, `fitPending`, :1381). On a new layout it
  asks for that frame before the splitter asks for its own, so it measures first.
- The fronts key the panels of a split by index, so a new layout reuses the pane elements of the old one, with their
  inline sizes.
- S1 measured it. A panel of 59px left tools of 174px at 60px, and a panel of 394px left them at 398px. It happens every
  time, in Lit, React and Vue, in all three engines, on both axes, for a stack that stands first or last, also when the
  number of panels changes. The harness has no Angular front; Mercator, where the issue was found, is Angular.
- **A fixed `size` goes wrong too**, which the issue doesn't mention. A stack of `size: 320` came out at 100px: the inline
  `flex` wins over the sheet's `flex: 0 0 320px` (`splitter.scoped.scss`).
- **Two fits in one layout can go wrong on their own** (S2). `fitPending` fits every split in the same frame. A palette
  that wraps, in a column without weights, is fitted in height while its column still has the width from before, because
  the outer split gets its weights only from its own fit. It came out at 124px for 75px of content, *with* the inline
  size of the palette gone. Mercator's right column has this shape.
- **The screen and the stored layout can differ** (S2). When a front renders the end of a fit after the dock's next frame,
  the dock pushes the weights into a pane that the DOM still shows as locked. The splitter skips it, the dock doesn't push
  again, and for one frame the pane has no size at all. React does this in WebKit, and at times in Chromium. A right fit
  hides it, since the two are then almost equal.

### 2.2 The More panel (#512)

- `.priority-nav-overflow` is `position: absolute; top: 100%; right: 0` (`priority-nav/src/styles/priority-nav.scoped.scss`).
  The dock's tray row, toolbar body and windows are `overflow: hidden`, on purpose (`dock/src/styles/dock.scoped.scss`
  :113, :206, :266).
- **The button bar doesn't escape by `position: fixed`.** Its panel is teleported to `<body>`
  (`button-bar/src/templates/button-bar.view.vue:72`). `.dock` has `contain: layout paint size style`
  (`dock.scoped.scss:30`), so a fixed element inside it is placed against the dock and cut off by it. `placeBeside`
  writes viewport coordinates.
- S3 measured the proposal in a dock 120px from the left and 90px from the top: the panel landed 120px and 92px off, and
  29% of it could be pressed. Mercator's workaround works because it gives the panel no place, only `fixed`.
- **No earlier decision asks for `absolute`.** These do bind a fix:
  - the panel is a disclosure with plain links, not a menu (`bootstrap-sub-elements-458.md:789`,
    `customizable-tool-uis-483.md:279`);
  - without JavaScript a checkbox reveals it through a sibling selector, so it stays in the nav;
  - an item that opens a menu of its own keeps More open (`priority-nav/src/overflow-activation.ts`).
- **The repo already has a pattern for this**: a native `popover` in the top layer, placed by the core (the pickers, the
  datatable's filter panels, the navbar's submenus, the sortable hint).
- **But the top layer paints over every shared overlay** (S3, S4). A dropdown opened from inside the panel is 39%
  reachable, and a modal opened while it is open has the panel painted on top of it. The overlay stack orders by z-index
  (`overlay/src/overlay-stack.ts:105`), which can't reach above a popover.
- **Three more things are wrong in the panel today:**
  - right to left, it hangs from the wrong end (S3: 230px off);
  - when the nav gets room for every item while it is open, an empty box of 160×18px stays, and
    `aria-expanded="true"` stays on a button that is now invisible (S4);
  - a core that detaches while the panel is open releases its dismiss frame but leaves `open: true`
    (`priority-nav.core.ts:269`), so after a re-attach Escape does nothing. This breaks the attach rule of `CLAUDE.md`
    (#498 §10), and `_conformance/reattach.spec.ts` has no row for it.

### 2.3 The typeahead and the navbar (added with Q2)

S9 reproduced both: in a box that clips and in the dock, 0% of the list and 14% of the dropdown can be pressed.

- The typeahead's list is `position: absolute` under its input (`typeahead/src/styles/typeahead.scoped.scss:27`), with a
  cap of 20rem. The core flips it over the input (`trackOpenSide`). Without JavaScript there is no list.
- The navbar's top-level panel is `position: absolute` on a wide screen (`navbar/src/styles/navbar.scoped.scss:145`). Its
  core caps the height when it opens (`fitPanel`, `navbar/src/navbar.ts:225`). On a narrow screen it unfolds inline.
- **The navbar's submenus already are manual popovers**, shown on the `toggle` event and placed by `placePopover`.
- Without JavaScript the navbar's dropdown is a `<details>`, also revealed by `:focus-within`. A submenu unfolds inline in
  its parent panel, which is capped and scrolls (#458 Q14).

## 3. Requirements

- **R1.** A stack being fitted is measured at its own size, wherever it lands and whatever stood there before.
- **R2.** No frame is painted with a fitted stack at the size of the panel before it.
- **R3.** An open More panel can be reached in full, in any container, on any side of the screen, at any length, with and
  without JavaScript. With JavaScript the same goes for the typeahead's list and the navbar's dropdown.
- **R4.** What is opened from the More panel, or over it, is on top of it.
- **R5.** The keyboard and each panel's place in the document stay as they are. A consumer's selectors for the panel keep
  working. Without JavaScript the navbar keeps its inline submenus, its cap with a scroll, and its `:focus-within` reveal.
- **R6.** Every library stays zoneless: nothing assumes that a front has rendered by a frame (`CLAUDE.md`).

## 4. Decisions

### #511

- **D1. The splitter takes its inline size off a panel as soon as the panel is locked.** It does so in its own
  MutationObserver callback, not a frame later, with the code `apply` uses. The splitter wrote the size, so the splitter
  removes it. The callback runs after the render and before the next frame, in every front, so the dock measures the real
  size and no frame paints the old one (S1: right from the first frame, 18 of 18 cases per engine). It covers fixed sizes
  as well. The dock's code doesn't change for this.
- **D2. A split is fitted once every split around it has been given its weights.** `fitPending` skips it until then: the
  dock already records what it pushed into each splitter (`pushed`, `dock.core.ts:1313`). So the outer fit writes its
  weights, the render brings them on screen, and the next frame measures the inner split at the width it keeps. Asking only
  whether the outer stack is still being fitted is not enough, since a front can render the end of that fit later (S2).
- **D3. Weights are pushed only into a split that no longer shows a locked panel.** `pushSplitSizes` waits for the render,
  as it does for a split that shows another layout (#498 D2). Today the splitter skips the locked panel and the dock counts
  the weights as pushed. The render that unlocks the panel wakes the dock, which then pushes before the paint.
- **D4. The fit's 1.2% stays.** A fitted stack lands slightly over its content (174 → 176px, 320 → 324px): the dock
  doesn't count the 3px that the panels slide under each side of a divider, and the splitter does. The error is always on
  the wide side. An exact fit could round below the content and make it wrap.

### #512

- **D5. The hydrated panel is a `popover="manual"`, where it stands now.** Opening calls `showPopover()` and places it with
  `placeBeside(nav, panel, 'bottom', 2, 8, 'end')`, or `'start'` when every item is in it, and `trackBeside` keeps it
  there. So it keeps its alignment to the nav, follows a scroll, flips above a nav at the bottom, and follows the
  direction. The class `priority-nav-overflow-open` stays. In a browser without popovers the panel opens as it does today.
  D12 says what the panel is before hydration.
- **D6. The panel is at most as high as the room on its larger side, and scrolls.** The core measures that room before it
  places the panel (S4: 30 items fit, above or below). It is a custom property that the sheet reads, so a consumer can
  set a lower `max-height`.
- **D7. An overlay opened over a popover joins the top layer.** When `openOverlay` runs while the document has an open
  popover, it makes the body host a manual popover itself and shows it, so it lies above by open order, which is the
  stack's own contract. Without an open popover nothing changes. The host leaves the top layer when the overlay has faded
  out, not when the fade begins, or the panel would jump in front of it (S7). This is shared code, so it also puts a
  dropdown, a tooltip or a modal opened over a picker's popup or a datatable's filter panel on top. Today those can't be
  reached at all (S7: 0%).
- **D8. The panel closes when nothing is left in it.** If the focus was in it, the focus goes to the same item in the
  strip, not to the More button, which is gone.
- **D9. The open state and the popover never disagree.**
  - When the core detaches, it closes: the disposer clears `open`, as #498 L3 asks.
  - The browser closes a popover whose element moves in the document, without an event. The panel's ResizeObserver sees it
    (S6), and the core closes too. In Lit a move detaches the core, which closes it as well, so every front does the same.
- **D10. The typeahead's list is a `popover="manual"` once hydrated,** as wide as its input and placed like D5, with its cap
  of 20rem or the room, whichever is less. The input keeps the focus and every ARIA attribute.
- **D11. The navbar's top-level dropdown is one too, on a wide screen,** shown and placed by the code that does it for the
  submenus. The `<details>` stays the carrier of the open state. On a narrow screen it stays inline, so the attribute goes
  when the bar collapses.
- **D12. Without JavaScript, More is a `<button popovertarget>` and its panel a `popover`,** anchored to the nav by a name
  with an `anchor-scope` (S8). The hidden checkbox and its label go. A panel longer than the room on both sides gets a side
  with at least a third of the screen, and scrolls (S8, part 4).
  - Without anchor positioning the panel keeps the browser's own place, the middle of the screen.
  - Without popovers at all, the panel is always visible under the nav (`@supports not selector(:popover-open)`), so its
    items can still be reached.
  - Once hydrated, the button loses `popovertarget` and the panel becomes the manual popover of D5. The browser closes a
    popover whose type changes. Today hydration closes an open panel as well.
- **D13. Without JavaScript, the navbar's dropdown stays a `<details>`.** On a wide screen its top-level panel becomes
  `position: fixed` and anchored to its trigger (S8). It escapes `overflow: hidden`, but not a parent with containment or a
  transform that clips. Where a browser has no anchor positioning, today's rules stay.
  - As built, for More and for the navbar: the edges are anchored (`top: anchor(bottom)`) rather than a `position-area`,
    since a panel of 30 items ran off the screen with the latter. A long panel goes to a side with at least a third of the
    screen, and scrolls there.

**Rejected**

| Alternative | Why not |
|---|---|
| #511 fix 1: treat an inline size as "not rendered", and retry | Right in the end, but it paints a frame at the old width (S1). The retry also has a budget of ten frames, and the splitter doesn't clean a hidden dock |
| #511 fix 2: the dock removes the inline size before it measures | Also paints that frame, and the dock would edit styles the splitter owns |
| Clear every panel's inline size when one is locked | The others would jump to even shares for a frame, also where they have weights |
| #512's proposal: `position: fixed` in place | 0 to 43% reachable in the dock (S3) |
| The same, corrected for the containing block | In the right place, but still cut off at the dock's edge, so also for a window near it |
| Teleport the panel to `<body>`, as the button bar does | Tab from More skips the panel (S3). It also breaks Mercator's styles and e2e tests, and our own specs, which all look for the panel in the nav |
| Put `[bsDropdown]` on More | It announces a menu or a dialog, and it closes when the focus leaves it, so a menu opened from an item would close it (from the code) |
| The navbar as a button with `popovertarget` | It would escape a dock too, but undoes #458 Q14: no `:focus-within` reveal, no inline submenus, and a phone would need something else |
| Make it the button bar's menu | #483 decided the panel stays a disclosure with links |
| `popover="auto"` | A press in a dropdown opened from the panel lies outside it, and would close it |
| Take `contain` off the dock, or `overflow: hidden` off its trays | Both are there by design, and any other container that clips would still cut the panel off |
| Close More when an overlay opens over it | An item that opens a menu keeps More open on purpose, and Mercator has one there |

## 5. Spikes

| | Question | Status |
|---|---|---|
| S1 | Does #511 reproduce, where, and which fix is right? | done: `spikes/issue-511/S1-which-fix.md` |
| S2 | Is a stack in a nested split fitted right with D1, and do the screen and the stored weights agree? | done, no: D2 and D3 fix both, `spikes/issue-511/S2-two-fits.md` |
| S3 | Where can the More panel open without being cut off? | done: `spikes/issue-512/S3-where-the-panel-goes.md` |
| S4 | What else does the top layer change? | done: `spikes/issue-512/S4-edges-of-the-top-layer.md` |
| S5 | Do D1–D3 fit Mercator's own layouts, with its `sizes` workaround taken out? | open, in a Spark session |
| S6 | Does the panel survive a move of the nav in the dock, in Angular, React and Vue, where the core isn't re-attached? What tells the core? | done: it leaves the top layer, and the ResizeObserver tells: `spikes/issue-512/S6-S7-S9-around-the-popover.md` |
| S7 | D7 on the overlays there are: a dropdown and a tooltip in a datatable filter panel, a modal from a picker. And an overlay that fades out: does it drop behind the panel while it fades? | done: D7 works, and it does drop, so the host stays until the fade is over; same note |
| S8 | Can a panel escape a clipping parent without JavaScript, and what would the navbar lose? | done: `spikes/issue-512/S8-without-javascript.md` |
| S9 | Are the typeahead's list and the navbar's dropdown cut off in a clipping parent and in the dock? | done: yes, 0% and 14% reachable; same note |

S5 doesn't block the work.

## 6. Out of scope

- **A navbar in a parent that clips and has containment or a transform, without JavaScript** (D13). The dock has such
  containment, but there it doesn't come up: without JavaScript a dock shows no pane content at all, since every front
  teleports it into hosts the core makes in the browser.
- **Mercator's clean-up**, in MintPlayer.Spark, after the release:
  - the `.priority-nav-overflow-open` rule (`editor.component.scss:135-142`) **must** go: it sets `position` and `inset`,
    unlayered, so it would override the panel's place;
  - the other `.priority-nav-overflow` rules and the e2e locators keep working;
  - `sizes` in its wide layouts can go, or stay if Mercator wants those widths. A column that holds a nested split gets no
    fitted width of its own, since only stacks are fitted (`dock/src/core/constraints.ts:102`).

## 7. Tests and docs

Tests come first, as in #492–#509: written before the fix and recorded red by one targeted run.

- **Lit `mp-splitter.spec.ts`**: a panel that becomes locked has no inline size before the next frame (frames held), for
  `auto` and for a number; a panel that isn't locked keeps its own.
- **Lit `mp-dock-manager.spec.ts`**, beside the #498 describe:
  - a weighted layout replaced by one without weights, the stack narrower and wider than the panel before it;
  - a nested split is measured only once the outer weights are in;
  - D3, with the front's render held back (`holdRender`): what the split shows is what the layout stores.

  The stubs there return a fixed width and ignore the inline one, which hides this bug. They must return
  `style.width` when it is set.
- **ui-core `priority-nav.core.spec.ts` and `.aria.spec.ts`**: the server's `popovertarget` and the hydrated `popover`; D8 with the focus; D9's detach;
  and a row in `_conformance/reattach.spec.ts`.
- **ui-core overlay specs**: `openOverlay` with and without an open popover, and `close()`. jsdom has no `showPopover`, so
  the specs stub it, and the core must work without it.
- **e2e in the ng demo** (Chromium, Firefox):
  - `dock-late-layout.spec.ts`: a button that replaces a weighted layout, and the fitted stack against its content. The
    nested case counts the frames at an in-between height. **More than one goes back to the owner (Q5)**;
  - a priority nav in a toolbar of the dock demo: all of the panel can be pressed, Tab goes into it, a dropdown opened
    from it is on top, and it flips in the bottom tray;
  - a typeahead and a navbar in a box that clips;
  - without JavaScript: two priority navs on a page, each in a box that clips, and `navbar-nojs.spec.ts`, which keeps its
    tests and gets one for a navbar in a box that clips.

  The React demo gets the #511 test as well, since React renders in a later task (#498 S2).
- **ui-core typeahead and navbar specs**: the attribute per state (closed, open, narrow), the cap, a re-attach while open.
- **Docs**: the priority nav README (where the panel opens, its cap, how to style it, what happens without JavaScript), the dock README at :45 and :280,
  the doc comment of `overlay-stack.ts` on D7, `CHANGELOG.md` under Fixed, with the note for anyone who positions
  `.priority-nav-overflow-open` themselves.

## 8. The owner's decisions (2026-12-18)

| | Question | Decision |
|---|---|---|
| Q1 | Where does the open More panel live? | In the nav, as a native popover. The shared overlay stack changes with it (D5, D7) |
| Q2 | The typeahead and the navbar's dropdown can be cut off too. Fix them here? | Yes, both, in this pull request (D10, D11). The main session had recommended an issue |
| Q3 | Should More and the navbar also escape without JavaScript? | Yes (D12, D13). The main session had recommended to leave it |
| Q4 | How does the navbar do that? | It keeps `<details>` and everything it does today (D13) |
| Q5 | Is one frame at an in-between height fine in a nested fit (S2: 123px, then 75px)? | Yes: tried in the demo, and the owner barely notices it. The e2e counts the frames |

**Q5, measured on what was built** (the Angular demo, "A layout that replaces another", 4 runs each in Chromium and Firefox):
the nested palette is painted at 142px once and then at 72px, or at 72px at once. Never more than one frame in between. The
owner looked at it in the demo on 2026-12-18 and accepts it. The `dock-task` e2e fails at two, in all three demos.

**The owner's check, 2026-12-18:** works in small and wide windows, with JavaScript and without it.

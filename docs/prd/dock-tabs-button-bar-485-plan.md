# Plan: close buttons on document tabs, caption presses, and five button bar and dock gaps (#485, #486, #487)

PRD: [dock-tabs-button-bar-485.md](./dock-tabs-button-bar-485.md)

Status: **Accepted, 2026-12-12. The investigations, spikes S1–S5 and M0 are done, and M1's unit specs are written and
red. Next: the open spikes, then M2.**

Branch `fix/485-486-487-dock-tabs-button-bar`, from `master` f94aa76e2. One pull request for the three issues.

- **Tests first.** The unit specs exist and their red run is recorded (PRD §8). A milestone is done when its specs are
  green.
- In between: read the code and type-check. The full sweep runs **once**, in M8. Push once, at the end of M8.
- A commit part-way may be red: the pull request is squashed.

| Milestone | Scope | Needs |
|---|---|---|
| S1–S5 | Spikes, done | – |
| S1b, S2b, S5b | Spikes, open | – |
| M0 | The owner's answers (PRD §7), done | – |
| M1 | Specs, red (unit mostly done, e2e open) | M0 |
| M2 | Dock: ×, Delete, middle click, the last used tab, focus (D1, D2) | S1b |
| M3 | Dock: caption presses (D3), Back and Forward (D10) | S5b, M2 |
| M4 | Button bar: the keys and `note` (D6, D7) | – |
| M5 | Engine and button bar: the ghost (D8) | – |
| M6 | Engine and dock: the hold, and the pane that stays (D4, D5) | S2b, M2 |
| M7 | Auto-sized windows (D9), demos, docs | – |
| M8 | One sweep, one push, the pull request | all |

## Spikes

### Done (notes in `docs/prd/spikes/issue-485/`)

| Spike | Question | Answer |
|---|---|---|
| S1 | Which markup may a tab's × have? | `aria-owns`, with the × outside the `tablist`. axe rejects both shapes the issue suggests |
| S2 | Can a drag go on after its target pane comes forward? | Yes from a third window, with no other change. No from the same window: the drag ends |
| S3 | Does a cloned button look right in the ghost? | Yes, once its drag marker is removed |
| S4 | Does an auto-sized window stay off the screen? | No. One frame only |
| S5 | What does a caption press send? | A normal `click`; nothing for a pane that may not move |

`harness.mjs` in that folder serves the real Lit dock and button bar from source within seconds. The open spikes can use
it as well. The browser of the `playwright_node` tools has a window, so keep the real mouse still during a drag probe.

### S1b: do browsers and screen readers follow `aria-owns`?
- **Why:** axe only checks the rules. The tabs are in the DOM after an empty `tablist`, and each has a button behind it.
- **Measure:**
  - Chromium's accessibility tree (CDP `Accessibility.getFullAXTree`): are the tabs children of the `tablist`, with
    the right position and count?
  - The same in Firefox's accessibility inspector.
- **The build doesn't wait for a screen reader.** The trees decide whether M2 starts. The owner checks NVDA, and
  VoiceOver on a phone if there is one, in M8: "tab, 1 of 3, selected", and the × can be reached.
- **If it fails:** the `tablist` stays on the strip and holds only tabs. The active tab's × then stands after it, as
  one button at the end of the strip. That is a new question for the owner, because background tabs lose their ×.

### S2b: the pane a drag started in
- **Why:** D4 rests on one front and one browser. The captured element becomes hidden, and browsers differ in what
  they do then.
- **Build:** a scratch patch in `seatPaneHosts` that hides the host instead of parking it, while it holds
  `[data-sortable-dragging]`.
- **Measure,** for bars in two tabs of one stack:
  - mouse in Chromium, Firefox and WebKit, in the four fronts;
  - touch in Chromium, through CDP `Input.dispatchTouchEvent`;
  - does the drop arrive, does the focus follow the button, and does the first pane's content keep its state?
  - how the dock learns that the drag ended, also after Escape and `pointercancel`: an attribute observer on the item,
    or an event from the engine.
- **If the captured element can't be hidden:** the engine captures on the document's root element instead of the item.

### S5b: the floating window's title, and Space in Firefox
- **Why:** `beginFloatingDrag` takes the pointer on `pointerdown`, with no threshold. The click may land on another
  element, as it does for a toolbar window (`captionPress`).
- **Measure:** which element gets the `click` after a press without movement, in three browsers; and whether Space on a
  caption also sends a `click` in Firefox, which would report twice.

## Milestones

### M0: the owner's answers (done, 2026-12-12)
- Fifteen questions, one at a time (PRD §7). Two answers differ from the recommendation: the last used tab follows a
  closed one (Q3), and Delete works on a group's name (Q10). The owner added Back and Forward (Q13).

### M1: specs, red
- **Done:** 31 red unit tests, with their messages (PRD §8).
- **Open:** the unit tests listed under "Still to write", and the e2e specs. The e2e specs need the demo changes of M7,
  so those demo parts move forward to here.
- Each new test is run once on its own and fails on the missing behaviour.

### M2: the dock's tabs (D1, D2)
- `dock/src/dock-layout.ts`: `DockStackNode.recent`.
- `dock/src/core/layout-tree.ts`: one function that makes a pane active and moves it to the front of `recent`, used
  wherever `activePane` is written today (PRD F9). `removePaneFromStack` follows `recent`, then the neighbour.
- `dock/src/core/snapshot.ts`: normalize cleans `recent`.
- `dock/src/dock.ts`: `stackView` returns the `tablist` bag with `aria-owns`, an item bag per tab, and a close bag.
- `templates/dock-node.view.vue`: the markup of D1. Then `compile-components`.
- `dock/src/dock.core.ts`:
  - `onClick`, `auxclick`, and Delete in the tab's keydown, all through `closePanes`;
  - the focus after a close: the active tab of the same stack;
  - `paneActivated` after `panesClosed`, for the pane that came forward;
  - **everything that assumes a tab's parent is the strip:** `onTabKeyDown` (`tab.parentElement.children`), the header
    drop index, the placeholder's width, and the touch scroll of the strip.
- `dock.scoped.scss`: the tab's frame moves to `.dock-tab-item`; the ×, its focus ring and its place in the
  reduced-motion list; logical properties for right-to-left.

### M3: caption presses, Back and Forward (D3, D10)
- `stackView` and `floatingView`: the title's `disabled` and its name.
- `dock.core.ts`: `paneActivated` from a caption's click, from a floating tool window's title, and from Enter and Space.
- New `dock/src/core/trail.ts`: the trail as pure functions (add a step, back, forward, skip what isn't open), with its
  own spec. `dock.core.ts` feeds it from `paneActivated` and from a new `layout` input that changes one stack's front.
- `dock.component.ts`: `goBack` and `goForward` under `methods`, the `historyChange` output, and the documentation of
  `paneActivated`.

### M4: the keys and the note (D6, D7)
- `button-bar.core.ts`: `removeButton`, used by the menu and by `onKeyDown`; the same for "Remove group" with its
  question.
- `types.ts`, `view.ts`, the template and the sheet: `note`.
- `messages.ts`: the default `instructions`.

### M5: the ghost (D8)
- `preview.ts` takes a node or a text; `SortableListOptions.ghost`; the bar's clone; the ghost's sheet.

### M6: the hold (D4, D5)
- `ui-core/drag`: the marker, the event's name, the hold time and the dragging attribute. `sortable` re-exports the
  last one, so its own API stays the same.
- `sortable-list.ts`: the clock, the event, and measuring again a frame later.
- `dock.core.ts`: the listener, the marker on the tabs, and the pane that stays.

### M7: auto-sized windows, demos and docs (D9, PRD §9)
- `dock.core.ts`: measure an unmeasured window before its first paint.
- The demo pages and READMEs of PRD §9, and the pointer in the #474 PRD.

### M8: one sweep, one push, the pull request
- **Local sweep:**
  - `compile-components-check`, and the Lit `cem` target with `--skip-nx-cache`;
  - the four libraries' builds;
  - unit tests of `mintplayer-ui-core` and the four fronts;
  - the dock, button bar and sortable e2e specs in the three demos, each in its suite's own browsers, and the axe suites'
    dock page.
- **The owner checks** a real phone (the hold over a tab, the ×) and NVDA (S1b).
- **Push once,** then open the pull request against `master`. It closes the three issues.

## Risks

| Risk | What limits it |
|---|---|
| A screen reader ignores `aria-owns` | S1b checks the browsers' trees before M2, and has a fallback. NVDA is only checked in M8, so a failure there means changing M2's markup late |
| An app's own layout write is taken for a step, or the dock's own write-back is | The trail compares with the last layout the dock published, and one test covers each case |
| Hiding the captured element ends the drag in some browser | S2b runs before M6, and has a fallback. The case from a third window doesn't depend on it |
| A consumer's CSS depends on the old strip | Listed as breaking (PRD §6). No Mercator style or script uses `.dock-stack__strip` or `.dock-tab` (searched 2026-12-12) |
| The header drop index is wrong with the new wrapper: `headerIndexAt` reads the strip's direct children | jsdom can't show it, and no e2e spec was found that reorders tabs. M1 adds one |

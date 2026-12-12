# PRD: close buttons on document tabs, caption presses, and five button bar and dock gaps (#485, #486, #487)

Issues: [#485](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/485) ·
[#486](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/486) ·
[#487](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/487) · Plan:
[dock-tabs-button-bar-485-plan.md](./dock-tabs-button-bar-485-plan.md) · Spikes: `docs/prd/spikes/issue-485/` ·
Status: **Draft, 2026-12-12. §7 holds the owner's questions. Nothing is built; the unit specs are written and red (§8).**

- One pull request for the three issues.
- Three read-only investigations read `master` f94aa76e2. The main session checked their key facts against the source
  and measured the rest in a browser (S1–S5).

## 1. The problem

Mercator (MintPlayer.Spark) uses the dock and the button bar of #474 and #483. Seven things are missing or wrong there.

| # | Gap | Where |
|---|---|---|
| G1 | A closable document's tab has no × (#487) | dock |
| G2 | A press on a pane's caption isn't reported (#486) | dock |
| G3 | A button drag can't reach a pane in the background (#485.1) | sortable engine, dock |
| G4 | Delete and Backspace do nothing on a button in customize mode (#485.2) | button bar |
| G5 | "Add a command" doesn't show where a command already stands (#485.3) | button bar |
| G6 | The ghost of an icon button shows "C…" (#485.4) | sortable engine, button bar |
| G7 | `reconcileDockLayout` stores an auto-sized window at the viewport's width minus 48 (#485.5) | dock |

## 2. What the code does today (read at `master` f94aa76e2)

Paths are relative to `libs/mintplayer-ui-core`.

### 2.1 What the issues say, checked

All seven gaps exist. Four claims need a correction:

- **#487, "the × has to be its sibling, or the tab has to become another element".** Neither works. axe reports a
  critical violation for a sibling inside the `tablist`, and a serious one for a button inside a `div role="tab"`
  (S1). D1 uses a third shape.
- **#485.5, "only a strip of the window is visible".** That is true of the layout data, not of the screen. The dock
  measures the window and draws it inside. Only the first painted frame shows the strip (S4).
- **#485.1 leaves out the more natural case.** The issue drags from a third window. A drag between two tabs of the
  **same** window fails for another reason: bringing the second pane forward ends the drag (S2).
- **#486, the workaround.** A `click` listener on the dock also misses a pane with `movable: false`. Its caption is a
  `disabled` button, which sends no click at all (S5).

### 2.2 Findings the issues did not have

- **F1. #487 reverses a decision.** #474 D7 and Q3 say "no × on document tabs", because Mercator's only document then
  was a drawing that had to stay open. That reason is gone: Mercator now has several documents.
- **F2. Closing the active tab activates the first tab of the strip,** not its neighbour: `stack.activePane =
  stack.panes[0]` (`dock/src/core/layout-tree.ts:281`). A tool caption's × has this today.
- **F3. After a close the focus goes to the first control of the whole dock** (`restoreFocus`, `dock.core.ts:2433`),
  not to the stack the pane was in.
- **F4. The close path is ready for one pane.** `closePanes([pane])` (`dock.core.ts:1103`) remembers the place,
  announces, and emits `panesClosed`. The caption's × already calls it for the active pane only.
- **F5. The engine knows what is under the pointer, the dock doesn't.** The engine captures the pointer on the dragged
  item, so a tab gets no pointer event during the drag (S2). The engine itself calls `elementFromPoint` on each move.
- **F6. The ghost is always text.** `ghost.textContent = label` (`sortable/src/engine/preview.ts:71`) in a box of the
  pressed element's size. Nothing of the element itself reaches the ghost, so this affects all four fronts, with or
  without an icon template. A narrow item of a plain `sortable-list` has it too.
- **F7. Removing a button needs an open menu today.** `case 'remove-button'` (`button-bar.core.ts:540`) reads the
  position from the menu's state. Its change, announcement and focus can be reused as they are.

## 3. Goals and non-goals

**Goals:** G1–G7 in all four fronts, by pointer, touch and keyboard, with the ARIA rules of CLAUDE.md.

**Will not have:**
- a cancellable close (`paneClosing`), still #474 Q1;
- a hold that opens other things (the tab control, the accordion, the file manager's folders). D5's marker and event
  make that possible later;
- a × on the tabs of a tool stack: its caption has one.

## 4. Design

### D1. A × on each closable document tab (G1)

- **Which tabs.** Each pane with `closable` not `false`, in a stack without the tool look. That includes a stack that
  mixes documents and tools, because it has no caption. A tool stack keeps its caption's ×.
- **Markup,** in `dock-node.view.vue` (S1, variant C2):

  ```html
  <div class="dock-stack__strip">
    <div class="dock-stack__tablist" role="tablist" aria-owns="tab-1 tab-2"></div>
    <div class="dock-tab-item">
      <button class="dock-tab" role="tab" …>One</button>
      <button class="dock-tab__close" aria-label="Close One" title="Close One" data-pane="one">×</button>
    </div>
    …
  </div>
  ```

  - Every strip gets this shape, also without a ×, so that there is one structure to style and test.
  - The `tablist` must not be `display: none`, or its role is lost. It takes no room.
  - The ids in `aria-owns` are the tabs' own (`dockTabId`), so the server and the client agree.
- **Always visible,** dimmed on a background tab. A × that appears on hover doesn't exist on touch.
- **Tab order:** the active tab and its × are in it (`tabindex="0"`). The others have `-1`, as the tabs do.
- **Target size:** at least 24 × 24 px (WCAG 2.5.8).
- **Server render:** the × is `disabled` until the dock is live, as the tabs and the caption's × are (Tier 2).
- **A press on the × starts no drag:** `.dock-tab__close` joins the early return in `onPointerDown`.
- **A middle click** (`auxclick`, button 1) on a closable tab closes it. The browser's autoscroll on that press is
  prevented.

Not chosen:
- **An `aria-hidden` × in or beside the tab:** axe accepts it, but a screen reader on a touch screen then has no way
  to close. It has no Delete key.
- **One × at the end of the strip, for the active tab:** simple and accessible, but it isn't what #487 asks, and a
  background document takes two presses.
- **An option to turn the × on:** `closable` already says it (`false`: "no × closes it"). A second option would mean a
  closable pane that can't be closed.

### D2. Delete closes the focused tab, and the neighbour follows (G1, F2, F3)

- **`Delete` on a focused closable tab** closes it, as the ARIA tabs pattern allows. It works on tool tabs too. A pane
  that may not close ignores it. Not in move mode, and not with a modifier or a repeated key.
- **The next tab becomes active,** or the previous one after the last. `removePaneFromStack` decides this, so it also
  applies to a tool caption's × and to a tab dragged out of its stack.
- **The focus goes to the active tab of the same stack.** When the stack is gone, today's fallback applies.
- `paneActivated` does not fire for the neighbour: it reports what the user pressed. `panesClosed` and the layout say
  the rest.

### D3. `paneActivated` for a caption too (G2)

- **`paneActivated` fires for a press on a pane's caption** that didn't become a drag, as it does for a tab. Its
  documentation becomes "The user pressed a pane's tab or caption".
- **Also for the title of a floating tool window,** which is that pane's caption (#474 D8). S5b checks how that press
  arrives, because it starts the window drag at once.
- **Also from the keyboard:** Enter or Space on a caption reports the pane and then starts move mode, as today. Every
  pointer gesture needs a keyboard equivalent.
- **A pane that may not move** gets an enabled title, because the press now does something. Its accessible name is the
  pane's title instead of "Move pane: …". Enter and Space then only report. Before hydration it stays `disabled`.
- No layout changes, so no `layoutChange`.

Not chosen: **an event of its own.** A click on a tab that is already active fires `paneActivated` today, so listeners
must already handle a pane that was in front. Nothing in the demos or the libraries listens to it.

### D4. The pane a drag started in stays until the drag ends (G3)

- While a pane's content holds the dragged item, `seatPaneHosts` hides its host in place instead of moving it to
  `.dock-parking`. It is parked when the drag ends, however it ends.
- The dock recognises the item by `data-sortable-dragging`. That constant moves to `ui-core/drag`, so the dock doesn't
  import the sortable engine (invariant 4).
- S2b proves this in the four fronts and on touch before it is built.

### D5. A drag held over a tab brings its pane forward (G3)

- **The target marks itself** with `data-mp-drag-hold`. The dock puts it on each tab's wrapper.
- **The engine tells it.** When a pointer drag rests on the same marked element for 500 ms, the engine dispatches a
  bubbling `mp-drag-hold` event on it, once per stay. Moving on, dropping or cancelling stops the clock.
- **The dock listens on its root** and activates that tab's pane, unless it is in front already. `paneActivated` and
  `layoutChange` follow, as for a click.
- The engine then measures its lists again on the next frame, because the page has changed under the drag.
- Both names live in `ui-core/drag`. Neither the engine nor the dock imports the other.
- It works for a button and for a group dragged by its header, since both use the same engine.
- **After a cancelled drag the pane stays in front.** Putting it back would move the page under the user again.
- **Keyboard:** "Move to…" already reaches bars in the background.

Not chosen:
- **The dock watching the pointer itself:** a second hit test on each move, and it has to know the engine's marker and
  which drags count.
- **A registry of hold targets:** a shared module with state, for one user.

### D6. Delete and Backspace in customize mode (G4)

- On a focused button both keys do what "Remove" in its menu does: the same `button-remove`, the same announcement,
  and focus on the next button, else the previous one, else the group's "Add a command".
- `removeButton(group, button)` becomes the one path for the menu and the keys (F7).
- **Nothing happens** on a group's name, on the bar's other controls, during a keyboard move, with a modifier, or for a
  repeated key. Holding the key would otherwise empty the group.
- `messages.instructions` gains "Delete removes it." An app with its own `instructions` adds that itself; the README
  says so.

### D7. `note`: where a command already stands (G5)

- `ButtonBarCommand` gains `note?: string | null`: "Text beside the label in the 'Add a command' picker, such as where
  the command already stands".
- The picker shows it after the label, in a muted style. It is part of the option's accessible name: "Copy In Draw".
- The filter doesn't search it. Typing "draw" should find the commands about drawing, not everything that stands in
  Draw.
- It shows in the picker only, not on the buttons or in "More".

Not chosen: a function input (a second way to describe a command), and a slot (four ways to render one line of text).

### D8. The ghost shows the button (G6)

- `SortableListOptions` gains `ghost?: (element: HTMLElement) => Node | null`. Without it, or with `null`, the ghost
  stays text.
- The button bar passes a clone of the pressed button, without its ids, its `data-bb-*` and `data-sortable-*`
  attributes, `aria-describedby` and `tabindex` (S3). The ghost is `aria-hidden` already; the clone is also `inert`.
- The ghost drops its own border and padding around such a node.
- A group keeps its name as its ghost: its box is wide, and a clone of all its buttons would cover the target.

Not chosen: **cloning every sortable item.** A consumer's item may hold a form field, a video or a custom element, and
a clone of a custom element starts up a second time.

### D9. An auto-sized window: no new option (G7)

- **Nothing changes in what `reconcileDockLayout` returns.** It can't know the width, and the dock draws the window
  inside once it has measured it (S4).
- **The first frame is fixed:** a window that was never measured is measured before that frame is painted.
- **The documentation says it:** `left` and `top` of an auto-sized window are where it wants to stand, and the dock
  keeps it on the screen. The app need not clamp it.
- An e2e test pins it: a window reconciled for a smaller viewport is fully visible.

Not chosen:
- **An expected width in the pane's options:** it repeats in the app what the dock measures, and it is wrong whenever
  the content changes.
- **Writing the measured place back:** a layout change the user didn't make. The floating-bounds PRD forbids it ("keep
  intent, derive render").

## 5. Accessibility

| What | Role and name | Keyboard | State |
|---|---|---|---|
| A tab's × | `button`, "Close {title}" (`labels.close`) | In the tab order for the active tab; Delete on any closable tab | `disabled` until live |
| The tabs | `tab`, owned by the `tablist` through `aria-owns` | As today, plus Delete | As today |
| A caption that may not move | `button`, named by its title | Enter and Space report the press | `disabled` until live |
| A catalog option | `option`, "{label} {note}" | As today | As today |
| The ghost | `aria-hidden`, `inert` | – | – |

A close is announced once ("Closed One."), through the dock's live region, as today.

## 6. Breaking and visible changes

- **Every closable document tab gets a ×.** An app that doesn't want it sets `closable: false`.
- **The strip's markup changes.** `.dock-stack__strip` has no role any more, and a tab's parent is `.dock-tab-item`. A
  rule such as `.dock-stack__strip > .dock-tab` no longer matches.
- **Closing the active tab activates its neighbour,** not the first tab.
- **`paneActivated` fires for captions.**
- **A caption that may not move is no longer `disabled`.**

## 7. Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| Q1 | A × on every closable document tab by default? It reverses #474 Q3 | **Yes.** `closable` already documents it, and #487 expects it |
| Q2 | The × always visible, or only on the active tab and on hover? | **Always,** dimmed in the background. Hover doesn't exist on touch |
| Q3 | Middle click closes a tab? | **Yes.** It is what browsers and VS Code do |
| Q4 | The neighbour becomes active after a close, also for tool stacks and for a tab dragged away? | **Yes.** One rule for every way a pane leaves |
| Q5 | `paneActivated` for captions, or an event of its own? And from Enter and Space too? | **`paneActivated`,** also from the keyboard |
| Q6 | Delete on a group's name: nothing, or the "Remove group" question? | **Nothing.** A press meant for a button would otherwise start removing a whole group |
| Q7 | The catalog text as a `note` field on the command, not searched by the filter? | **Yes** |
| Q8 | After a cancelled drag, does the pane that came forward stay? | **Yes** |
| Q9 | #485.5 without a new option, with only the first frame fixed? | **Yes.** Mercator can then drop its own clamp, once that is checked in the real app |

## 8. Tests

**Unit, written and run on 2026-12-12 against the unchanged code: 17 red.** Each fails on the missing behaviour, not on
a selector or a timeout. All other tests in those files pass.

| Gap | Spec | Red tests | Fails with |
|---|---|---|---|
| G1 | `web-components/dock/src/mp-dock-manager.aria.spec.ts` | 3: a named × per closable document; the × outside the `tablist`; the tab order | no × buttons |
| G1 | `web-components/dock/src/mp-dock-manager.spec.ts` | 3: the × closes that pane only; Delete closes and moves the focus; middle click | no ×; no `panesClosed` |
| G1 | `ui-core/dock/src/core/layout-tree.spec.ts` | 1: the neighbour becomes active | `'a'` instead of `'c'` |
| G2 | `web-components/dock/src/mp-dock-manager.spec.ts` | 2: a caption press; the same with `movable: false` | no `paneActivated` |
| G3 | `ui-core/sortable/src/engine/sortable-list.spec.ts` | 1: one event after 500 ms | no event |
| G3 | `web-components/dock/src/mp-dock-manager.spec.ts` | 1: the dock brings the pane forward | no marker on the tab |
| G4 | `ui-core/button-bar/src/button-bar.core.spec.ts` | 4: Delete; Backspace; the focus; a held key | no change reported |
| G5 | `web-components/button-bar/src/mp-button-bar.spec.ts` (new) | 1: the note in the option's name | `'Copy'` instead of `'Copy In Draw'` |
| G6 | `web-components/button-bar/src/mp-button-bar.spec.ts` (new) | 1: the icon in the ghost, without ids or markers | no icon in the ghost |

Two more are green already and must stay green: Delete on a group's name does nothing, and a hold target hears nothing
when the drag moves on, ends or is cancelled.

**Still to write (plan M1):**
- Unit: Enter and Space on a caption; Delete in move mode and during a keyboard move; `disabled` before hydration; the
  focus when a stack's last pane closes; the ghost without the option.
- e2e, in the three demos: a hold over a background tab, from a third window and from the same window; the same by
  touch in Chromium; a tab reordered in its strip; the ghost's content fits its box; a caption drag reports nothing; an auto-sized window after a
  reconcile is fully visible, in the first frame too; axe on the dock page with × buttons.

G7 has no red unit test: jsdom has no layout, and the layout data doesn't change.

## 9. Demos and documentation

- **Dock page (all three demos):** closable documents with their ×, one with `closable: false`, and Delete and middle
  click in the keymap.
- **Button bar page:** two connected bars in tabs of one window and a third beside them; `note` in the catalog; Delete
  in the keymap.
- **READMEs:** `dock` (the ×, the keys, `paneActivated`, auto-sized windows after a reconcile), `button-bar` (`note`,
  the keys, `instructions`), `sortable` (`ghost`, the hold event), `drag` (the two names).
- **`dock-toolbars-tool-windows-474.md`:** D7 and Q3 get a line that points here.

## 10. After the release (MintPlayer.Spark)

Mercator can drop its `click` listener for captions and its "close" menu entry if it wants to, set `note`, and remove
`inside()` after checking one auto-sized window on a smaller screen. That is work in that repository, not in this pull
request.

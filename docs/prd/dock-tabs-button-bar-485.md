# PRD: close buttons on document tabs, caption presses, and five button bar and dock gaps (#485, #486, #487)

Issues: [#485](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/485) ·
[#486](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/486) ·
[#487](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/487) · Plan:
[dock-tabs-button-bar-485-plan.md](./dock-tabs-button-bar-485-plan.md) · Spikes: `docs/prd/spikes/issue-485/` ·
Status: **Accepted, 2026-12-12: the owner answered fifteen questions (§7). G1–G8 are built. Not checked yet: a screen
reader and a real phone.**

- One pull request for the three issues, and for Back and Forward (G8), which the owner added while answering.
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
| G8 | No way back to the pane the user was in before (the owner, 2026-12-12) | dock |

## 2. What the code does today (read at `master` f94aa76e2)

Paths are relative to `libs/mintplayer-ui-core`.

### 2.1 What the issues say, checked

All seven gaps exist. Four claims need a correction:

- **#487, "the × has to be its sibling, or the tab has to become another element".** Neither works. axe reports a
  critical violation for a sibling inside the `tablist`, and a serious one for a button inside a `div role="tab"`
  (S1). D1 uses a third shape.
- **#485.5, "only a strip of the window is visible".** That is true of the layout data, not of the screen. The dock
  measures the window and draws it inside. The strip can be seen for one frame at most, and only in some fronts (S4).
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

- **F8. Mercator's active layout hangs on `paneActivated`.** Its handler calls `openLayout(...)` with the pane's layout
  (`editor.component.ts:402`). Its `panesClosed` handler only looks at the Customize window (`:444`). So a tab that
  comes forward after a close has to be reported (D2).
- **F9. The active pane of a stack is written in a dozen places** in `dock.core.ts` and `closing.ts`. `recent` (D2) and
  the trail (D10) need one.

## 3. Goals and non-goals

**Goals:** G1–G8 in all four fronts, by pointer, touch and keyboard, with the ARIA rules of CLAUDE.md.

**Will not have:**
- "Reopen closed tab", or any other undo for a close. The dock remembers where a pane stood; the app offers reopening;
- keys for Back and Forward (D10);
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

Not chosen:
- **An `aria-hidden` × in or beside the tab:** axe accepts it, but a screen reader on a touch screen then has no way
  to close. It has no Delete key.
- **One × at the end of the strip, for the active tab:** simple and accessible, but it isn't what #487 asks, and a
  background document takes two presses.
- **An option to turn the × on:** `closable` already says it (`false`: "no × closes it"). A second option would mean a
  closable pane that can't be closed.

### D2. Delete and middle click close a tab, and the last used one follows (G1, F2, F3, F8)

- **`Delete` on a focused closable tab** closes it, as the ARIA tabs pattern allows. Not in move mode, not with a
  modifier or a repeated key, and not when the app has already handled the key (`defaultPrevented`): Mercator's own
  Delete erases the selected shapes, and one press must not do both.
- **A middle click** (`auxclick`, button 1) closes it too. The browser's autoscroll on that press is prevented.
- **Both work on every closable tab,** also on a tool stack's tabs, which have no × of their own. A pane that may not
  close ignores them.
- **The most recently used tab of the stack becomes active.**
  - `DockStackNode` gains `recent?: string[]`: the stack's panes, newest first, the active one included. Each
    activation moves its pane to the front.
  - It is part of the layout, so it survives a reload, and `closeDockPane` called by the app follows the same rule.
  - **Without it** (an older saved layout, or a stack the app built) the next tab becomes active, or the previous one
    after the last.
  - A name the stack no longer holds is skipped, and `normalizeDockSnapshot` removes it.
  - `removePaneFromStack` applies the rule, so it holds for a tool caption's × and a tab dragged out of its stack too.
- **The close is reported in two steps:** `panesClosed`, then `paneActivated` for the pane that came forward. Closing a
  tab in the background emits `panesClosed` only. So does closing the last pane of a stack: with two layouts side by
  side nothing comes forward, and the README says that an app handles `panesClosed` for that case.
- **The focus goes to the active tab of the same stack.** When the stack is gone, today's fallback applies.

Not chosen:
- **The neighbour as the only rule:** simpler, but "open, look, close" then doesn't bring the user back.
- **The history in the dock's memory:** a close from the app's menu would then bring forward another tab than the ×.

### D3. `paneActivated` for a caption too (G2)

- **`paneActivated` fires for a press on a pane's caption** that didn't become a drag, as it does for a tab. Its
  documentation becomes "The user made this pane the active one: by its tab or caption, by closing the tab in front of
  it, or by going back or forward". A press on the pane's content is still not reported.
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
- **On a group's name** both keys do what "Remove group" in its menu does. An empty group goes at once. A group with
  buttons asks first, with the focus on Cancel.
- **Nothing happens** on the bar's other controls, during a keyboard move, with a modifier, or for a repeated key.
  Holding the key would otherwise empty the bar.
- `messages.instructions` gains "Delete removes it." An app with its own `instructions` adds that itself; the README
  says so.

### D7. `note`: where a command already stands (G5)

- `ButtonBarCommand` gains `note?: string | null`: "Text beside the label in the 'Add a command' picker, such as where
  the command already stands".
- The picker shows it after the label, in a muted style. It is part of the option's accessible name: "Copy In Draw".
- The filter doesn't search it. Typing "draw" should find the commands about drawing, not everything that stands in
  Draw.
- It shows in the picker only, not on the buttons or in "More".
- It is the app's text, so it goes stale after a change. The README says to build the commands again after each
  `customizeChange`, for every connected bar.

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
- **The first frame is fixed, in the sheet.** A window whose size isn't known yet is marked `data-measuring`. The dock
  gives it the host's size, and `translate`, whose percentages are the window's own size, keeps it inside.
  - Measuring sooner is not enough. The measured size comes back through the front's own rendering, and Angular and
    React do that a task later. The browser may paint in between: 115 px outside the dock (S4).
  - Only until the size is known: a translated window is also the containing block of fixed content in it.
  - A measured size belongs to the panes it was measured with. Sizes are kept by a window's place in the list, so a new
    layout would otherwise clamp its window by the size of the one before it.
  - The server's HTML has no host size, so before hydration such a window stands at its stored place, as before.
- **The documentation says it:** `left` and `top` of an auto-sized window are where it wants to stand, and the dock
  keeps it on the screen. The app need not clamp it.
- An e2e test pins it: a window that a layout puts past the edge is never painted outside the dock.

Not chosen:
- **An expected width in the pane's options:** it repeats in the app what the dock measures, and it is wrong whenever
  the content changes.
- **Writing the measured place back:** a layout change the user didn't make. The floating-bounds PRD forbids it ("keep
  intent, derive render").

### D10. Back and Forward (G8)

- **The dock keeps a trail** of the panes the user was in, over all stacks, with a place in it. It lives in memory and
  is gone after a reload. It is not `recent`: a trail has every step in order, also the same pane twice.
- **What is a step:**
  - everything that fires `paneActivated`, except Back and Forward themselves;
  - a new `layout` from the app that changes the front pane of exactly **one** stack. A layout that changes several, such
    as a reset or a loaded one, adds no step;
  - a walk along the tabs with the arrow keys is one step: the tab where it stops.
- **The first step also records where the user was,** so Back can return there. The dock only knows that for a switch
  between tabs: the pane that was in front. When the first step is a press on a caption, Back leads nowhere yet.
- **`goBack()` and `goForward()`** bring the pane to the front of its stack, raise its window if it floats, and fire
  `layoutChange` and `paneActivated`. At the end of the trail they do nothing.
- **A React front has no methods,** by design (the compiler's README). So `dockGoBack(dock)` and `dockGoForward(dock)`
  stand beside the component in all four fronts, and take the dock's element, as `closeAccordion(root)` does.
- **A pane that isn't open any more is skipped.** Opened again later, it is a new step.
- **A new step after going back drops the way forward,** as in a browser. The trail keeps the last 50 steps.
- **`historyChange` `{ back, forward }`** fires when either answer changes, so that the app can disable its buttons.
- **The dock draws no buttons and takes no keys.** Ctrl+Tab, Ctrl+- and Alt+Left belong to the browser.
- **Focus** stays on the app's button. If it was inside the pane that went to the background, it goes to the new pane's
  tab or caption.

**Known effect:** with two stacks side by side, a step may lead to a pane that is in front already. Nothing in the dock
then changes on the screen. `paneActivated` fires, so an app that marks its active pane shows the step.

Not chosen:
- **Reopening a closed pane,** as Visual Studio does: three tabs closed on purpose would come back one by one, and the
  app has no event for an opened pane.
- **Only a switch to the last used tab:** it goes between two tabs of one stack, not between stacks.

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
- **Closing the active tab activates the tab used before it,** not the first one. This also goes for tool stacks.
- **The layout carries `recent`** on a stack the user switched tabs in. An older saved layout needs no change.
- **`paneActivated` fires more often:** for captions, after a close, and for Back and Forward.
- **A caption that may not move is no longer `disabled`.**

## 7. The owner's answers (2026-12-12)

| # | Question | Answer | What it accepts |
|---|---|---|---|
| Q1 | A × on every closable document tab by default? Reverses #474 D7 and Q3 | **Yes** | An app gets the × by updating, before it thought about closing (§10) |
| Q2 | When is the × visible? | **Always,** dimmed on background tabs | A press meant to switch tabs may close one. Tabs are wider |
| Q3 | Which tab follows a closed one? | **The most recently used** (the recommendation was the neighbour) | The dock has to keep a history |
| Q4 | Where does that history live? | **In the layout,** `recent` per stack | Part of a saved format. An app that builds its own stacks loses it |
| Q5 | Is the tab that came forward reported? | **Yes:** `panesClosed`, then `paneActivated` | Side by side nothing comes forward, so an app needs `panesClosed` as well |
| Q6 | Delete and middle click? | **Both, on every closable tab,** tool tabs too | Both are invisible and have no undo |
| Q7 | How is a caption press reported? | **`paneActivated`,** docked and floating | It fires often for a pane that is in front already |
| Q8 | And from the keyboard? | **Enter and Space report,** then start move mode as today | Who only wants to activate has to press Escape |
| Q9 | After a cancelled drag? | **The pane that came forward stays** | A slow pass over a tab changes the saved layout |
| Q10 | Delete on a group's name? | **As "Remove group" in its menu** (the recommendation was nothing) | An empty group goes without a question |
| Q11 | Where does the catalog text come from? | **A `note` field,** not searched | It goes stale unless the app builds its commands again |
| Q12 | #485.5? | **No new option.** The first frame is fixed, and it is documented | If Mercator shows the strip for longer than one frame, S4 missed something (§10) |
| Q13 | Switching back and forth between tabs, the owner's own idea | **Back and Forward over all stacks,** in this pull request | Nothing shows until an app adds buttons |
| Q14 | What is a step? | **What the user does, and a layout that brings one pane forward** | The dock guesses what a new layout means |
| Q15 | Back to a closed pane? | **Skipped** | An accidental close has no undo in the dock |

## 8. Tests

**Unit, written and run on 2026-12-12 against the unchanged code: 31 red.** Each fails on the missing behaviour, not on
a selector or a timeout. All other tests in those files pass.

| Gap | Spec | Red tests | Fails with |
|---|---|---|---|
| G1 | `web-components/dock/src/mp-dock-manager.aria.spec.ts` | 3: a named × per closable document; the × outside the `tablist`; the tab order | no × buttons |
| G1 | `web-components/dock/src/mp-dock-manager.spec.ts` | 6: the × closes that pane only; Delete closes and moves the focus; middle click; Delete on a tool tab; back to the last used tab; the order of the two events | no ×; no `panesClosed`; no `recent` |
| G1 | `ui-core/dock/src/core/layout-tree.spec.ts` | 3: the last used tab; a remembered tab that is gone; the neighbour without a history | the first tab, `'a'` |
| G2 | `web-components/dock/src/mp-dock-manager.spec.ts` | 5: a caption press; the same with `movable: false`; Enter; Space; a floating window's title | no `paneActivated` |
| G3 | `ui-core/sortable/src/engine/sortable-list.spec.ts` | 1: one event after 500 ms | no event |
| G3 | `web-components/dock/src/mp-dock-manager.spec.ts` | 1: the dock brings the pane forward | no marker on the tab |
| G4 | `ui-core/button-bar/src/button-bar.core.spec.ts` | 6: Delete; Backspace; the focus; a held key; a group with buttons asks; an empty group goes | no change reported; no question |
| G5 | `web-components/button-bar/src/mp-button-bar.spec.ts` (new) | 1: the note in the option's name | `'Copy'` instead of `'Copy In Draw'` |
| G6 | `web-components/button-bar/src/mp-button-bar.spec.ts` (new) | 1: the icon in the ghost, without ids or markers | no icon in the ghost |
| G8 | `web-components/dock/src/mp-dock-manager.spec.ts` | 4: back over the stacks and forward; `historyChange`; a closed pane is skipped; a switch by the app | no `goBack`; no `historyChange` |

One more is green already and must stay green: a hold target hears nothing when the drag moves on, ends or is
cancelled.

**Written while building:**
- Unit:
  - Delete in move mode and during a keyboard move, and a Delete the app has handled; `disabled` before hydration;
    the focus when a stack's last pane closes; `recent` through a normalize and a reconcile; the ghost without the
    option;
  - the trail: one step for a walk with the arrow keys, 50 steps at most, and the focus;
  - two causes of a lost focus after a drop in a pane that was behind, both found in a browser first.
- e2e, `dock-485.spec.ts`, the same file in the three demos:
  - a hold over a background tab, from a third window and from the same window, and by touch in Chromium;
  - passing over a tab, and Escape; Delete in the bar; the ghost's icon and size;
  - closing by ×, Delete and middle click, and Panel 1, which may not close; Back and Forward; a tab reordered in its
    strip;
  - an auto-sized window that is never painted outside the dock.
- e2e, `dock-tools.spec.ts`, Angular only: a press on a caption is a step, a drag of that window is not.
- axe: the existing suites visit the dock page, which now has × buttons. The button bar page is new in them, with the
  catalog open. It allows one rule for the resizable box on that page (#488).

G7 has no red unit test: jsdom has no layout, and the layout data doesn't change. Its e2e test was red in Firefox.

## 9. Demos and documentation

- **Dock page (all three demos):** closable documents with their ×, one with `closable: false`, and Delete and middle
  click in the keymap. Back and Forward buttons above the dock, disabled by `historyChange`.
- **Button bar page:** two connected bars in tabs of one window and a third beside them; `note` in the catalog; Delete
  in the keymap.
- **READMEs:** `dock` (the ×, the keys, `paneActivated` and `panesClosed` together, `recent`, Back and Forward,
  auto-sized windows after a reconcile), `button-bar` (`note`, the keys, `instructions`), `sortable` (`ghost`, the hold
  event), `drag` (the two names).
- **`dock-toolbars-tool-windows-474.md`:** D7 and Q3 get a line that points here.

## 10. After the release (MintPlayer.Spark)

Work in that repository, not in this pull request.

**Needed with the update,** because the × appears by itself:
- With two or more layouts open, each layout's tab gets a ×, model space included: `sketchPaneOptions` sets no
  `closable` for them (`sketch-panes.ts:40`). Mercator either handles a closed layout, or sets `closable: false`.
- `paneActivated` covers a closed tab in a stack. Two layouts side by side need `panesClosed`, which only looks at the
  Customize window today.

**Possible after it:**
- `stackOf` in `sketch-panes.ts` builds stacks from pane names alone, so `recent` is lost there. Copying the field keeps
  the last used tab.
- Remove `inside()` in `tool-windows.ts`, after someone has looked at an auto-sized window on a smaller screen.
- Set `note`, and add Back and Forward buttons.

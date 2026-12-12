# PRD — Customizable tool UIs: a sortable list, dock pane helpers, and a button bar with overflow and a customize mode (#483)

Issue: [#483](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/483) · Plan:
[customizable-tool-uis-483-plan.md](./customizable-tool-uis-483-plan.md) · Spikes: `docs/prd/spikes/issue-483/` ·
Status: **Accepted, 2026-12-11; M0–M9 implemented, 2026-12-12. The owner answered §8 in three rounds (§8.1, §8.2,
§8.4); spikes S1–S7 ran (§8.3); §4 describes what was built.**
- The three investigations read `master` 2795f7013 and Mercator in MintPlayer.Spark (`tool-windows.ts`,
  `editor.component.ts`). They also read MintPlayer.Spark#822. The main session checked their key facts
  against the source.
- §4 was rewritten after M0 from the owner's answers (§8.1, §8.2, §8.4) and the spikes (§8.3); §8 keeps the
  original questions, so the reasons for each change stay on record.
- Unlike #479 and #481, the specs were written with each milestone, not before the code, and no red run on
  `master` was recorded (plan M1).

Companion change: MintPlayer.Spark#822 (tool windows as a preset plus the user's own changes) adopts this
after the release (§10).

## 1. The problem

Mercator's users want to rearrange its tool windows. The developer ships a preset, and each user's changes
sit on top of it:
- show or hide a button;
- move a button within a group, or to another group or window;
- create, rename and remove groups and tabs;
- reset to the preset.

It has to work on desktop, tablet and phone.

Generic UI code belongs in this library, so that another project can use it without extracting it first.
Storing the changes stays in the consuming app, because changing a stored format means a data migration in
that app.

The library lacks four pieces. Each is one item of the issue:
1. a sortable list, with connected lists at two levels;
2. two dock helpers: bring a pane to the front, and reconcile a saved layout with the panes the app has now;
3. a button bar drawn from data, with a "more" menu for the buttons that don't fit, which also serves dock
   toolbar rows;
4. a customize mode for that bar, which emits each change and leaves the state to the consumer.

## 2. What the code does today (read at `master` 2795f7013)

Paths are relative to `libs/mintplayer-ui-core` unless stated.

### 2.1 The issue's items, confirmed by reading

- **Drag.**
  - `DragGesture` (`drag/src/drag.ts:27`) is pure: the caller passes the clock. Its threshold is 4px and its
    touch hold is 600 ms (:36-37). A touch that moves before the hold becomes `scrolling`.
  - It does not capture the pointer, set `touch-action`, handle Escape or hit-test. The front does all of that.
  - `moveItem` (:91) and `reorderTarget` (:104, Alt+Arrow, Alt+Home/End, one list) are used by nothing except
    their own spec.
  - The file manager is the only user of `DragGesture` (`file-manager/src/file-manager.core.ts:1211`). Its drop
    is a cut and paste into a folder, with no `from` or `to` index.
- **Bringing a pane forward.** `openDockPane`'s doc says "a pane that is already open stays where it is"
  (`dock/src/core/closing.ts:133`).
- **Saved layouts.**
  - `normalizeDockSnapshot` (`dock/src/core/snapshot.ts:123`) cleans up the shape and never asks which panes
    exist.
  - The snapshot has no version field.
- **Toolbar overflow.**
  - `measureSizes` (`dock/src/dock.core.ts:2462-2467`) compares each toolbar body's `scrollWidth` with its
    `clientWidth` (heights when vertical).
  - The result is one boolean per pane: `data-overflowing` (`dock/src/dock.ts:522`) and the slot's
    `overflowing`.
- **Ribbon.**
  - Its groups and buttons are children written in templates and found by a content query.
  - The quick access toolbar is a plain slot. Persisted pins are Will Not Have (`docs/issue_330_PRD.md:169`).

### 2.2 Findings the issue did not have

- **F1. Three more drag implementations, none on `DragGesture`.**
  - **The query builder** (`query-builder/src/drag/drag-controller.ts:49`) is the closest precedent for moves
    across lists.
    - It hit-tests pre-rendered drop slots with `elementsFromPoint`, one level into shadow roots, and has a
      cycle guard.
    - Its Alt+Up/Down moves within the parent only, and it does not announce.
  - **The dock** (`dock.core.ts:1160`, `:1527`, `:2203`) sets `touch-action: none` on its tabs and scrolls the
    strip from JS. Its keyboard move mode (M, the zone keys, Enter, Escape) announces every step.
  - **The tile manager** has the same kind of move mode. It emits `layoutPreview` while dragging and
    `layoutChange` on commit. That is the precedent for "preview while dragging, the consumer applies on
    commit".
  - **What none of them has:**
    - an insertion index across lists;
    - horizontal or wrapping lists;
    - a drop placeholder;
    - horizontal auto-scroll (the file manager's loop, :1246-1283, scrolls vertically only);
    - a key to move to another list.
- **F2. A directive cannot be the sortable's shape.**
  - `component/src/element-core.ts:12`: "A directive core cannot `consume` a context here: neither a Vue
    directive nor a Lit part can reach one."
  - A directive is single-element (PRD #458 §4.3).
  - So a container directive and an item directive cannot coordinate in all four fronts.
- **F3. How the dock stacks windows.**
  - A stack's active pane is `stack.activePane`. A floating window has its own `activePane` and an optional
    `zIndex`. Without one, a window's z-index is 10 plus its index (`dock/src/core/geometry.ts:90`).
  - The dock's own `promoteFloating` (`dock.core.ts:479`) writes `zIndex = max(others) + 2` into the layout on
    every raise. So the value persists in a saved layout and grows by 2 on each raise.
  - The dock's overlays sit at 9000. A user who raises windows about 4,500 times, across sessions, ends with a
    window above them. This bug exists today.
  - There is no auto-hide tool window: a tool window is a stack of `kind: 'tool'` panes.
  - Mercator already wrote its own bring-to-front, `withToolPaneShown` (`tool-windows.ts:282`). It does not
    raise the window.
- **F4. "The panes the app has now" is not an API concept.**
  - An entry in `panes` (`DockPanesOptions`) is optional per pane. A pane with no entry still renders from the
    slot, titled by its name.
  - The anchors that exist are `stack-with`, `beside`, `floating` and `tray`. The dock's outer edges are a
    drag zone, not an anchor.
  - The private `removePane` plus `normalizeDockSnapshot` already prune the stacks, splits, floating windows
    and tray rows a removal empties.
  - Normalize does not dedupe a pane that occurs twice in the tree.
- **F5. Mercator loses the whole layout for one stale pane.**
  - `restoreToolLayout` (`tool-windows.ts:330`) returns `null`, and with it the user's whole arrangement, in
    these cases:
    - an unknown pane;
    - a kept pane (the drawing, the bars) that is missing;
    - a duplicate pane;
    - a tool pane that is neither open nor closed;
    - a malformed snapshot.
  - It also clamps floating bounds to the current screen.
- **F6. The dock cannot own a toolbar's "more" menu.**
  - A toolbar's content is consumer content, rendered once and moved into an empty `.dock-toolbar__body`. The
    dock does not know its buttons.
  - PRD #474 §5.4 rejected a dock-owned menu: "the dock does not own the buttons". It gave the slot
    `overflowing: true`, "so the content can render its own overflow menu".
  - So "the same menu for dock toolbar rows" means **a button bar inside a toolbar pane** (D10).
- **F7. Priority-nav's overflow, as it is.**
  - Its "More" panel is an in-flow disclosure, absolutely positioned
    (`priority-nav/src/styles/priority-nav.scoped.scss:101-103`). An `overflow: hidden` dock pane, or the
    scroll-hidden toolbar body, clips it.
  - It renders every item three times: a measuring copy, the strip, and the panel.
  - Before hydration it forces `overflowing` empty (`priority-nav.core.ts:129`).
  - Its math (`priority-nav/src/overflow.ts:14`, `:56`) assumes one row, one uniform gap and widths that add
    up. It knows no groups and no wrapping.
  - The ribbon has a third overflow implementation of its own (`ribbon.core.ts:670-720`).
- **F8. `dropdown-menu` overwrites roles.** It writes `role="menuitem"` on every item
  (`dropdown-menu/src/dropdown-menu.ts:133`). A pressed toggle therefore cannot be a `menuitemcheckbox` in a
  menu today.
- **F9. Toolbars and toggles.**
  - There is no toolbar component and no generic toggle button. Only the ribbon writes `role="toolbar"` and
    `aria-pressed`.
  - Bootstrap's `.btn-toolbar` ships in the `button-group` partial.
  - `rovingTarget` (`roving/src/roving.ts:86`) ignores Alt, Ctrl and Meta chords. So Alt+Arrow to reorder
    does not collide with arrow-key navigation in a toolbar.
- **F10. Localization and announcements.**
  - The precedent for strings is a `messages` input of functions merged over English defaults (the tile
    manager, the file manager).
  - `Announcer` (`announce/src/announcer.ts:36`) re-announces a repeated string.
  - `FocusRestore` (`focus/src/focus-restore.ts:89`) restores focus by key after a rebuild.
- **F11. What MintPlayer.Spark#822 needs beyond the issue text.**
  - Users create tabs, so the dock's pane set is dynamic and named by the user. Reconcile's set of known panes
    therefore comes from the consumer's resolved data, not from code.
  - Pane titles live in `panes` options (#474 D5), not in the layout.
  - "Reset to the preset" resets the dock layout as well as the bars.

## 3. Goals and non-goals

**Goals**
- G1. A sortable list. It reorders within a list and moves items between connected lists at two levels, by
  pointer, touch and keyboard. It emits `{ item, from: { list, index }, to: { list, index } }` and never
  changes the data itself. Each move is announced.
- G2. `showDockPane` and `reconcileDockLayout`: pure functions over a snapshot, in all four fronts.
- G3. A button bar drawn from data, with groups, separators, a row or wrapping layout, and a "More" menu
  that also works inside a dock toolbar.
- G4. The bar's customize mode. It emits every change as an event, and the consumer owns the state.
- G5. One overflow core that priority-nav and the bar share.

**Non-goals**
- Storing a user's changes, and the preset model. Both belong to MintPlayer.Spark#822, in a library there.
- What a button does. The bar emits `buttonClick`, and the consumer acts.
- A data mode for the ribbon, or persisted pins in its quick access toolbar. The item vocabulary is kept close
  to the ribbon's, so a later issue can bring the two together.
- Moving the ribbon's own overflow (`ribbon.core.ts:670-720`) onto the shared core.
- A dock-owned menu for arbitrary toolbar content (F6).
- Copying an item between lists. Moves only.
- Virtualised sortable lists.

## 4. Design (as built)

Rewritten after M0 from §8's answers and what the implementation settled. The proposals this replaces (a
component without directives, hide and show, generated group ids, a consumer-supplied `moveTargets`) are in
the PRD's history; §8 records why each changed.

### D1. Five pieces

| Piece | Where | Kind | Used by |
|---|---|---|---|
| Sortable engine | `ui-core/sortable` (`SortableList`) | a plain class a core drives, like `DragGesture` | `sortable-list`, the directives, `button-bar` |
| `sortable-list`, `[bsSortable]`, `[bsSortableItem]`, `[bsSortableHandle]` | `ui-core/sortable` | one D10 group: a component and three directives | consumers |
| Overflow core | `ui-core/overflow` | pure math and a measurer | `priority-nav`, `button-bar` |
| `button-bar` | `ui-core/button-bar` | D10 group | consumers, dock toolbar panes |
| `showDockPane`, `reconcileDockLayout` | `dock/src/core` | pure functions | consumers |

- **A component and directives (Q1).** The component renders a list from `items`; the directives make the
  consumer's own markup sortable. Both drive the same engine, and the directives coordinate through the
  engine's registry (an element-to-item map), not a framework context, so they work alike in the four
  fronts. The **handle** is a third directive: a named `<button>` inside an item that Space picks up (Q2).
- **Not a data mode of the ribbon** (the ribbon's core and sheet would ride into every dock pane,
  invariant 4).
- **The bar drives the engine itself** on the buttons it renders, so it needs no consumer markup.

### D2. The sortable engine (`SortableList`)

- **The whole item drags (Q3).** A mouse or pen after 4px; touch after a **600 ms** hold, after which
  `touchmove` is prevented, so a quick swipe still scrolls (S1's variant A).
- **Hit test (S3).** `elementFromPoint` picks the list, so floating windows and nested lists resolve
  themselves; item rects are cached per list; the insertion index uses midpoints, by rows in a wrapping
  list. Auto-scroll runs on the nearest scrollable ancestors, both axes.
- **Preview, not mutation (S2).** An indicator line and a ghost in one `popover="manual"` element in the
  top layer; the consumer's nodes are never transformed. Escape and `pointercancel` cancel; a cancelled
  drag emits nothing.
- **Connected lists.** Lists with the same `connect` key exchange items, through a module-level registry
  (`connectedSortableLists(key)`), not DOM ancestry: two lists may sit in different dock panes.
- **Lists and items are the consumer's own values (Q11).** `list` is whatever the consumer names the list
  (by default the `items` array); items are matched by identity, or by `trackBy`.
- **The event.** `{ item, from: { list, index }, to: { list, index } }`, `to.index` after the item left its
  old place. A drop where the item started emits nothing. **Only the target list reports a move**, so a
  move between lists is reported once; the consumer gives both lists the same handler, and
  `applySortableMove(list, move)` lets each take its own half (and returns `list` itself when the move does
  not concern it). A Vue `ref` hands out a proxy of the array the list works with, so the Vue front exports its
  own `applySortableMove` and `applyButtonBarChange`, which compare what the proxies stand for.
- **Veto (Q4).** `canDrop(item, from, to)`, synchronous, while hovering and for every keyboard step: a
  refused target shows no indicator. `confirmDrop(move)`, once at the drop, may return a promise; while it
  is pending the item is `aria-busy` and cannot be picked up; `false` puts it back and is announced.
- **Focus (S2).** A keyed re-render loses focus in every engine. After a move the engine refocuses the moved
  element if it is still connected, otherwise the item at `to.index`.
- **In Vue and Lit `move` is a DOM event that bubbles** (the directive fronts dispatch it on the element).
  Nested lists listen with `@move.self`, or check the target.

### D3. Keyboard and announcements

- **Chords:** Alt+Arrow along the list's axis, Alt+Home / Alt+End, and Alt+PageUp / Alt+PageDown to the
  previous or next connected list in document order (landing at its end or its start). S4: every chord
  reaches the page in three engines.
- **The keys skip a connected list that is disabled or not displayed** (the dock parks a background tab's
  content in a hidden element): the item would vanish, and focus cannot follow it. That covers Alt+PageUp /
  Alt+PageDown and a pick-up's arrow past the end. "Move to…" (D7) keeps listing it.
- **A chord is always the list's (Q17)**, also when the item cannot move: it is at the end, or its last move
  still waits for `confirmDrop`. The list cancels the key and announces the item's position. Alt+Left is the
  browser's Back and Alt+Home its home page, so a press too many would otherwise leave the page. A disabled
  list, and an arrow off the list's axis, leave the key alone.
- **Pick-up mode (Q2):** Space on a handle picks the item up; the arrows show where it would land (past an
  end, into the neighbouring connected list); Enter or Space drops it; Escape puts it back. Each step is
  announced; only the drop emits `move`.
- **Announced** through a polite live region, every string from `messages` (`DEFAULT_SORTABLE_MESSAGES`),
  the item named by `itemLabel` (default its text).
- **ARIA.** The component is `role="list"` with `listitem`s. The instructions are one node every handle
  points at with `aria-describedby`, written only once hydrated. No `aria-grabbed`.
- **The visible key hint (Q18)** is that same node, so there is one text and nothing is spoken twice. It is a
  `popover="manual"`: closed it is not rendered but still describes; open it is in the top layer, below the
  list, so no dock pane or dialog clips it. `attachSortableHint` opens it when *keyboard* focus
  (`:focus-visible`) enters an item, leaves it in place while focus moves between items, and closes it when
  focus leaves, on a press, or on Escape. After Escape it stays closed until focus comes back in. The
  directives have no template, so the engine keeps their node at the end of `<body>`, one per distinct text.

### D4. `sortable-list` and the directives

- **Inputs** (shared): `connect`, `orientation` (`vertical`, `horizontal`, `wrap`), `disabled`, `messages`,
  `itemLabel`, `canDrop`, `confirmDrop`. The component adds `items`, `trackBy` and `list` (default `items`);
  `[bsSortable]` takes the list as its own value; `[bsSortableItem]` the item.
- **Slot:** `itemTemplate` (`{ item, index }`). Once hydrated each row gets a handle button.
- **Output:** `move`.
- **Fronts:** Angular `bs-sortable-list`, `[bsSortable]`, `[bsSortableItem]`, `[bsSortableHandle]`; React
  `BsSortableList`, `useBsSortable`, `useBsSortableItem`, `useBsSortableHandle`; Vue `BsSortableList`,
  `v-bs-sortable`, `v-bs-sortable-item`, `v-bs-sortable-handle`; Lit `mp-sortable-list`, `bsSortable()`, ….
- **No-JS: Tier 2.** A plain readable list; no handle and no instructions until hydrated.
- Its sheet styles the handle, the dragged item and the preview; it installs no Bootstrap partial.

### D5. The overflow core

- **The math moved** to `ui-core/overflow` (`computeOverflowOrder`, `computeOverflowIds`,
  `SUBPIXEL_TOLERANCE`); `priority-nav` imports it from there and still re-exports it. Its behaviour did not
  change; its specs moved with it.
- **Groups (S5).** `OverflowLayout.groups: { of, sequence, gap }`: items of one group sit `gap` apart, two
  groups the group gap apart, an empty group takes no room. Exact to 0px in three engines, provided an
  overflowed item is **not rendered** in the strip. `moreGap` separates the More toggle;
  `visibleStripWidth` is the width the visible rest takes.
- **`observeOverflow(host, { targets, measure })`**, extracted from priority-nav: a ResizeObserver on the
  targets, re-observed after every DOM change under the host, a window resize and one first animation frame.
- **The panel is not shared.** Priority-nav keeps its link disclosure (Tier 1); the bar uses a menu.

### D6. The button bar

- **Data: a catalog and placements.**
  ```ts
  interface ButtonBarCommand { id: string; label: string; title?: string; icon?: string; category?: string; pressed?: boolean; disabled?: boolean }
  interface ButtonBarButton { command: string; priority?: number }   // a placement of a command
  interface ButtonBarGroup { label: string; buttons: readonly ButtonBarButton[] }   // and any field of the consumer's
  ```
  - `commands` is everything a bar may show (Visual Studio's Customize > Commands). A placement refers to a
    command by `id`; two placements of Bold share its `pressed` state.
  - `label` is always the accessible name, also when only the icon shows. `pressed` set makes a toggle.
  - `title` is the tooltip, in the bar and in More. Without one, an icon-only button shows its label.
- **Inputs:** `commands`, `groups`, `mode` (two-way, `use` or `customize`), `variant` (default
  `outline-secondary`), `display` (`icon`, `text`, `icon-text`), `orientation`, `wrap`, `stack`,
  `connect`, `changed` (D7),
  `trackBy`, `messages` (`DEFAULT_BUTTON_BAR_MESSAGES`). The toolbar's name is the consumer's `aria-label` on the bar.
- **Slot:** `iconTemplate` (`{ command }`); without it `icon` shows as text.
- **Outputs:** `buttonClick` (`{ command, button, group }`) and `customizeChange` (D7). `mode` is its own
  change channel.
- **Markup (Q8).** One joined `.btn-group` per group, a separator between groups, in a strip. Partials:
  `button-group`, `dropdown`, `forms`.
- **ARIA.** `role="toolbar"` (written once hydrated) with the consumer's `aria-label`; each group
  `role="group"` named by its label; a toggle carries `aria-pressed` from the snapshot. A disabled command
  stays focusable with `aria-disabled` and reports no click (Q7).
- **Keyboard.** One tab stop, roving over the visible buttons and More: Left / Right (Up / Down when
  vertical), Home, End. On More, Enter / Space open the menu, and in a horizontal bar Down / Up too.
- **Overflow (Q5).** Single buttons, lowest priority first, from the end; a group with nothing left goes
  with its separator; More is the last button. The widths come from a hidden, `inert` measure copy of every
  button, so the visible strip renders only what fits (S5). If the focused button overflows, focus moves to
  More.
- **The More menu** is a `.dropdown-menu` in a body overlay (#458 §4.4), `position: fixed` beside More, so no
  toolbar or dock pane clips it. Each group's label is a header, with a divider between groups. A toggle is
  a `menuitemcheckbox` with `aria-checked`, and activating it keeps the menu open (Q6). The panel is kept
  after its first open (#465).
- **The `dropdown-menu` change:** an authored `menuitemcheckbox` or `menuitemradio` keeps its role.
- **The buttons' padding** is a custom property of the bar, `--mp-button-bar-btn-padding-x` and `-y`, because
  Bootstrap's `.btn` sets `--bs-btn-padding-x` itself. The default is Bootstrap's, and the measure copy follows it.
- **`stack`:** wraps, and puts each group on a line of its own with a horizontal rule between them. A vertical bar's
  groups are stacked already, so there it only wraps.
- **Lines start at the bar's edge.** A separator only separates groups beside each other. No script decides this: a
  group without its separator is narrower, could fit the line above, and would jump back and forth. Every group
  keeps the same room before it, the strip is pulled back by that room, and the separators at the start of a line
  are clipped. It therefore holds in the server render too.
- **`wrap`:** no menu. The groups wrap, and a group wider than the bar wraps its own buttons too, so a narrow
  tool window shows one group as a grid; a vertical bar wraps a group taller than itself into columns. The
  wrapping is CSS. The core measures only where a group's lines break, because the four outer corners of the
  joined block are round and CSS cannot tell which buttons those are. Customize mode wraps the same way, except
  that a vertical group stays one column: the engine sorts it along one axis.
- **No-JS: Tier 2 (Q16, Q20).** The server renders every button disabled, on one row clipped at the bar's
  edge: the height the hydrated bar keeps. Hydrated, it measures and adds More. A bar with `wrap` renders
  wrapped from the start.

### D7. The customize mode

- **What changes in `mode: 'customize'`.** The bar wraps, so everything is reachable; a button no longer
  reports clicks.
  - **Each button** opens a menu: Move to…, Move with the arrow keys (pick-up), Remove.
  - **Each group** gets a header whose button opens: Rename, Move with the arrow keys, Move to…, Remove.
    Renaming is inline (Enter commits, Escape cancels, an empty name is refused through `errorFeedback()`).
    Removing a group that still has buttons asks first, inline in its header (Q9); an empty one goes at once.
  - **Each group** ends in "Add a command": a **filterable picker** (Q catalog) — a search input over a
    listbox of the catalog grouped by category, `aria-activedescendant`, Enter adds. On a phone (below 576px)
    it takes the width of the screen.
  - **After the last group:** "Add a group" (an inline name editor), "Reset", "Done" (sets `mode` to `use`).
- **Reset asks first, when there is something to lose (Q19).** In place, like removing a group: "Reset this
  toolbar?" with Reset and Cancel, the focus on Cancel. The bar does not know the consumer's preset, so the
  consumer says whether the groups differ with the `changed` input: `false` resets at once, and the default
  `true` asks. `messages.confirmReset` is the question, for a consumer whose Reset restores more than the bar.
- **The visible key hint** (D3, Q18) shows beside the bar while keyboard focus is on a button or a group.
- **Two sortable levels.** The strip is a list of groups (`<connect>:groups`); each group's box a list of
  buttons (`<connect>:buttons`). Bars with the same `connect` exchange both; the default key is the bar's own.
- **"Move to…" (Q10)** lists the groups of every mounted bar with the same `connect` key, through the
  engine's registry. A bar's lists exist only in customize mode, so a connected bar appears there only while
  it is in customize mode too: connected bars share one `mode` (the demos do). A bar in a background tab is
  listed too; focus cannot follow into it, so it goes where a removal would leave it.
- **Events: one `customizeChange`, carrying the consumer's own objects (Q11):**
  ```ts
  type ButtonBarChange =
    | { type: 'move'; kind: 'button'; item: ButtonBarButton; from: { list: ButtonBarGroup; index }; to: { list: ButtonBarGroup; index } }
    | { type: 'move'; kind: 'group'; item: ButtonBarGroup; from: { list: readonly ButtonBarGroup[]; index }; to: { list: …; index } }
    | { type: 'button-add'; command: string; to: { list: ButtonBarGroup; index } }
    | { type: 'button-remove'; item: ButtonBarButton; from: { list: ButtonBarGroup; index } }
    | { type: 'group-add'; label: string; to: { list: readonly ButtonBarGroup[]; index } }
    | { type: 'group-rename'; item: ButtonBarGroup; label: string }
    | { type: 'group-remove'; item: ButtonBarGroup; from: { list: readonly ButtonBarGroup[]; index } }
    | { type: 'reset' };
  ```
  No ids: the consumer creates a new group or placement itself, with an id if its storage needs one.
- **`applyButtonBarChange(groups, change, create?)` (Q12)** applies one immutably: untouched groups keep
  their identity, and a change that does not concern `groups` returns it unchanged, so the consumer gives
  each change to every connected bar. `create(label)` builds a group in the consumer's shape. `reset` is the
  consumer's: it restores its preset.
- **Announced:** each move (the sortable messages). Focus follows the moved item.

### D8. Dock: `showDockPane`

`showDockPane(layout, pane, panes?, where?)` returns a new snapshot:

| The pane is | Result |
|---|---|
| closed | `openDockPane(layout, pane, panes, where)` |
| open, docked | its stack's `activePane` is the pane |
| open, in a floating window | the stack's and the window's `activePane` are the pane; the window's `zIndex` is `max(others) + 2`, at least 12 |
| a toolbar in a tray | unchanged |
| a toolbar in its own floating window | that window is raised |

- It is pure and focuses nothing; the consumer focuses its own content.
- **`zIndex` compaction (Q13, S6).** Floating windows share the root stacking context with body overlays
  (1000 and up). Once one window's `zIndex` passes 500, normalize renumbers them `10 + 2 × rank`, order kept.
- Re-exported from the four fronts' dock entries.

### D9. Dock: `reconcileDockLayout`

```ts
reconcileDockLayout(saved: unknown, options: {
  panes: readonly string[];                       // the panes the app has now
  place?: (pane: string) => 'closed' | DockPaneAnchor | readonly DockPaneAnchor[];
  paneOptions?: DockPanesOptions | null;
  viewport?: { width: number; height: number };   // keeps floating windows inside it
}): { layout: DockLayoutSnapshot; dropped: string[]; added: string[] }
```

1. `toDockSnapshot` sanitises the input; garbage becomes the empty layout.
2. **Drop.** Every pane not in `panes`, and every repeat of a pane after its first place, goes; normalize
   prunes what that empties.
3. **Add.** Each pane neither open nor closed goes where `place` says (default `'closed'`: a closed entry, so
   a later `openDockPane` puts it there). An anchor to a pane that is not open is skipped; with none left
   the pane floats.
4. **A pane that may not close** (`closable: false`) that the saved layout has closed is reopened through
   `place` (Q14).
5. **`viewport`**, when given, clamps every floating window so its caption stays reachable.

### D10. The bar in a dock toolbar (Q15)

- **No scrolling toolbars, no dock-owned menu.** A toolbar's content gets the toolbar's real size (#474's
  `flex: 0 0 auto` pane content became shrinkable, S6), and the body clips. A `button-bar` there moves its
  excess into its own More menu; any other content is clipped and gets the slot's `overflowing` flag.
- **The contract:** the bar's host has no `container-type` (a floating toolbar is `max-content`); its strip
  has `min-width: 0`; in a side tray the consumer passes the slot's `orientation`, and the bar measures
  heights.

### D11. Accessibility

- **Roles and names.** The bar is a toolbar of named groups; the list a list with named handle buttons;
  the customize controls name their target ("Add a command to File").
- **State** (`aria-pressed`, `aria-checked`, `aria-expanded`, `aria-invalid`) comes from the snapshot.
- **Every pointer gesture has a keyboard path:** the Alt chords, pick-up mode, "Move to…", the picker.
  The demo pages document the keymaps.
- **Focus** survives the consumer's re-render (D2) and a button moving into More; Escape out of a menu
  returns it to the menu's button. It also survives a re-render that replaces the list: `applyButtonBarChange`
  returns a new object for a changed group, so without a `trackBy` the front draws that group anew. After a
  removal it goes to the next button, and after "Done" to the bar's tab stop.
- **One message, one channel.** Moves go to the live region; instructions to `aria-describedby`, and the
  visible hint is that same node; a refused
  name to `errorFeedback()`; the picker's "no commands match" is plain text, not a live region.
- **Reduced motion:** nothing to switch off. Neither the list's nor the bar's sheet has a transition or an
  animation.

## 5. API summary

| Entry | New | Changed |
|---|---|---|
| `@mintplayer/ui-core/sortable` | `SortableList` (the engine), `sortable-list` and the `sortable`, `sortable-item` and `sortable-handle` directives, `SortableMove`, `applySortableMove`, `connectedSortableLists`, `DEFAULT_SORTABLE_MESSAGES` | — |
| `@mintplayer/ui-core/overflow` | `computeOverflowOrder`, `computeOverflowIds`, `SUBPIXEL_TOLERANCE` (moved), `OverflowGroups`, `visibleStripWidth`, `observeOverflow` | — |
| `@mintplayer/ui-core/priority-nav` | — | imports the math from `overflow`, and re-exports it |
| `@mintplayer/ui-core/button-bar` | `button-bar`, `ButtonBarCommand`, `ButtonBarButton`, `ButtonBarGroup`, `ButtonBarChange`, `ButtonBarClick`, `ButtonBarMode`, `applyButtonBarChange`, `DEFAULT_BUTTON_BAR_MESSAGES` | — |
| `@mintplayer/ui-core/dropdown-menu` | — | keeps an authored `menuitemcheckbox` and `menuitemradio` role |
| `@mintplayer/ui-core/dock` | `showDockPane`, `reconcileDockLayout` | normalize compacts `zIndex`; toolbar content shrinks with its toolbar |
| four front entries | the generated `sortable` and `button-bar` groups; the dock functions, `applySortableMove`, `applyButtonBarChange` and the message defaults re-exported | — |

## 6. No-JS

- `sortable-list`: Tier 2. A plain readable list; no handle and no instructions until hydrated.
- `button-bar`: Tier 2. Every button disabled, on one clipped row (wrapped with `wrap`), until hydrated (Q16,
  Q20). With JavaScript off for good, the buttons past the edge stay out of sight; they could not do anything.
  Customize mode needs JS.
- The dock functions are pure and also run on the server.

## 7. Demos

In each of the three demo apps (ng, React, Vue):
- **A sortable list page:**
  - one list;
  - two connected lists;
  - two levels (groups of items, and groups moved between two panels);
  - the keymap.
- **A button bar page:**
  - row and wrap layouts;
  - a narrow container showing the "More" menu;
  - customize mode, with the state kept in memory through `applyButtonBarChange`, and Reset;
  - the keymap.
- **The dock page:**
  - a toolbar whose content is a `button-bar`;
  - "Show" buttons that call `showDockPane`;
  - a "Restore a stale layout" button that runs `reconcileDockLayout` on a saved layout naming a dropped pane
    and missing a new one, and lists `dropped` and `added`.

## 8. Questions for the owner (M0)

1. **Shape.** The engine plus a `sortable-list` component, and no directive (F2, D1)? Does Mercator need a
   sortable list outside the bar, over its own markup?
2. **The cross-list key.** Alt+PageUp/PageDown, landing at the end of the previous list or the start of the
   next? And no pick-up mode (D3)?
3. **The drag start.** By a handle, by the whole item, or both? For mouse and for touch? And the touch hold:
   600 ms today, which is long for a toolbar (S1)?
4. **Veto.** Is a synchronous `canDrop` enough? Or does a consumer need to refuse a move after the drop?
5. **Overflow granularity.** Single buttons by priority, with group headers repeated in the menu? Or whole
   groups? Or a per-group `atomic` flag?
6. **A toggle in the "More" menu.** Does activating it close the menu?
7. **A disabled button.** Focusable in the roving order (APG allows it), or skipped?
8. **The look.** Joined `.btn-group`s in a `.btn-toolbar`? Which button variant? Labels next to icons per bar
   (`showLabels`) or per button?
9. **A removed group's buttons.** Hidden and moved to the previous group, so the user can show them again?
   Removed with the group? Or is removing a group that still has buttons refused?
10. **"Move to…" targets.** Supplied by the consumer (`moveTargets`)? Or only the bars that are mounted?
11. **New group ids.** The bar's deterministic `group-<n>`? Or does the consumer always assign the id?
12. **`applyButtonBarChange`.** Ship it in `ui-core/button-bar`?
13. **`showDockPane`.** Is the name right? And compacting `zIndex` in normalize (D8)?
14. **`reconcileDockLayout`.**
    - A list of names, or the keys of `paneOptions` (which would make an entry required for every pane)?
    - Should it reopen a closed pane that cannot be closed?
    - Should clamping to the viewport be in it, or stay the app's?
15. **Dock toolbar rows.** Confirm D10: no dock-owned menu, and the bar inside the toolbar is the answer.
16. **The server render of a one-row bar.** Wrapped until hydrated (a layout shift), or clipped with nothing
    focusable (buttons are disabled anyway)? S7 measures both.

### 8.1 The owner's answers, round 1 (2026-12-11)

These overrode the first proposals where they differed; §4 now describes the result.

- **Q1.** Engine + `sortable-list` component + **directives**: `[bsSortable]` on the consumer's container
  (list value, connect, orientation, messages, `move` output) and `[bsSortableItem]` on each child (list,
  item, index). They coordinate through the engine's registry, not a context. Same engine under all three.
- **Q4.** Both: a synchronous `canDrop(item, from, to)` while hovering, and `confirmDrop(move): boolean |
  Promise<boolean>` once, at the drop. While it is pending the item is `aria-busy` and cannot be dragged;
  `false` snaps back and announces the refusal; `true` emits `move`.
- **Catalog (new).** Like Visual Studio's Customize > Commands. The developer gives the bar the full set of
  commands, `commands: { id, label, icon, category, pressed, disabled }[]`. A group's buttons are placements
  of a command, so two placements of Bold share its `pressed` state. The same command may be placed any number
  of times, anywhere. In customize mode each group has "Add command", which opens a **filterable panel**: a
  filter input over a listbox grouped by category, in an overlay, full width on a phone.
- **Hide and show are dropped.** Add and remove replace them. Removing a placement deletes it; the catalog
  brings it back.
- **Q9.** Removing a group removes its placements. A non-empty group asks first, inline in its header ("Remove
  group and its 4 buttons? Remove / Cancel"); an empty one goes at once.
- **Q11. No ids in the API.** Events carry the consumer's own objects and positions: a move is `{ item: <the
  placement>, from: { list: <the group>, index }, to: { list, index } }`. "Add group" and "Add command" emit
  what is needed to create the object (a label, a command) and where; the consumer creates it, with an id if
  its storage needs one. Inside, keying is by object identity, or by an optional `trackBy` function (like
  Angular's `@for` track).
- **Q10.** "Move to…" lists the groups of every **mounted** bar with the same `connect` key, through the
  engine's registry. The consumer specifies nothing.
- **Q6.** A toggle in the "More" menu flips and the menu **stays open**. Escape or a click outside closes it.
- **Q7.** A disabled command stays in the arrow-key order, with `aria-disabled`.
- **Q8.** `.btn-toolbar` with one joined `.btn-group` per group. Per-bar `variant` (default
  `outline-secondary`) and `display` (`icon`, `text` or `icon-text`). The label is always the accessible name.
- **Q12.** Ship `applyButtonBarChange`.
- **Q13.** `showDockPane`, and normalize compacts `zIndex` (order kept) once one passes a ceiling below 9000.
- **Q14.** `panes: string[]`; a closed pane that may not close is reopened through `place`; an optional
  `viewport: { width, height }` clamps floating bounds. Returns `{ layout, dropped, added }`.
### 8.2 The owner's answers, round 2, after the spikes (2026-12-11)

- **Q2.** The Alt chords (Alt+Arrow, Alt+Home/End, Alt+PageUp/PageDown) **and** a pick-up mode: Space on an
  item's handle picks it up, the arrows move it (past an end, into the neighbouring connected list), Enter
  drops it, Escape puts it back. Each step is announced; only the drop emits `move`.
- **Q3.** The whole item is the drag source. A mouse or pen drags after 4px. Touch drags after the
  library's **600 ms** hold, and a quick swipe scrolls (S1's variant A).
- **Q5.** Single buttons overflow, lowest priority first. A group with nothing left goes with its separator.
- **Q15.** **No more scrolling toolbars.** A toolbar's content always gets the toolbar's real width (S6's
  opt-in becomes the only behaviour), and its body clips instead of scrolling. A `button-bar` in a toolbar
  moves its excess into its "More" menu, exactly as priority-nav does. Any other content is clipped and gets
  the slot's `overflowing` flag. There is no dock-owned menu and no new pane option.
- **Q16.** Before hydration the bar renders wrapped, with every button disabled. Once hydrated it measures,
  and goes to one row with "More". *(Wrapped: replaced by Q20.)*

### 8.3 What the spikes decided

The notes are in `docs/prd/spikes/issue-483/`.
- **S1:** touch drags the whole item through `touchmove` `preventDefault` after the hold. The page still
  scrolls on a quick swipe. Real phones are an owner check.
- **S2:** a keyed re-render loses focus in every engine, and WebKit has no `moveBefore`. The engine refocuses
  the moved element if it is still connected, and otherwise the item at `to.index`. The preview is an
  indicator plus a ghost in one top-layer popover, never transforms on the consumer's nodes.
- **S3:** `elementFromPoint` picks the list, so floating windows and the outer list's group headers resolve
  themselves. Item rects are cached per list. The index uses midpoints, by rows in a wrapping list.
- **S4:** every chord reaches the page in all three engines. Its note to cancel a chord only when a move
  happened is replaced by Q17. A real Alt+Left, and NVDA, are owner checks.
- **S5:** overflowed buttons are **not rendered** in the strip. Hiding them breaks Bootstrap's joined
  borders. `computeOverflowIds` gains groups (an inner and an outer gap), exact to 0px. Groups are
  `flex: none`.
- **S6:**
  - #474's `flex: 0 0 auto` pane content kept the bar at its full width. Letting it shrink gives the bar the
    body's width.
  - Floating windows share the root stacking context with body overlays (1000 and up), so the `zIndex`
    compaction ceiling is 500. Above it, windows are renumbered `10 + 2 × rank`.
- **S7** (measured on the ng demo's resizable 11-button bar, server render with JavaScript off against the
  hydrated page): wrapped, at 390px and 768px the server rendered 3 rows (122px) and hydration took the bar
  to one row with More (38px), so content below moved up 84px once. At 1280px everything fits and nothing
  moved. Q20 chose the clipped row because of it. Measured again with the clipped row: the bar is 38px before
  and after hydration at all three widths, so it moves nothing.

### 8.4 The owner's answers, round 3 (2026-12-12)

- **Q17. An Alt chord with nowhere to go:** the list blocks it and announces the item's position. It is never
  left to the browser.
- **Q18. How a sighted keyboard user learns the keys:** a visible hint with the instructions, for everyone, while
  keyboard focus is inside the list or the bar. Accepted: inside a dialog the first Escape closes the hint, not
  the dialog.
- **Q19. Reset:** asks first, in place, and only when something changed.
- **Q20. The server render of a bar that will have More:** one clipped row instead of wrapped, so the page does
  not jump at hydration.

## 9. Tests

The tests were written with each milestone (plan M1), and the e2e after the demos.

- **The sortable engine (vitest, jsdom):**
  - the insertion index in vertical, horizontal and wrapping lists, and across two connected lists;
  - the registry by `connect`, and innermost-first across two levels;
  - `to.index` after removal, and nothing emitted for a drop in place;
  - `canDrop` and `confirmDrop`;
  - Alt+Arrow, Alt+Home/End and Alt+PageUp/PageDown, and pick-up mode, also past a list that is not displayed;
  - a chord with nowhere to go, and one on an item that is busy (Q17);
  - the key hint: keyboard focus only, kept while focus moves inside, Escape, one at a time (Q18);
  - each `messages` string, Escape and `pointercancel`;
  - `applySortableMove`, and the Vue front's with the proxies of an ordinary `ref`.
- **`sortable-list`:** `sortable.aria.spec.ts`, on the core, where the four fronts' ARIA is written: list roles,
  the handle's name, the instructions as one node that is no live region, and neither before hydration. The
  conformance lists gain both components: attribute passthrough (React, Vue) and scoping.
- **The overflow core:** priority-nav's `overflow.spec.ts` moves with the math. Add new cases for groups (the
  inner and the outer gap, an emptied group) and `moreGap`.
- **`button-bar`:**
  - the core: which buttons overflow, the menu's items, headers and dividers, roving, `aria-pressed`, and
    `menuitemcheckbox`;
  - focus moving to "More";
  - the outer corners of a group over several lines, and the tooltips;
  - every `customizeChange`, the picker's filter, the inline rename, and the inline confirms (a group, Reset with
    and without `changed`);
  - `applyButtonBarChange`, one case per change, custom group fields kept;
  - `button-bar.aria.spec.ts`: names, roles and states in both modes, the refused name's message, one tab stop.
- **`dropdown-menu`:** an authored `menuitemcheckbox` keeps its role.
- **The dock** (in `showing.spec.ts`):
  - `showDockPane`'s five cases;
  - compacting `zIndex` with the order kept;
  - `reconcileDockLayout`: an unknown pane dropped, a duplicate dropped, a new pane closed, a new pane at an
    anchor, an anchor to a closed pane falling back, a non-closable pane reopened, garbage made empty.
- **e2e, in the three demos** (Chromium and Firefox; React and Vue also in WebKit, which the Angular suite does
  not run):
  - a pointer drag within a list and between lists;
  - a touch-hold drag (Chromium touch emulation; S1 covers real devices);
  - a keyboard move and its announcement, a chord with nowhere to go, pick-up mode, and the key hint;
  - the bar at 390px, its "More" menu, and focus moving to More;
  - a group wider than its bar, and a vertical group taller than its bar: every button inside, lined up;
  - stacked groups and wrapped lines, all starting at the bar's edge, and the padding set from the bar;
  - the keys skipping a bar that is not displayed, and "Move to…" into it;
  - customize mode: add a command, add a group and move it to the other bar, rename, remove, "Move to…", Reset,
    and where focus goes after each;
  - the server render: disabled buttons on one clipped row;
  - a dock toolbar's bar: its menu is not clipped;
  - `showDockPane` raises a floating window, and `reconcileDockLayout` restores a stale layout.
- **Not automated, for the owner:** touch on a real phone (S1), a real Alt+Left, and NVDA (S4).

## 10. Mercator (MintPlayer.Spark#822)

After the release, Mercator replaces:
- `restoreToolLayout`'s four `null` paths with `reconcileDockLayout`, given the panes from its resolved preset
  and the user's changes (user-created tabs included). It keeps its own screen clamp.
- `withToolPaneShown` with `showDockPane`, which also raises a floating window.
- its tool windows' buttons with a `button-bar` per tool pane, and its toolbar rows with a `button-bar` per
  toolbar pane.
- customize mode's `customizeChange` events, recorded by Spark's library as the diff over the preset.
- Reset with the preset's bars plus the preset's dock layout, put through `reconcileDockLayout`. `changed` is
  "the user has a stored diff", and `messages.confirmReset` says that the whole layout goes back.

## 11. Risks

- **Size.** Four pieces in one PR (one PR per task). The plan orders them so that each milestone builds on a
  finished one: overflow, then dock, then the engine, the list, the bar, and customize mode.
- **Drag in four fronts' keyed rendering** (S2): node identity and focus across an asynchronous consumer
  update.
- **Touch on real devices** (S1): emulation does not show iOS Safari's callout, text selection or scroll
  takeover.
- **Rendering three times.** The bar's measuring copy repeats the consumer's `iconTemplate` (S5).

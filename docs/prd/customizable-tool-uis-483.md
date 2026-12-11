# PRD — Customizable tool UIs: a sortable list, dock pane helpers, and a button bar with overflow and a customize mode (#483)

Issue: [#483](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/483) · Plan:
[customizable-tool-uis-483-plan.md](./customizable-tool-uis-483-plan.md) · Spikes: `docs/prd/spikes/issue-483/` ·
Status: **Draft, 2026-12-11. Three read-only investigations done (§2). Spikes S1–S7 not run yet. M0 (the
owner's answers to §8) is open.**
- The three investigations read `master` 2795f7013 and Mercator in MintPlayer.Spark (`tool-windows.ts`,
  `editor.component.ts`). They also read MintPlayer.Spark#822. The main session checked their key facts
  against the source.
- Every design section below is a **proposal** until M0 confirms it. The questions are in §8.
- Specs are written before the code (plan M1), as in #479 and #481.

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

## 4. Design (proposals until M0)

### D1. Four pieces

| Piece | Where | Kind | Used by |
|---|---|---|---|
| Sortable engine | `ui-core/sortable` | a plain class a core drives, like `DragGesture` | `sortable-list`, `button-bar` |
| `sortable-list` | `ui-core/sortable` | D10 component, generated into the four fronts | consumers |
| Overflow core | `ui-core/overflow` | pure math and a measurer | `priority-nav`, `button-bar` |
| `button-bar` | `ui-core/button-bar` | D10 group, generated into the four fronts | consumers, dock toolbar panes |
| `showDockPane`, `reconcileDockLayout` | `dock/src/core` | pure functions | consumers |

- **Not a directive pair** (F2). A container directive cannot reach its items in Vue or Lit, and the list
  must write `aria-posinset`-like state onto each item. A component with an item slot server-renders correct
  list semantics in every front. The treeview and the tile manager have the same shape.
- **Not a data mode of the ribbon.** The ribbon's core already has 1,052 lines of tabs, KeyTips and
  contextual sets, and its items are declared children with two-way models. A data mode would add a second
  state path to that core, and it would bring the ribbon's context and sheet into every dock pane
  (invariant 4).
- **The bar drives the engine itself** on the buttons it renders. So the bar needs no consumer markup, and
  "the list owns the item wrapper" costs it nothing.

### D2. The sortable engine

- **Pointer and touch.**
  - It uses `DragGesture` for the threshold and the touch hold. S1 sets the hold and the `touch-action`
    strategy.
  - It hit-tests for an **insertion index**, in vertical, horizontal and wrapping lists. In a wrapping list it
    uses the midpoints in both directions.
  - It auto-scrolls the nearest scrollable ancestors on both axes. This generalises the file manager's loop.
  - Escape and `pointercancel` cancel. A cancelled drag emits nothing and removes the preview.
- **Connected lists.**
  - Lists that share a `connect` key exchange items. The key is not called `group`, because the button bar
    has groups.
  - The connection is a module-level registry, like the scoped-style registry, not DOM ancestry. Two lists
    may sit in different dock panes or floating windows.
  - Each list carries the consumer's id (`list`, an opaque string). The event names lists by that id, never by
    an element.
- **Two levels.**
  - An outer list's item may contain an inner list. Each level has its own `connect` key, for example
    `groups` and `buttons`.
  - The hit test prefers the innermost list under the pointer. It uses the outer list when the pointer is over
    a group's handle or header.
  - Because the two levels have different keys, a group can never land inside itself.
- **The event.**
  - Exactly the issue's shape: `{ item, from: { list, index }, to: { list, index } }`.
  - `to.index` is the final index, after the item was removed from its old place (`moveItem`'s semantics).
  - A drop where the item started emits nothing.
- **Preview, not mutation.**
  - During a drag the engine shows where the item will land, without a render per `pointermove`. It writes
    CSS custom properties, as the file manager's ghost does.
  - On drop it emits. The consumer's re-render moves the node, and focus follows the item by key
    (`FocusRestore`).
  - S2 decides the preview: transforms on the real nodes, an indicator line, or a placeholder element.
- **Veto (Q4).** An optional synchronous `canDrop(item, from, to)`. A refused target shows no preview and
  emits nothing.

### D3. Keyboard and announcements

- **Within a list:** Alt+Arrow along the list's axis, Alt+Home and Alt+End. This is `reorderTarget`.
- **To another list:** Alt+PageUp and Alt+PageDown move the item to the previous or next connected list, in
  document order. It lands at the end of the previous list or the start of the next one (Q2).
- **A collision to measure (S4).** Alt+Left and Alt+Right are the browser's Back and Forward on Windows and
  Linux, and a horizontal list such as the button bar uses them. S4 checks that `preventDefault` on keydown
  keeps the page.
- **Announced:** every move, through a polite `Announcer`. For example: "Save moved to position 3 of 5 in
  File". The strings come from a `messages` input (F10), and an `itemLabel` function names the item.
- **ARIA.**
  - The list is `role="list"` and each item `listitem`.
  - The drag handle is a real `<button>`. One `aria-describedby` node holds the instructions, so each message
    has one channel.
  - No `aria-grabbed`: it is deprecated.
- **No pick-up mode** (Space, the arrows, then Enter), unlike the dock and the tile manager (Q2). In the bar,
  the customize mode's "Move to…" menu (D7) covers users who cannot use Alt chords.

### D4. `sortable-list`

- **Inputs:**
  - `items`, `itemKey`, `itemLabel`;
  - `list` (the id) and `connect`;
  - `orientation` (`vertical`, `horizontal` or `wrap`);
  - `disabled`, `label`, `messages`, `canDrop`.
- **Slots:** `item` (`{ item, index, list }`) and an optional `handle`.
- **Output:** `move`.
- Two levels means a `sortable-list` inside another's `item` slot. S2 and S3 prove that in the four fronts.
- **No-JS: Tier 2.** The server renders the list. The handles and the instructions node appear only once the
  list is hydrated.
- Its own sheet is minimal, and it installs no Bootstrap partial: the items are the consumer's content.

### D5. The overflow core

- **The math moves** to `ui-core/overflow`: `computeOverflowOrder` and `computeOverflowIds`. Priority-nav
  imports it from there. Its behaviour does not change, and its existing specs guard that.
- **A measurer** is extracted from `priority-nav.core.ts:198-243`. It uses a ResizeObserver, a
  MutationObserver and a first animation frame, and writes state only when the result changes. It takes the
  strip, item and "More" selectors, and an axis: width, or height for a vertical tray.
- **The math gains what S5 shows it needs.** That is probably a leading gap per item, for group boundaries
  and separators.
- **The panel is not shared.** Priority-nav keeps its link disclosure (Tier 1). The bar uses a menu.

### D6. The button bar

- **Data.**
  ```ts
  interface ButtonBarGroup { id: string; label: string; priority?: number; buttons: ButtonBarButton[] }
  interface ButtonBarButton {
    id: string; label: string; icon?: string;
    pressed?: boolean; disabled?: boolean; hidden?: boolean; priority?: number;
  }
  ```
  - `label` is required, so an icon-only button always has an accessible name.
  - `pressed` set means the button is a toggle. Absent means an action.
  - `hidden` is the user's choice (D7). A hidden button is not rendered in use mode.
- **Inputs:**
  - `groups` (resolved: the preset plus the user's changes; the bar never merges);
  - `label` (the toolbar's name);
  - `layout` (`row` or `wrap`), `orientation` (`horizontal` or `vertical`, for vertical trays);
  - `mode` (`use` or `customize`), `showLabels` (Q8);
  - `messages`, `connect` and `list` (for moves between bars, D7), `moveTargets` (Q10).
- **Slot:** `iconTemplate` (`{ button }`) for a rich icon. A plain `icon` string otherwise.
- **Outputs:** `buttonClick` (`{ id }`) and `change` (D7).
- **Markup.**
  - Stock Bootstrap: a `.btn-toolbar` holding one `.btn-group` per group, with a separator between groups.
  - The partials are `button-group` and `dropdown`. Buttons are in the page baseline.
  - The look is Q8.
- **ARIA.**
  - `role="toolbar"` with `aria-label` (written once hydrated). Each group is `role="group"`, named by its
    label.
  - A toggle carries `aria-pressed` from the snapshot, so server HTML tells the truth.
- **Keyboard.**
  - One tab stop: Left and Right (Up and Down when vertical), Home and End.
  - It roves over the visible buttons and the "More" button.
  - Whether a disabled button stays focusable is Q7.
- **Overflow (row layout only).**
  - Single buttons overflow, lowest `priority` first. Ties go from the end (`computeOverflowOrder`). Q5 asks
    about whole groups.
  - "More" is the last button.
  - The menu lists the overflowed buttons in bar order. Each group's label is a `.dropdown-header`, with a
    divider between groups.
  - In the menu, a toggle is a `menuitemcheckbox` with `aria-checked`, and a disabled button carries
    `aria-disabled`.
  - If the focused button moves into the menu, focus moves to "More".
- **The menu** is a `dropdown-menu` in an overlay body host (the `[bsDropdown]` path, #458 §4.4), not
  priority-nav's in-flow panel. So no toolbar body and no dock pane clips it (F7). S6 checks its layering
  against floating windows.
- **The `dropdown-menu` change:** keep an authored `menuitemcheckbox` or `menuitemradio` role instead of
  overwriting it (F8).
- **Wrap layout:** CSS only, with no menu and no measuring.
- **No-JS: Tier 2.** A button's action is consumer JS, so a button cannot work without it. Buttons therefore
  render disabled until hydrated, as the file manager's toolbar does. S7 measures what a one-row bar looks
  like on the server and at hydration (Q16).

### D7. The customize mode

- **What changes in `mode: 'customize'`.**
  - The bar lays out as `wrap`, so every button can be reached and is a drop target.
  - A button no longer emits `buttonClick`.
  - Hidden buttons show, dimmed.
  - **Each button** gets:
    - a visibility toggle, a `<button aria-pressed>` named "Show Save" (from `messages`);
    - a "Move to…" menu.
  - **Each group** gets:
    - a header with a drag handle;
    - its label, which can be renamed inline;
    - a "Remove group" button.
  - **At the end** of the bar: "Add group", and "Reset".
- **Two sortable levels in one bar.**
  - Groups form the outer list, with `connect` key `<connect>:groups`.
  - Each group's buttons form an inner list, with `<connect>:buttons`.
  - Bars with the same `connect` exchange both. In Mercator, each tool pane has one bar.
- **"Move to…"** lists target groups by label. It is the only way to move a button to another window on a
  phone, where one window shows at a time. It is also the keyboard path to any group. The targets come from
  the consumer, through `moveTargets: { list, label }[]`, because a window or tab that isn't mounted is in no
  registry (Q10).
- **Inline rename.** The file manager's rename editor is the pattern:
  - Enter commits and Escape cancels.
  - A refused name says why, in an `errorFeedback()` node (#481 D5).
  - An empty label is refused.
- **Events.** One `change` output, a discriminated union:
  ```ts
  type ButtonBarChange =
    | { type: 'move'; kind: 'button' | 'group'; item: string;
        from: { list: string; index: number }; to: { list: string; index: number } }
    | { type: 'hide'; button: string }
    | { type: 'show'; button: string }
    | { type: 'group-add'; group: string; label: string; index: number }
    | { type: 'group-rename'; group: string; label: string }
    | { type: 'group-remove'; group: string }
    | { type: 'reset' };
  ```
  - `move` keeps the sortable event's shape, so the consumer records one change per move.
  - The `list` of a button move is a group id. The `list` of a group move is the bar's `list`.
  - **New group ids.** `group-add` carries an id that the bar makes: `group-<n>`, the smallest `n` not in use.
    It is deterministic, and the consumer can override it (Q11). The bar then opens the new group's rename
    editor once the group appears.
  - **What happens to a removed group's buttons** is Q9.
- **A reducer:** `applyButtonBarChange(groups, change)` exported from `ui-core/button-bar` (Q12). The three
  demos need it, and so does any consumer that keeps the resolved groups. Spark's library keeps its own model
  of a diff over a preset.
- **Announced:** each change (moved, hidden, shown, added, renamed, removed).
- **Touch.** Customize controls are at least 24px (WCAG 2.2 2.5.8), and 44px on a coarse pointer. Drag starts
  after the hold (S1). "Move to…" works by tapping.

### D8. Dock: `showDockPane`

`showDockPane(layout, pane, panes?, where?)` returns a new snapshot:

| The pane is | Result |
|---|---|
| closed | `openDockPane(layout, pane, panes, where)` |
| open, docked | its stack's `activePane` is the pane |
| open, in a floating window | the stack's and the window's `activePane` are the pane; the window's `zIndex` is `max(others) + 2` (the dock's own rule, floor 12) |
| a toolbar in a tray | unchanged |
| a toolbar in its own floating window | that window is raised |

- It is pure and does not focus anything. React's front has no methods, and the consumer focuses its own
  content.
- `openDockPane` does not change. Its "already open stays where it is" rule is in its doc comment
  (`closing.ts:133`) and tested ("leaves an open pane where it is", `closing.spec.ts:62`).
- **The z-index growth (F3).** Normalize compacts the floating windows' `zIndex` to `10 + rank` when one
  passes a ceiling below the overlays. The windows keep their order. A consumer's pinned order survives, but
  not its absolute value (Q13).
- It is re-exported from the four fronts' dock entries. Each front lists its exports explicitly.

### D9. Dock: `reconcileDockLayout`

```ts
reconcileDockLayout(saved: unknown, options: {
  panes: readonly string[];                 // the panes the app has now
  place?: (pane: string) => 'closed' | DockPaneAnchor | readonly DockPaneAnchor[];
  paneOptions?: DockPanesOptions;
}): { layout: DockLayoutSnapshot; dropped: string[]; added: string[] }
```

1. `toDockSnapshot` sanitises the input, and garbage becomes the empty layout.
2. **Drop.** Every pane not in `panes` goes, from the tree, the floating windows, the trays and `closed`. So
   does every repeat of a pane after its first place. Normalize then prunes what that empties.
3. **Add.** Each pane in `panes` that is neither open nor closed goes where `place` says. The default is
   `'closed'`.
   - `'closed'` adds a closed entry carrying the given anchors, so a later `openDockPane` puts it there.
   - Anchors open it through `openDockPane`. An anchor whose reference pane isn't open is skipped. When no
     anchor is left, the pane floats at `openDockPane`'s fallback.
4. **A pane the user cannot close** (`closable: false` in `paneOptions`) that the saved layout has closed is
   reopened through `place` (Q14).
5. No version field is needed. Pane-set changes are exactly what this handles.

- `place` is a callback, not a map, because Mercator's default place depends on the screen size.
- `dropped` and `added` let an app tell the user what changed.
- Clamping floating bounds to the viewport stays Mercator's (Q14).

### D10. The bar in a dock toolbar (item 3's "same menu")

- **No dock-owned menu** (F6). A toolbar pane whose content is a `button-bar` gets the bar's "More" menu.
  The dock's `overflowing` flag stays for any other content.
- **The contract:**
  - The bar's host has no `container-type`. A floating toolbar window is `max-content`, and a contained host
    has zero intrinsic width there.
  - Its strip has `min-width: 0`, so the dock's `flex-shrink` chain decides its width.
  - In a vertical tray the bar is `orientation: 'vertical'`, and the measurer works on heights.
- S6 measures all of this. The dock changes only if S6 shows that it must.

### D11. Accessibility

- **Roles and names.**
  - The bar is a toolbar with groups. The list is a list with button handles.
  - Every customize control has a localized name that includes the target's label ("Remove group File").
- **State.** `aria-pressed`, `aria-checked` and `aria-expanded` come from the snapshot.
- **Keyboard and pointer.** Every pointer gesture has a keyboard equivalent: Alt+Arrow, Alt+PageUp/PageDown,
  "Move to…". The demo pages document the keymap.
- **Focus.**
  - Focus survives the consumer's re-render, by key.
  - It survives a button moving into the menu: focus goes to "More".
  - A removed group sends focus to its neighbour.
- **One message, one channel.**
  - Moves and changes go to the live region.
  - Instructions go to `aria-describedby`.
  - A refused group name goes to `errorFeedback()`.
- **Reduced motion:** the preview's transitions honour `prefers-reduced-motion`.

## 5. API summary

| Entry | New | Changed |
|---|---|---|
| `@mintplayer/ui-core/sortable` | `SortableController` (engine), `sortable-list`, `SortableMove`, `DEFAULT_SORTABLE_MESSAGES` | — |
| `@mintplayer/ui-core/overflow` | `computeOverflowOrder`, `computeOverflowIds` (moved), `observeOverflow` | — |
| `@mintplayer/ui-core/priority-nav` | — | imports the math from `overflow`, and re-exports it |
| `@mintplayer/ui-core/button-bar` | `button-bar`, `ButtonBarGroup`, `ButtonBarButton`, `ButtonBarChange`, `applyButtonBarChange`, `DEFAULT_BUTTON_BAR_MESSAGES` | — |
| `@mintplayer/ui-core/dropdown-menu` | — | keeps an authored `menuitemcheckbox` and `menuitemradio` role |
| `@mintplayer/ui-core/dock` | `showDockPane`, `reconcileDockLayout` | normalize compacts `zIndex` |
| four front entries | the generated `sortable-list` and `button-bar`, and the dock functions re-exported | — |

Each front gets the components the compiler generates: Angular `bs-sortable-list` and `bs-button-bar`, React
and Vue `SortableList` and `ButtonBar`, Lit `mp-sortable-list` and `mp-button-bar`.

## 6. No-JS

- `sortable-list`: Tier 2. A plain readable list. No handle and no instructions until hydrated.
- `button-bar`: Tier 2. All buttons are rendered, disabled until hydrated. S7 decides how a one-row bar looks
  on the server: wrapped, or clipped with the "More" button hidden. Customize mode needs JS.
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

These override the proposals above where they differ. §4 is rewritten from them once the spikes have run.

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
  and goes to one row with "More".

### 8.3 What the spikes decided

The notes are in `docs/prd/spikes/issue-483/`.
- **S1:** touch drags the whole item through `touchmove` `preventDefault` after the hold. The page still
  scrolls on a quick swipe. Real phones are an owner check.
- **S2:** a keyed re-render loses focus in every engine, and WebKit has no `moveBefore`. The engine refocuses
  the moved element if it is still connected, and otherwise the item at `to.index`. The preview is an
  indicator plus a ghost in one top-layer popover, never transforms on the consumer's nodes.
- **S3:** `elementFromPoint` picks the list, so floating windows and the outer list's group headers resolve
  themselves. Item rects are cached per list. The index uses midpoints, by rows in a wrapping list.
- **S4:** every chord reaches the page in all three engines. A real Alt+Left, and NVDA, are owner checks.
- **S5:** overflowed buttons are **not rendered** in the strip. Hiding them breaks Bootstrap's joined
  borders. `computeOverflowIds` gains groups (an inner and an outer gap), exact to 0px. Groups are
  `flex: none`.
- **S6:**
  - #474's `flex: 0 0 auto` pane content kept the bar at its full width. Letting it shrink gives the bar the
    body's width.
  - Floating windows share the root stacking context with body overlays (1000 and up), so the `zIndex`
    compaction ceiling is 500. Above it, windows are renumbered `10 + 2 × rank`.
- **S7** runs on the real bar in M6: the wrapped server render, and the shift at hydration.

## 9. Tests (written first, plan M1)

Each new test is recorded red on `master`, failing on its defect or on the missing API, as #481's T1 requires.
A test that fails for another reason does not count.

- **The sortable engine (vitest, jsdom):**
  - the insertion index in vertical, horizontal and wrapping lists, and across two connected lists;
  - the registry by `connect`, and innermost-first across two levels;
  - `to.index` after removal, and nothing emitted for a drop in place;
  - `canDrop`;
  - Alt+Arrow, Alt+Home/End and Alt+PageUp/PageDown;
  - each `messages` string, Escape and `pointercancel`.
- **`sortable-list`:** an `*.aria.spec.ts` per front (list roles, the handle's name, the instructions only when
  hydrated). Extend the conformance lists in the same commit: attribute and ARIA passthrough, scoping, and
  no custom elements in fronts.
- **The overflow core:** priority-nav's `overflow.spec.ts` moves with the math. Add new cases for the leading
  gap and the vertical axis.
- **`button-bar`:**
  - the core: which buttons overflow, the menu's items, headers and dividers, roving, `aria-pressed`, and
    `menuitemcheckbox`;
  - focus moving to "More";
  - every `change` event;
  - `group-<n>`;
  - `applyButtonBarChange`, one case per change.
- **`dropdown-menu`:** an authored `menuitemcheckbox` keeps its role.
- **The dock** (in `closing.spec.ts` and `snapshot.spec.ts`):
  - `showDockPane`'s five cases;
  - compacting `zIndex` with the order kept;
  - `reconcileDockLayout`: an unknown pane dropped, a duplicate dropped, a new pane closed, a new pane at an
    anchor, an anchor to a closed pane falling back, a non-closable pane reopened, garbage made empty.
- **e2e, in the three demos:**
  - a pointer drag within a list and between lists (Chromium, Firefox, WebKit);
  - a touch-hold drag (Chromium touch emulation; S1 covers real devices);
  - a keyboard move and its announcement;
  - the bar at 390px, and its "More" menu;
  - customize mode: hide, show, rename, add, remove, "Move to…", Reset;
  - a dock toolbar's bar: its menu is not clipped;
  - `showDockPane` raises a floating window.

## 10. Mercator (MintPlayer.Spark#822)

After the release, Mercator replaces:
- `restoreToolLayout`'s four `null` paths with `reconcileDockLayout`, given the panes from its resolved preset
  and the user's changes (user-created tabs included). It keeps its own screen clamp.
- `withToolPaneShown` with `showDockPane`, which also raises a floating window.
- its tool windows' buttons with a `button-bar` per tool pane, and its toolbar rows with a `button-bar` per
  toolbar pane.
- customize mode's `change` events, recorded by Spark's library as the diff over the preset.
- Reset with the preset's bars plus the preset's dock layout, put through `reconcileDockLayout`.

## 11. Risks

- **Size.** Four pieces in one PR (one PR per task). The plan orders them so that each milestone builds on a
  finished one: overflow, then dock, then the engine, the list, the bar, and customize mode.
- **Drag in four fronts' keyed rendering** (S2): node identity and focus across an asynchronous consumer
  update.
- **Touch on real devices** (S1): emulation does not show iOS Safari's callout, text selection or scroll
  takeover.
- **Rendering three times.** The bar's measuring copy repeats the consumer's `iconTemplate` (S5).

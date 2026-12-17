# PRD — Dock: maximise and restore a pane or a floating window (#507)

Issue: [#507](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/507) · Plan:
[dock-maximize-507-plan.md](./dock-maximize-507-plan.md) · Spikes: `docs/prd/spikes/issue-507/` · Status:
**Accepted, 2026-12-17** (branch `feat/507-dock-maximize`). Three read-only investigators looked into it: one at the
layout model and its pure functions, one at the rendering (the docked area, the floating layer, the sheet), and one at
the behaviour (clicks, keys, drags, the announcer). The MintPlayer.Spark session proposed where maximise is offered.
**Grilled 2026-12-17:** the owner answered Q1–Q9 (§8). Spikes S1–S5 settle what can only be measured.
**Built 2026-12-17** (PR #508): §9 records what the spikes chose and where the build differs from this design.

Builds on [#494](./dock-auto-hide-494.md) (auto-hide: the strips stay over a maximised pane, and the slide-out opens
over it) and on [#493](./dock-tool-window-sizing-493.md) and [#498](./dock-late-layout-fit-498.md) (the fit, which a
hidden tree must not disturb).

## 1. The problem

MintPlayer/MintPlayer.Spark#900. Mercator (`@mintplayer/ui-core/dock` 1.20.0) shows a printed circuit board in 3D in a
floating tool window. It opens at the size of a list window, too small to look at a board. Making it big takes
dragging two corners, and the window then covers the toolbar trays. Nothing brings the old bounds back.

The same need comes up for any pane whose content is something to look at (a drawing, a preview, a chart) and for a
long list (Mercator's Points or Checks): the user wants it big for a moment, then the layout they had.

### 1.1 What other tools do

- **Visual Studio.** A floating window's title bar double-click maximises it, as on the desktop; Ctrl+double-click
  toggles a window between floating and its last docked place
  ([window layouts](https://learn.microsoft.com/en-us/visualstudio/ide/customizing-window-layouts-in-visual-studio),
  [dock and float](https://devblogs.microsoft.com/visualstudio/easily-dock-and-float-tool-windows/)).
  Shift+Alt+Enter is the IDE's full screen.
- **VS Code.** "View: Toggle Maximize Editor Group" maximises an editor group (the group with its tabs), and a
  double-click on an editor tab can do the same; the bottom panel has a maximise chevron
  ([custom layout](https://code.visualstudio.com/docs/configure/custom-layout)).
- **JetBrains.** Double-clicking a tool window's tab maximises it; "Hide all tool windows" gives the editor the room.
- **Eclipse.** Double-clicking an editor's or a view's tab maximises it.

The common shape: the **tab group** is the unit, the **double-click** is the fast path, and the restore is the same
gesture.

## 2. What the code does today (read at master `05ec7241f`)

All paths are under `libs/mintplayer-ui-core/dock/src/` unless they say otherwise.

| Area | Today | Consequence |
|---|---|---|
| Layout | `DockLayout` holds `root`, `floating`, `toolbars`, `closed`, `autoHidden` and the one-shot `reveal` (`dock-layout.ts:126-138`). A stack has `panes`, `activePane`, `recent` and **no id** (`:14-30`). A floating window has `bounds` (`left`, `top`, optional `width`/`height`), `zIndex`, `root`, `activePane`, `tray` (`:44-69`). Nothing mentions a maximise or earlier bounds. | The maximise is named by a pane, as the anchors and `reveal` are. |
| Intake | `toDockSnapshot` and `cloneDockSnapshot` copy field by field (`core/snapshot.ts:76-105`). `normalizeDockSnapshot` builds its result fresh; `placed` is every pane in the docked tree and the floating windows (`:240`); `autoHidden` is normalized against it (`:247`, `:257`). `normalizeFloatingLayout` copies only the window fields it lists (`core/layout-tree.ts:490-497`). | A new field is dropped silently unless every one of them carries it (#474 §2.2, #494 §2). |
| Pane gates | `dockPaneAllows` knows `closable`, `movable`, `floatable` (`core/panes.ts:36-42`); `canAutoHide` is its own helper (`core/auto-hide.ts:83`). | `maximizable` joins them. |
| Show, open, close | `openDockPane` and `showDockPane` are pure (`core/closing.ts:177`, `:208`); the core adopts their result (`dock.core.ts:3239-3256`). `closeDockPanes`, `autoHideDockPane` and `reconcileDockLayout` end in normalize. | Closing and auto-hiding drop a stale maximise for free; opening and showing must decide whether to restore. |
| Docked area | The root is a 3×3 grid: trays around `docked` (`styles/dock.scoped.scss:11-25`). `.dock-docked` is a grid too: strips around a `tree` cell, z-index 0 (`:48-63`). The slide-out shares the tree cell at z 50 (`:1083-1086`). | A maximised stack can cover the tree cell and stay below the slide-out, so the strips keep working. |
| Floating layer | `inset: 0` over the **whole root**, z 5 (`scss:224-229`). A window's place is `--dock-left/top/width/height` from `floatingView`, clamped to `hostSize`, the whole root (`dock.ts:817-850`; `dock.core.ts:450`). | Today a window may cover the trays. A maximised window needs the docked area's box, which the floating layer does not know. |
| Pane hosts | Made once per pane, seated by `seatPaneHosts` into `[data-dock-pane-body]`, or parked in `display: none` (`dock.core.ts:3043-3053`). `verifyIntegrity` expects every pane rendered once (`:3088-3099`). | Re-rooting the rendered tree would park every other pane: scroll lost, iframes reloaded, integrity broken. The tree must stay rendered. |
| Sizes | The #493/#498 fit measures the rendered splits (`dock.core.ts:1086-1114`, `:1141-1189`); the splitter rescales panels from its ResizeObserver (`libs/mintplayer-ui-core/splitter/src/splitter.core.ts:254-281`). | Whatever hides the tree must not change what they measure, or restoring would not give back the same weights. |
| Intersections | The handle layer is z 120, above the docked area; it is not rendered while a slide-out is open (`dock.ts:1090-1091`). | Same rule while a docked stack is maximised. |
| Captions | Tool caption: title button, pin, × (`dock.ts:748-753`, `templates/dock-node.view.vue:31-32`). Floating caption: title and × (`dock.ts:883-885`, `templates/dock-manager.view.vue:63`). Clicks route by class in `onClick` (`dock.core.ts:2869-2910`); `onPointerDown` keeps a list of buttons that must not start a drag (`:2803`). | The new button is a sibling of the pin, and joins that list. |
| Floating drag | A press on a non-toolbar window's chrome starts the drag **on the press**, with no threshold (`dock.core.ts:2827-2835`, `beginFloatingDrag` `:1406`). | "Drag restores first" cannot restore on the press: the second press of a double-click would restore. |
| Double-click | `onDblClick` handles intersection handles and a floating **toolbar** window's caption, which docks it back (`dock.core.ts:2928-2937`; README; `dock-tools.spec.ts:263-272`). Nothing else. | Free on tabs, tool captions and tool or document windows. The toolbar's double-click stays. |
| Context menu | The dock has none. ui-core has a `context-menu` directive (right-click, Shift+F10, the ContextMenu key; panel in a body host; `libs/mintplayer-ui-core/context-menu/src/context-menu.component.ts`); the file manager renders its own menu from its core instead. | S5 picks one. |
| Keys | The root's `onKeyDown` runs in the **capture** phase (`dock.core.ts:2944`, `:3218`): move mode, tab Delete and arrows, toolbar move, slide-out Escape. Shift+Alt+Enter is free (`isMoveKey` rejects Alt, `:2941`; tabs ignore Enter, `:2563`). Pane content sits inside the root. | A shortcut on the capture phase would beat the app's own handler. S4. |
| Labels, announcements | `DockLabels` (`dock.ts:51-175`), localized through the `labels` input; `announce()` as auto-hide, pin and close do (`dock.core.ts:731`, `:745`, `:1613`). | New labels and two announcements. |
| Tests | Pure: `core/auto-hide.spec.ts`, `showing.spec.ts`, `closing.spec.ts`, `layout-tree.spec.ts`; Lit: `libs/mintplayer-web-components/dock/src/mp-dock-manager.spec.ts`, `.aria.spec.ts`; e2e: `apps/ng-bootstrap-demo-e2e/e2e/dock-auto-hide.spec.ts`, `dock-keyboard.spec.ts`; React and Vue `dock-483`, `dock-485`, late layout. | A maximise spec mirrors each. |

## 3. Goals

- **G1.** A docked stack, a document or a tool, can be maximised to the docked area's tree cell and restored, by
  pointer and by keyboard. The rest of the tree is hidden and unchanged.
- **G2.** A floating window can be maximised to the docked area and restored to the bounds it had.
- **G3.** Restore gives back exactly what was there: tree, weights, active tabs, floating bounds.
- **G4.** The maximised state is part of the layout: saved, restored and normalized like the rest, and understood by
  the open, close and show functions.
- **G5.** The same tree in SSR and on the client, in all four fronts.

## 4. Non-goals

- **Full screen** (the browser's Fullscreen API). Mercator adds it for its 3D view itself. A maximise stays in the
  page.
- **Maximising a toolbar,** or an auto-hidden pane's slide-out (it closes as soon as focus leaves it).
- **Resizing a maximised floating window.** As on the desktop, it is restored first.
- **App items in the dock's context menu.** The menu carries the dock's own commands (§5.4, Q6).
- **A new output.** `layoutChange` carries every maximise and restore (Q8).
- **Animation.**

## 5. Design

### 5.1 The layout

**D1. Two fields, no pixels.**

```ts
export interface DockLayout {
  // root, floating, toolbars, closed, autoHidden, reveal …
  /** A docked pane whose stack fills the docked area (#507). The rest of `root` is hidden, unchanged. */
  maximized?: string;
}

export interface DockFloatingStackLayout {
  // id, bounds, zIndex, root, activePane, tray …
  /** The window fills the docked area (#507). `bounds` stay where they were: they are what restore gives back. */
  maximized?: boolean;
}
```

- **The tree is the restore state.** A docked maximise changes nothing in `root`; restoring clears one field. A
  floating maximise leaves `bounds` alone; restoring clears the flag. Nothing has to be copied aside, so nothing can
  drift from what it copies.
- **No pixels** (#474 D13): the maximised box is the docked area, measured or laid out at render time, never stored.
- **Intake carries both**: `toDockSnapshot`, `cloneDockSnapshot`, `normalizeDockSnapshot` and
  `normalizeFloatingLayout`.
- **Normalize drops** a docked `maximized` that names a pane not in `root` (closed, floating, auto-hidden, in a tray or
  unknown), or whose stack is the whole tree (nothing to hide). It drops a floating `maximized` on a toolbar window.
  So a stored layout that names a pane the app no longer has loses its maximise, as the issue asks.

**D2. The unit is the stack, docked, and the window, floating.** A docked maximise shows the stack holding the pane,
with its tabs; switching tabs keeps it maximised, as in VS Code and JetBrains. `maximized` names a pane of the stack
(the one maximised, or a stack-mate after a close; D9). A pane in a floating window maximises its window: a window
can hold a split, and its caption is the window's.

**D3. One docked maximise; each floating window on its own.** Maximising another docked stack moves the maximise.
Floating windows maximise independently, and keep their z-order: raising one brings it to the front as now.

### 5.2 Where a pane may be maximised

**D4. Everywhere a user can put a pane** (Spark's option D, Q1): a docked document stack, a docked tool stack and a
floating window. Not a toolbar, not a slide-out. Where a pane sits is the user's choice (the 3D view floats today and
may be docked tomorrow), so the gesture works wherever it is.

**D5. The gate and the button.**
- **`maximizable?: boolean`**, default `true`, `false` for a pane that must never take the room: no gesture, no
  shortcut, and the pure functions refuse it. A stack or window is maximisable when **every** pane in it is (as
  `canAutoHide`, #494 D15), and toolbars never are.
- **The caption button is opt-in** (Q2): `maximizeButton?: boolean`, default `false`. Small palettes (Draw, Modify,
  Layers) do not need a third button beside the pin and ×, and their captions are tight. The double-click, the context
  menu and the shortcut work on every maximisable pane; the button appears where the active pane asks for it.
- **A docked stack that is the whole tree** has nothing to hide: no button, and the gesture does nothing.
- **`chrome: 'none'`** has no caption and no tabs: the shortcut and the pure functions only, as the issue says.

### 5.3 How it renders

**D6. A maximised docked stack covers the tree cell; the tree stays rendered and hidden.**
- `.dock-docked` carries `data-maximized`; the tree is `visibility: hidden` (out of the tab order, the accessibility
  tree and `elementsFromPoint`, while still laid out at its real sizes); the maximised stack is visible and fills
  the tree cell.
- **S1 picks how the stack fills it** (it chose in place, §9): lifted in place (absolute against the tree root, its ancestors' `position`
  overridden) or shown in a maximise layer like the slide-out (its host moved there). The test is the same for both:
  every weight and every panel size is unchanged after maximise, browser resize and restore, including a
  `size: 'auto'` pane and a layout that arrives late (#498); scroll, focus, an iframe and a canvas keep their state;
  `verifyIntegrity` holds.
- **Re-rooting the rendered tree is rejected** (§2, Pane hosts).
- **The strips and trays stay**, and the slide-out (z 50) opens over the maximised stack. **Floating windows stay**
  where they are, above it. **The intersection handles are not rendered** while a docked stack is maximised, as while
  a slide-out is open.
- **The server renders it** from the layout: a stored maximise shows maximised on first paint, with no JS (Tier 2).

**D7. A maximised floating window fills the docked area.**
- Its box is `.dock-docked`'s: inside the trays, never over one, and over the strips (Q4). It follows the docked area
  when the browser window is resized or a tray appears or empties.
- **S2 picks how** (it chose CSS, §9): pure CSS (the floating layer laid on the root's grid, so a maximised window takes the `docked`
  area; correct on the server's first paint) or a measured box in visual state, emitted as custom properties.
- Its resize handles are not rendered while maximised. Its stored `bounds` are untouched; restore shows them.
- **What it covers is `inert`** (Q9): the docked area (tree, strips, pane content) and every floating window below it
  in z-order. The trays and the windows above it stay live. The pointer cannot reach covered content, so neither may
  Tab, `focus()` or a screen reader. The server writes the attribute too, so the first paint is right.

### 5.4 Gestures

**D8. Every gesture has a keyboard path.**

| Gesture | Where | Notes |
|---|---|---|
| **Button** (opt-in, D5) | Tool caption, beside the pin and ×; floating caption, before the ×; a document stack, at the end of its tab row, outside the strip that scrolls (Q2) | Drawn by a `::before` mask, as the pin is. Joins `onPointerDown`'s no-drag list |
| **Double-click** | A document tab, a tool tab, a tool caption's title, a floating tool or document window's caption | Not a floating **toolbar**'s caption: that still docks it back. S3 checks it against the drag arming and touch |
| **Context menu** | Every tab, a tool caption's title, a floating tool or document window's caption: right-click, Shift+F10, the ContextMenu key | Maximize or Restore, Move, Float, Auto-hide, Close, each where the dock allows it today (Q6). **Move** starts keyboard move mode on the pane, with focus back on its tab or caption. **Float** does what move mode's F does: a cascade from the dock's top-left, a tool at its content's size, a document at 320×200 (`dock.core.ts:2712-2716`). S5 picks how it is built (a dock-owned menu, §9) |
| **Shortcut** Shift+Alt+Enter | The focused pane: anywhere in a docked stack or a floating window | Visual Studio's full-screen key. Handled in the **bubble** phase and skipped when `defaultPrevented`, so an app's own binding wins (S4). Not in move mode, where Enter commits |
| **No Escape** (Q5) | | Pane content owns Escape: Mercator cancels a drawing command with it |

### 5.5 Behaviour

**D9. What restores, and what keeps the maximise.**

| Event | Docked maximise | Floating maximise |
|---|---|---|
| Button, double-click, menu, shortcut, `restoreDockPane` | Restores | Restores |
| Closing a tab of the maximised stack, others left | Kept; `maximized` moves to a stack-mate (Q3) | Kept |
| Closing the stack's last pane, auto-hiding it, or it leaving the tree | Dropped (normalize) | Dropped with the window |
| `openDockPane` / `showDockPane` of a pane docked **outside** the maximised stack | Restores first, so the pane shows where it belongs | Restored when it covers the pane (Q9) |
| The same, for a pane **in** the maximised stack, a floating pane or an auto-hidden pane | Kept (the slide-out opens over it) | Restored when it covers the pane, its window or its strip (Q9); else kept |
| A drag that starts on the maximised stack (tab or caption, pointer or move mode) | Restores when the drag starts, past its threshold. **As built** (§9): move mode restores at its start; a pointer drag restores when the pane leaves the stack, so a reorder of its tabs keeps it | Restores past the threshold; the window comes back under the pointer at the same place in its caption, as on the desktop |
| A drag that starts elsewhere | Kept while it moves; **a drop that docks into the tree restores first** (Q7) | Kept while it moves; a drop that docks into the tree restores every window covering it (Q9) |
| A layout the app hands in | Whatever it says | Whatever it says |

The issue said "closing the maximised pane restores the layout". Q3 made the stack the unit, so that holds for the
stack's last pane; closing one tab of several keeps the maximise, as in VS Code.

**While a docked stack is maximised, a drag offers only what is visible** (Q7): the maximised stack's five zones and
the edge guides. A drop in its centre joins it as a tab and keeps the maximise; any other drop that docks restores
first, then docks. Keyboard move mode offers the same targets (S3 checks today's candidate list).

**D10. A maximised floating window's caption arms its drag.** Today the window drag starts on the press (§2). For a
maximised window it waits for the threshold (`MOUSE_DRAG_THRESHOLD_PX`, the touch slop on touch), so the second press
of a double-click does not restore it and the double-click can.

**D11. Focus.** Maximising by keyboard or pointer keeps focus where it is (it is in the stack). Maximising through the
API moves focus into the maximised stack only when it was in a part that is now hidden; a hidden element must not
hold it. Restoring leaves focus alone.

### 5.6 Accessibility

- **The button** is a `button` labelled "Maximize {title}" or "Restore {title}". The label carries the state, as the
  pin's does (#494 D13): no `aria-pressed`.
- **The hidden tree** is out of the tab order and the accessibility tree (`visibility: hidden`), never `aria-hidden`
  over a focusable node.
- **Covered content is `inert`** (Q9): whatever a maximised floating window covers, so focus never lands on a control
  nobody can see (WCAG 2.2 2.4.11, and this repo's "hidden from both trees" rule).
- **The maximised stack** keeps its `region` and its name. A maximised floating window keeps `role="dialog"`.
- **Announcements**, one channel each: "{title} maximized.", "{title} restored." Only a gesture announces; a restore
  that an open or a drop causes says nothing of its own. The announcement does not name the restore key (Q5).
- **Labels** are `DockLabels` entries (`maximize`, `restore`, `maximized`, `restored`, and for the menu `paneMenu`,
  `menuMaximize`, `menuRestore`, `menuMove`, `menuFloat`, `menuAutoHide`, `menuClose`), localizable like the rest.
  The defaults use the platform's spelling ("Maximize"), as the API's names do.
- **The keymap** goes in the README and on the demo page.

### 5.7 API

**D12. Pure functions** beside the auto-hide ones, exported from the dock entry:
- `maximizeDockPane(layout, pane, panes)`: maximises the docked stack or the floating window holding `pane`; returns the
  layout unchanged when it may not;
- `restoreDockPane(layout, pane, panes)`: restores that stack or window;
- `restoreDockLayout(layout, panes)`: restores everything, docked and floating;
- `dockMaximizedPane(layout)`: the docked `maximized` pane, or `null`;
- `isDockPaneMaximized(layout, pane)`: whether the stack or window holding `pane` is maximised.

The issue named the first three; `restoreDockPane` and `isDockPaneMaximized` follow from D3 (each floating window
on its own) and match `isDockPaneAutoHidden`.

**D13. No new output.** `layoutChange` carries every change, and `dockMaximizedPane` reads it; an app that keeps its
own button reads its state from there. #494 Q7 decided the same for auto-hide.

### 5.8 Cross-cutting

- **No-JS: Tier 2.** The server renders the maximised layout; the buttons are `disabled` until hydrated, as the pin is.
- **Fronts.** New markup in `templates/dock-manager.view.vue` and `templates/dock-node.view.vue`; the compiler
  generates all four fronts.
- **Zoneless** (#498): anything that measures after a maximise waits on the render (a ResizeObserver on
  `.dock-docked`), never on a frame. As built, nothing measures: S1 and S2 are pure CSS.

## 6. Decisions

| # | Decision | Rejected |
|---|---|---|
| D1 | A top-level `maximized` pane and a `maximized` flag per window; the tree and `bounds` are the restore state | A copy of the hidden tree or the old bounds: two sources that can drift. A flag on the stack: stacks have no id, and #494 D1 rejected flags in the tree |
| D2 | The stack (docked) and the window (floating) are the unit | The pane alone: a tab switch would restore, unlike every IDE |
| D4 | Maximise works wherever the pane sits | Main region only, or docked only: the gesture would seem to break when the user moves the pane |
| D5 | Gate by `maximizable`, show the button by `maximizeButton` | A button on every caption: a third button on every palette |
| D6 | The tree stays rendered and hidden | Re-rooting: parks every other host |
| D8 | Shift+Alt+Enter in the bubble phase; no Escape | The capture phase: beats the app's own keys. Escape: the app's |
| D7 | A maximised floating window takes the root's `docked` area, and what it covers is `inert` | The tree cell only: slide-outs would open under it. Covered but focusable: Tab lands where nobody can see |
| D10 | A maximised window's caption drag waits for the threshold | Restoring on the press: breaks the double-click |
| D13 | No new output | `paneMaximized`: removing an output later breaks consumers |

## 7. Risks

- **Sizes that move while hidden.** If anything re-measures the hidden tree (a `size: 'auto'` panel whose content is
  lifted out, a splitter observer, a late fit), restore no longer gives back the same weights. S1 measures it, and a
  spec compares the layout before and after.
- **The floating layer.** If S2 picks CSS, every floating window's containing block changes. The floating e2e and the
  #485 measuring rule must hold.
- **Drop targets in the hidden tree.** `visibility: hidden` takes them out of `elementsFromPoint`, but the edge guides
  and keyboard move-mode candidates come from the layout. D9 restores before a drop that docks; move mode on the
  maximised stack restores first; S3 checks that move mode from a floating window lists no hidden stack.
- **Double-click against drags.** A tab arms a drag on the press, a floating caption starts one; a double-click must not
  move anything (S3). Touch double-tap is S3's too.
- **The shortcut.** Alt+Shift switches the input language on Windows, and some layouts use AltGr; S4 checks the chord
  in three engines.
- **The context menu** brings an overlay into the dock: a body host outside the root, and #494's rule that focus
  leaving closes a slide-out (S5).
- **Touch and the context menu.** A long-press on a tab starts a drag (#474's touch rule), and Android fires
  `contextmenu` on the same long-press. If S3 and S5 find no clean split, touch reaches maximise through the button and
  a double-tap only, and the README says so.
- **Restoring by an invisible gesture** (Q5). With no Escape, a pane without the button restores by the double-click,
  the menu or the shortcut only.
- **Coverage.** The model is pure `core/*` functions with specs, where the gate sees them.

## 8. Questions answered (2026-12-17)

Answered by the owner in a grill. The spikes settle how. A spike that contradicts an answer goes back to the owner.

| # | Question | Answer | Why |
|---|---|---|---|
| Q1 | Where can a pane be maximised: the main region only; also docked tools; all three; or all three with an opt-in button? | **All three, the button opt-in** (D4, D5): docked documents, docked tools and floating windows; never a toolbar or a slide-out | The MintPlayer.Spark session's proposal, taken by the owner. Where a pane sits is the user's choice: the 3D view floats today and may be docked tomorrow. A button on every caption crowds the small palettes |
| Q2 | The button's option, and where a document stack's button goes | **`maximizeButton?: boolean`**, default `false`; `maximizable: false` wins. A document stack's button ends its tab row, outside the strip that scrolls (`dock.scoped.scss:550-559`) | A plain gate and a separate display choice. Rejected: `maximizable: 'button'` (`true` would read "yes" and mean "no button"); no button on documents (Mercator wants one on the drawing); always on floating windows (a floated palette would get one). Accepted cost: a new row around every document stack's strip, and a button that follows the active tab |
| Q3 | The stack or the pane, and closing a tab | **The stack** (D2): switching tabs keeps the maximise; closing one tab of several keeps it, `maximized` moving to a stack-mate; closing the last restores | As VS Code's editor group. Rejected: restoring when the tab maximised from closes (depends on a tab the user can no longer see); the pane alone (no switching between two drawings while maximised) |
| Q4 | Does a maximised floating window cover the auto-hide strips? | **Yes** (D7): it takes the root grid's `docked` area, over the strips | Settled by the sheet, not a spike: `.dock-docked` is `position: relative; z-index: 0` (`dock.scoped.scss:48-58`), its own stacking context, so a slide-out inside it never paints above the floating layer (`:224-229`). Strips left free would open slide-outs under the window. The tree cell is also a track of `.dock-docked`'s grid, out of reach of pure CSS from the floating layer. The owner: in Mercator the important tools are out of reach while the 3D view fills the room anyway. Rejected: moving the slide-out to the root (undoes #494 D7); a window that drops a layer while a slide-out is open |
| Q5 | Does Escape restore? | **No** | Mercator uses Escape in its content (a lasso, the in-place text editor, the plot window pick, `drawing-viewer.component.ts:1407`, `:2707`, `:3249`), and the pick's handler on `document` calls no `preventDefault`. Rejected: Escape on the dock's own controls only (rarely used, a third Escape rule). The announcement does not name the restore key |
| Q6 | What does the context menu hold? | **Maximize/Restore, Move, Float, Auto-hide, Close**, each where allowed (§5.4) | Shift+F10 is the only discoverable keyboard path on a pane without the button. Move makes keyboard move mode findable. Float does what move mode's F does |
| Q7 | A drag from elsewhere while a docked stack is maximised | **Keep the maximise while dragging; only visible targets; a drop in the maximised stack's centre keeps it, any other docking drop restores first** (§5.5) | Moving the floating 3D view must not un-maximise the drawing under it. Accepted cost: no drop beside a hidden palette, and the layout reappears at the drop |
| Q8 | A new output, or `layoutChange` alone? | **`layoutChange` alone** (D13) | One value, one channel, as #494 Q7. An output can be added later; removing one breaks consumers |
| Q9 | Keyboard focus in what a maximised floating window covers (raised by Q4) | **Covered means `inert`** (D7): the docked area and the windows below; `openDockPane`, `showDockPane` and a docking drop restore the window(s) covering their pane (§5.5) | The pointer cannot reach it, so Tab, `focus()` and a screen reader may not either. Rejected: restoring when focus enters covered content (one Tab out of the 3D view would shrink it); leaving it focusable (a screen reader reads a layout nobody sees). Accepted cost: an app's `focus()` into a covered docked element does nothing; with two maximised windows the lower one waits for the top one's restore |

## 9. As built

Where the build picks between the options above, or differs from them.

- **S1: lifted in place.** The maximised stack is `position: absolute; inset: 0` against the tree root, and the
  splitter panes on its path (`:has()` on `data-maximized-path`) drop their `position: relative`. The tree keeps
  its sizes under `visibility: hidden`, so a restore is exact (measured in Chromium and Firefox).
- **S2: pure CSS.** The floating layer spans the root grid as a subgrid, and a maximised window takes the `docked`
  area. Nothing is measured, so the server's first paint is right and a resize needs no observer.
- **A pointer drag from the maximised stack restores when the pane leaves the stack, not at the threshold** (D9's
  row "a drag that starts on the maximised stack"). A drag along its own tab strip is a reorder and keeps the
  maximise; restoring at the threshold would move the strip under the pointer mid-reorder. While the drag lasts it
  sees what can be seen: the maximised stack's zones and the edge guides. A drop elsewhere, a tear-off and a drop
  on an edge restore first. **Move mode (M) and a maximised window's caption drag restore at their start**, as
  designed.
- **Move mode offers only what can be seen.** Under a maximised window, no docked stack and no covered window;
  under a docked maximise, the maximised stack alone of the docked ones. Since M on the maximised stack or window
  restores it first, the pane's own place is never what hides the targets.
- **What else uncovers.** Besides `openDockPane`, `showDockPane` and a docking drop, Back and Forward (which bring a
  pane forward) and a slide-out opening clear what would hide their pane. A window floated out of a maximised one
  (the menu's Float, move mode's F) is raised above it, and a window maximised from the keyboard or the menu comes
  to the top, as a press would bring it.
- **A tear-off from a maximised stack** takes the size of the stack's place in the tree, not the docked area's,
  and comes away under the pointer at the same place across the stack.
- **A maximised window keeps its measured size.** `measureSizes` skips it, so a window sized by its content
  restores at the size it had.
- **D11's focus rule** moves focus out of a part a maximise hides into the covering window's active pane, else the
  maximised stack's front pane (its tab, caption or title, whichever it has).
- **The menu** is built in the dock (S5): a `menu` of `menuitem` buttons with a roving tab stop, opened at the
  pointer or under the control, closed by Escape, Tab, a press or focus outside it. The browser's own menu stays
  away on a right-click over a tab or caption, and on the event that follows Shift+F10. Its items are derived in the
  view (`dockMenuCommands`), so the visual state holds only `{ pane, x, y, active }`.
- **The menu's Float** is offered for a docked pane and for a pane in a window with other panes (S5 said docked
  only): both are what move mode's F does. A window's only pane has nowhere new to float to.
- **The maximised window's drag** (S3) keeps the place the *press* had on the window, not the place where the
  threshold was crossed; otherwise the window lands offset by the threshold's travel.
- **`maximizable` has its own helper**, `dockPaneCanMaximize` (`core/panes.ts`), as `canAutoHide` has, instead of
  joining `dockPaneAllows`: the gate holds for a whole stack or window, never for one pane's gesture.
- **The pure functions** of D12 are exported from every front's `dock` entry, beside the auto-hide ones.
- **A fix found on the way:** `debugLayoutIntegrity` reported a pane a Lit front had not rendered yet (at attach,
  and after a keyboard move from a window into a docked stack), because Lit renders each nested element in a
  microtask of its own and the dock's observer woke between them. A missing pane is now an error only when a frame
  later it is still missing.

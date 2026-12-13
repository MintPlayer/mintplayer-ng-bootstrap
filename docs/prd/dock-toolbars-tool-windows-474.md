# PRD — Dock: toolbars, toolbar trays, tool windows, pane options, and two bugs (#474)

Issue: [#474](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/474) · Plan:
[dock-toolbars-tool-windows-474-plan.md](./dock-toolbars-tool-windows-474-plan.md) · Spikes:
`docs/prd/spikes/issue-474/` · Status: **Accepted and implemented, 2026-12-04** (the plan's "As built" lists the refinements).
- The open questions Q1–Q6 were answered the same day, from what Mercator needs (§8). The answers
  changed D2, D10 and D18.
- Spikes S1–S6 ran the same day. Their notes are in the spike folder.
- The spikes refined D10, D13, D14, D15 and D16. Each section says what changed ("S1:", "S3:" …).
- The owner asked for implementation straight after the spikes, so there was no separate grill.

Companion change in MintPlayer.Spark: Mercator (`apps/Mercator`) adopts the release and deletes the
workarounds listed in §9.

## 1. The problem

Mercator (MintPlayer.Spark, live at mercator.mintplayer.com) is a CAD editor built on
`<bs-dock-manager>` 22.35.0. Its layout has:
- the drawing, docked;
- a toolbar, docked above the drawing;
- tool windows (palettes of icons) that float over the drawing or dock beside it;
- a status bar.

The dock's stacks, splits and floating windows cover most of that. Mercator works around the rest
with:
- CSS `:has()` rules with `!important` that override the splitter's inline sizes;
- pixel constants measured off the dock's chrome;
- edits to the layout snapshot in the consumer.

Two of the gaps are bugs in the dock itself (§2, gaps 4 and 8). The issue lists ten gaps and gives
each a priority: must, should or could. This PRD covers all ten, as one design.

## 2. What the code does today (read at master `b57690c01`)

All paths are under `libs/mintplayer-ui-core/dock/src/` unless they say otherwise. The three
investigations behind this section read the code and ran nothing. The two bugs have no separate repro
here yet; M1 of the plan records them red.

### 2.1 The two bugs, confirmed

**Gap 8: a layout that changes only its weights never reaches the screen.**
- `adopt` (`dock.core.ts:1744-1751`) normalizes the consumer's layout and calls `setState`, nothing
  more.
- The only path from weights to the splitter's pixels is `pushSplitSizes` (`:497-521`). It runs only in
  the frame that `afterRender` schedules (`:1691-1701`).
- `afterRender` runs at attach (`:1756`) and when the MutationObserver fires. The observer watches
  `childList` and the `data-dock-pane-body` attribute only (`:1709`).
- A split's weights are never rendered into the DOM: its bag holds `class`, `data-path` and
  `data-direction` only (`dock.ts:447`). So a new layout with the same tree shape mutates nothing, and
  the splitter keeps its old pixels.

**Gap 4: a floating window holding a split.**
- The window's × closes the whole window. `closeFloatingPane` (`dock.core.ts:857-864`) calls
  `removeFloatingAt`.
- `floatingTitle` (`dock.ts:186-190`) names only the active pane, or else the first one. That one name
  feeds the caption, the ×'s `aria-label` (`dock.ts:493`) and the announcement (`dock.core.ts:860-863`).
- The core has two events: `layoutChange` and `paneActivated` (`dock.core.ts:90-93`).
  - `layoutChange` is the change channel of the `layout` model. It is not a manifest output.
  - `paneActivated` is the only declared output (`dock.component.ts:28-30`).
  - There is no close event.
- **Correction to the issue:** a window dropped on another window's edge does not always split that
  window's root. It splits the *target stack* (`handleFloatingStackDrop`, `dock.core.ts:1368-1373`,
  through `dockNodeBeside`). The two are the same only when the window holds a single stack.
- The drop never writes the target window's `bounds`. `dockNodeBeside` either splices the new node
  into a parent split with the same direction (`insertWeight`, 1/n) or wraps the stack in a new split
  with `sizes: [0.5, 0.5]` (`core/layout-tree.ts:142`). Either way the existing content shrinks.

### 2.2 Facts that shape the design

| Area | Today | Consequence |
|---|---|---|
| Drag sources | `onPointerDown` (`dock.core.ts:1556-1587`) delegates by class: close → resizer → floating chrome (`beginFloatingDrag`) → intersection → `.dock-tab[data-pane]` (`armPaneDrag`). | A thumb, a caption and a content handle are new `closestOwn` branches. A content handle resolves its pane from the nearest `.dock-pane-content[data-pane]` (`:245`). |
| Keyboard move mode | Armed by M in the capture `onKeyDown`, only while a `.dock-tab` has focus (`:1418`). T/R/B/L/F map at `:1547`; the arrows cycle candidates (`:1449`). | The thumb, the caption and the handle need the same entry. The edges and the trays need candidates of their own. |
| Closing | Only a floating window can be closed (its ×). A docked pane has no close at all. | Closing docked panes is new: the tool caption's × (D7). |
| Pane hosts | `syncPaneHosts` makes one `div.dock-pane-content` per pane and never removes it (`:237-249`). `seatPaneHosts` moves each host into its body or into `.dock-parking` (`:1658-1669`), which is `display: none` (`styles/dock.scoped.scss:51-53`). | A closed pane's content survives a reopen. An inactive pane cannot be measured. |
| Slot | `pane` gets `{ pane: string }` only (`templates/dock-manager.view.vue:13,48`). | Gap 10 extends the args. |
| Titles | `layout.titles` through `dockTitle` (`dock.ts:182`). | A persisted layout carries display strings. |
| Snapshot intake | `toDockSnapshot`, `cloneDockSnapshot` and `normalizeDockSnapshot` (`dock.ts:134-175`) each rebuild an object from `root`, `floating` and `titles` only. `normalizeFloatingLayout` forces a width ≥ 160 and a height ≥ 120 (`core/layout-tree.ts:347-350`). | Any new key (`toolbars`, `closed`) is dropped silently unless all three carry it. An "auto" width is turned into 320. |
| Weights | `normalizeSizesArray` turns any non-finite entry into 0 (`core/sizes.ts:30`). The same-direction flatten multiplies weights (`core/layout-tree.ts:250-276`, normalize PRD: multiplicative merge). `insertWeight`, `pushSplitSizes`, `splitResizeEnd` (`dock.core.ts:1727-1741`) and `equalizeAtDivider` (`core/intersection-sizing.ts`) all assume numbers. | `sizes: (number \| 'auto' \| {px})[]` would break normalize, the flatten, the intersections and the write-back. See D13. |
| Splitter | Sizes are pixels held by the engine. Each pane gets `flex: 0 1 auto` plus an inline px size (`splitter/src/splitter.core.ts:151-160`). A ResizeObserver rescales **every** pane in proportion (`rescaleSizes`, `splitter/src/splitter.ts:163-170`). `minPanelSize` is one number per splitter. It is enforced in `dragSizes` and `keySizes` (`:108-155`) but not in `rescale`. There is no maximum. Every divider is live and focusable (`:101`). The panel component has no inputs (`splitter/src/splitter.component.ts:43-46`). | A fixed, content-sized or non-resizable panel is a **splitter** feature first. The dock's `:minPanelSize="48"` (`templates/dock-node.view.vue:16`) and `MIN_PANEL_PX = 48` (`dock.core.ts:119`) are the two places that hard-code the dock's minimum. |
| Drop targets | `findStackAtPoint` (`dock.core.ts:403-412`) finds stacks only. One 3×3 joystick is centred on the hovered stack (`:458-490`). `DropZone` is relative to a target (`core/types.ts:16`). | Edge guides need a new zone type, a view of their own and a root-level tree operation. |
| Floating bounds | CSS custom properties `--dock-left/top/width/height` (`dock.ts:480-486`). They are clamped at render against `visual.hostSize` and never written passively (`docs/prd/dock-floating-pane-bounds.md` §3, "keep intent, derive render"). Windows render inside the dock, in `.dock-floating-layer`, not in a body host. | Auto size must follow the same rule: it is derived at render and never written back (D16). |
| Methods | The manifest declares `captureLayout` (`dock.component.ts:31-36`). The React front exposes **no** methods: its ref is the root element (`libs/mintplayer-component-compiler/src/components/emit-react.mjs:87`), as CHANGELOG L648 records. The compiler README claims an "imperative handle for methods" (README L18), which is wrong. | `openPane()` as a component method would be missing in React. D15 uses pure functions over the snapshot instead, and fixes the README line. |
| Tests | Core unit specs exist for `core/{geometry,intersection-sizing,layout-tree,resize,sizes}`. There is no spec for `dock.core.ts` or `dock.ts`. Front specs: Lit only (`libs/mintplayer-web-components/dock/src/mp-dock-manager.spec.ts`). E2E: Angular demo only (`apps/ng-bootstrap-demo-e2e/e2e/dock*.spec.ts`). | New logic goes into pure `core/*` functions with specs. DOM behaviour goes into the Lit spec, gestures into the ng e2e. |
| No-JS tier | Tier 2: the floating × is `disabled` until hydrated (`dock.ts:494`). The resizers get `tabindex` only once hydrated (`:513`). | Every new control (thumb, caption ×) follows suit. |

## 3. Goals

- **G1.** Fix the two bugs. Changing only the weights moves the dividers. A merged floating window
  keeps its content's size, and its × says what it closes.
- **G2.** Toolbars: a pane kind with no tab, moved by a thumb, living in **trays** at the dock's four
  edges. The trays are sized to their content, have no dividers, and take no space when empty.
- **G3.** In the tree, a region can be fixed, content-sized or bounded, with no consumer CSS. The
  stored layout never disagrees with the screen.
- **G4.** A tool-window look: a compact caption, and tabs at the bottom only when there are two or
  more. A pane's name shows once.
- **G5.** Per-pane options, set by code and never persisted. The layout carries no display strings.
- **G6.** Open and close panes by name. A closed pane reopens where it stood.
- **G7.** A floating window can be sized to its content.
- **G8.** Docking at the dock's outer edges.
- **G9.** The pane slot knows enough to adapt: kind, floating, active, orientation and overflowing. A
  toolbar or tool pane turns vertical when it is docked at the left or the right.
- **G10 (the completeness test).** Mercator deletes every workaround in §9, in all four fronts.

## 4. Non-goals

- **Auto-hide.** Tool windows that slide in and out, pinned or unpinned, as in Visual Studio.
- **An overflow menu owned by the dock,** and "add or remove buttons". The dock does not own a
  toolbar's buttons. A full row shrinks its last toolbar and tells the content it overflows (D10), so
  the content can render its own menu.
- **Free placement inside a tray row** (the issue's optional `offset`). Order only (D10, Q2). Saved
  offsets break when the dock gets narrower.
- **A × on document tabs** (per-tab close). Documents close through their floating window or through
  `closeDockPane` (Q3).
- **A cancellable close** (`paneClosing`). It can be added later without breaking anything (Q1).
- **Floating windows outside the browser** (OS-level windows).
- **Restricting which drop zones a pane accepts.** `movable` and `floatable` are the whole vocabulary.
- **Persisting pane options.** `panes` is code-only, by definition.

## 5. Design

### 5.1 The two bugs

**Gap 8 (D1).** `adopt` ends by scheduling the layout frame that `afterRender` schedules
(`scheduleLayoutFrame`: push the weights, measure, intersections). Not `afterRender` itself: the new
state is not rendered yet when `adopt` runs, so seating the pane hosts and the integrity check would
read the previous layout's DOM (with `debugLayoutIntegrity` on, any newly added pane threw; found in
the M12 sweep). The existing machinery then does the rest:
- The frame coalesces repeated calls (`rendered`).
- `pushSplitSizes` skips any splitter whose weights did not change (its `pushed` key, `:504-505`).
- `setPanelSizes` emits nothing (`splitter.component.ts:38`), so no write-back loop starts.

If a front commits a reshaped tree after that frame, the MutationObserver schedules another frame. A
splitter that is not attached yet is retried for 10 frames (`:520`). Layouts adopted during a gesture
are still dropped (`:1745`); that is unchanged.

**Gap 4: the ×, caption and announcement (D2, Q4).** The window's × keeps closing the whole window,
which is what users expect of a window's ×. It now **names everything it closes**:
- **Caption:** the titles of the window's stacks, joined with " · " and cut with an ellipsis. A window
  holding one stack shows the active pane's title, as today.
- **`aria-label` and tooltip:** "Close Draw, Modify and Organise". The titles are joined as a localized
  list (`Intl.ListFormat`, conjunction) into a localized label. The list's locale is `labels.locale`,
  else the dock's `lang`, else English: never the runtime's default locale, which would mix a Dutch
  "en" into an English label.
- **Announcement:** names every closed pane, in the same list form.

To close one stack of a merged window, use that stack's own tool caption × (D8). Both actions exist,
and neither is hidden.

**Gap 4: a `panesClosed` output (D4, Q1).** `panesClosed: { panes: string[] }` fires **after** every
close the user makes, by pointer or keyboard, and lists every pane name it closed. A layout written by
the consumer emits nothing, because the consumer already knows what it changed. A cancellable
`paneClosing` is not part of this issue. It can be added later without breaking anything, and
`closable: false` covers a pane that must stay (Mercator's drawing).

**Gap 4: the size after a merge (D3).** When a window is docked onto the edge of a floating window,
the target window grows along the zone's axis by the incoming window's size:
- For a left or top zone it also shifts its left or top edge.
- Then it is clamped with `clampBoundsToHost` (`core/geometry.ts:20-30`).
- The new split's weights are the two pixel sizes, not `[0.5, 0.5]`. `dockNodeBeside` takes the weights
  as a parameter.

The same rule applies when a single tab is dropped on a floating window's edge: the window grows by the
size of the stack the tab came from, measured when the drag starts.

### 5.2 Per-pane options (gap 5)

A new input `panes: Record<string, DockPaneOptions> | null` (`kind: false`, like `labels`; the
file manager's `pending` record is a precedent). It is set by code and is never part of the snapshot
(D5).

```ts
export interface DockPaneOptions {
  title?: string;                         // replaces layout.titles; falls back to the pane name
  kind?: 'document' | 'tool' | 'toolbar'; // default 'document' (today's look)
  closable?: boolean;                     // default true
  movable?: boolean;                      // default true
  floatable?: boolean;                    // default true
  chrome?: 'default' | 'none';            // 'none': a pane alone in its stack shows no strip, no frame
  size?: 'auto' | number;                 // along the parent split's axis; see D13
  minSize?: number;                       // px along the parent split's axis
  maxSize?: number;
}
```

- **`title`.** `layout.titles` is removed from the snapshot, and a 22.35 layout that still carries it
  is read without it. This is breaking (CHANGELOG `### Breaking`). With no `panes` input, a pane shows
  its name.
- **`closable: false`** hides every × that would close the pane, and `closeDockPane` refuses it. A ×
  is rendered only when **everything** it would close may be closed (D7).
- **`movable: false`.**
  - The pane is never a drag source: not by tab, caption, thumb or handle, and not in move mode.
  - Its stack cannot be torn off.
  - It is still a drop target: others can dock beside it.
- **`floatable: false`.**
  - It can be moved, but never floated: no tear-off, no F, and a drop outside every zone snaps it back.
- **`chrome: 'none'`.**
  - Applies only while the pane is alone in its stack: no tab strip and no frame.
  - Once a second pane joins the stack, it renders as a normal stack.
  - Mercator's drawing uses it, together with `closable: false`, `movable: false` and
    `floatable: false`. That replaces both `withKeptPanes` and the hidden strip.

**Intake depends on `panes`.** Normalizing a layout now reads the pane options: toolbars are taken out
of the tree (D9). When `panes` changes, the core normalizes the layout it holds again.

### 5.3 Tool-window stacks (gap 3)

**D6.** A stack's look is derived from its panes. When every pane in it is `kind: 'tool'`, it gets
the tool look. Any other stack keeps today's document look. Nothing about the look is stored in the
layout.

**D8: the tool look.**
- **A compact caption bar at the top,** with the active pane's title and a × that closes the active
  pane.
- **Dragging the caption tears the stack off** into a floating window (all of its panes) and continues
  as that window's drag. Dropping it then docks it through the joystick or an edge guide. This is
  Visual Studio's behaviour, and it reuses `beginFloatingDrag` mid-gesture, the way a tab tear-off
  already continues as a drag (S6).
- **Small tabs at the bottom,** rendered only when the stack holds two or more panes. A tab still drags
  its single pane. The tablist pattern and its keys are unchanged.
- **With one pane there is no tablist.** The body is a `role="region"` labelled by the caption title,
  not a `tabpanel` with no tab.
- **A floating window whose root is a single tool stack** shows one caption. The window's chrome is
  that caption: title, ×, drag. So the name shows once. In a window holding a split, every tool stack
  keeps its own caption, so each stays movable and closable on its own.
- **The caption title is a button** ("Move pane: Draw"): Enter, Space or M arms move mode. A tool
  window's dialog is therefore named by `aria-label` (its title), not by `aria-labelledby`, which would
  read the button's "Move pane: …" label.

### 5.4 Toolbars and trays (gaps 1 and 2)

**D9: where toolbars live.**
- A `kind: 'toolbar'` pane lives only in a **tray row** or in a **floating toolbar window**, never in a
  stack.
- A toolbar's drag targets only trays and float: no joystick, no edge guide. That makes the measured
  failure impossible: a toolbar dropped on the joystick took 576 × 745 px of a 1160 px dock.
- On intake, a toolbar found in the tree is moved to the first row of the top tray. That is silent
  sanitizing, as the normalize PRD decided for every intake. A Mercator layout saved by 22.35 loads
  that way.

**D10: trays.** The snapshot gains a key, carried by all three intake functions:

```ts
interface DockLayoutSnapshot {
  root: DockLayoutNode | null;
  floating: DockFloatingStackLayout[];
  toolbars?: { top?: DockToolbarRow[]; bottom?: DockToolbarRow[]; left?: DockToolbarRow[]; right?: DockToolbarRow[] };
  closed?: DockClosedPane[];              // §5.6
}
interface DockToolbarRow { panes: string[] }  // order only; no offset (Q2)
```

- **Layout.** The dock's root becomes a grid: the top tray; the left tray, the docked area and the right
  tray; the bottom tray. The floating layer still covers all of it.
  - A tray is as tall as its rows (as wide, on the left and right) and has no divider.
  - An empty tray takes no space: it renders no rows and has zero size.
- **Rows.** A row is a single line of toolbars, in order (Q2). Only the user adds a row, by dragging a
  toolbar into the band just inside a tray.
- **A full row keeps its height (Q2).** A tray never grows on its own. In Mercator, a status bar that
  gained a row moved the drawing under the cursor and failed 7 E2E tests (Mercator PRD §5.51). When a
  row's toolbars no longer fit:
  - **The last toolbar shrinks first,** as in Visual Studio. It shrinks down to its thumb plus a
    minimum, then the one before it shrinks.
  - **A shrunk toolbar's content scrolls along the row,** as the tab strip already does
    (`styles/dock.scoped.scss:285-293`). Focusing a button scrolls it into view, so every button stays
    reachable by keyboard.
  - **S3:** CSS alone does it. Each toolbar's `flex-shrink` is 1000 to the power of its index, and the
    flex algorithm freezes a toolbar at its minimum before the one before it gives way.
    - The body is `scrollbar-width: none`. Chromium's thin scrollbar grows the row by 10px.
    - A toolbar's minimum is its thumb plus room for one control (`--dock-toolbar-min-content`,
      2.5rem). At less than that, a focused button cannot be fully shown.
  - **The slot gets `overflowing: true`,** so the content can render its own overflow menu. The
    priority nav (`ui-core/priority-nav`) is the library's precedent.
  - **Rejected:**
    - Wrapping onto a new row: it makes the tray taller and moves the drawing.
    - Clipping: the clipped buttons would be invisible but still focusable, which breaks "hidden means
      hidden".
    - An overflow menu owned by the dock: the dock does not own the buttons.
- **Dragging a toolbar.** Every tray is a drop target: a slot in a row, a band 24px wide just inside a
  tray for a new row, or, for an empty tray, a band along the dock's own edge. Anywhere else the toolbar
  floats.
  - **The toolbar docks live,** while the pointer is still down, as in a Windows toolbar panel: the tray
    opens up by the toolbar's own size, so the toolbar is its own drop preview. A 4px marker over a
    1px empty tray did not show what a drop would do.
  - **It is stable:** a row the drag opens covers the band that opened it, and a drop measured over the
    toolbar's own slot changes nothing.
  - Leaving the trays floats it again, with the tray slot and width it had before the drag. A cancel
    (`pointercancel`) restores the layout the drag started from, as Escape does in move mode. The drop
    announces where the toolbar landed, and only when that changed.
  - A tray that grows during a drag moves the docked area. That is the user's own gesture, unlike the
    row a status bar gained by itself (Q2).
- **Orientation.**
  - Horizontal in the top and bottom trays, and always when floating (Q6).
  - Vertical in the left and right trays.
  - The slot gets it as `orientation` (D18), so a toolbar that floats out of a side tray turns
    horizontal again.
- **A floating toolbar window** holds exactly one toolbar and is never a drop target for other panes.
  - It has a small caption: the title and a × (when closable).
  - It takes its content's size (D16), with no window minimum: it can be as narrow as the toolbar can
    be in a tray.
  - When the user resizes its width, its height stays auto (D16 works per axis), so the buttons can
    wrap. Wrapping is fine here: it is the user's own resize, and nothing else moves. Its height is
    always its content's, so it has resize handles on its left and right edges only.
  - **Double-clicking the caption docks it back** where it last stood in a tray. The window keeps that
    slot in the layout (`tray` on the floating window), so it survives a reload; a window without one
    docks at the end of the top tray. The caption's press starts a toolbar drag that captures the
    pointer on the root, so the core matches the `dblclick` to that press, not to its target.

**D11: the thumb and accessibility.**
- **The thumb** is a `<button>` at the toolbar's leading edge (left when horizontal, top when vertical)
  with a dotted grip.
  - It is named by a localized label, "Move toolbar: {title}".
  - It is `disabled` until hydrated (tier 2), like the floating ×.
- **Keyboard.** Enter, Space or M on the thumb arms move mode, and the keymap is announced on entry, as
  move mode does today.
  - T, B, L and R choose a tray; F floats.
  - Left and Right move the toolbar within its row (Up and Down in a vertical tray); the other two
    arrows move it to the neighbouring row.
  - Enter commits; Escape cancels.
- **The wrapper is `role="group"`,** labelled by the title.
  - The consumer's content owns `role="toolbar"`, its `aria-orientation` (from the slot's
    `orientation`) and its roving focus.
  - Rejected: the dock imposing roving focus on the consumer's buttons. That imposes behaviour on
    content the dock does not own.

**D12: a drag handle inside the content.**
- An element inside a pane's content that carries `data-dock-drag-handle` starts that pane's drag on
  pointerdown.
- When the element is focused, M arms move mode.
- The consumer names the element. It works for every pane kind.

### 5.5 Sizing in the tree (gap 2, gap 10's `minPanelSize`)

**D13: weights stay the layout's only sizes.**
- **Weights stay plain numbers.** `DockSplitNode.sizes` does not change. That keeps the normalize PRD's
  multiplicative merge and every existing consumer layout valid.
- **Pixels stay out of the layout.** A layout that is stored and restored on another screen size holds
  no pixels.
- **Constraints come from `panes`:** `size: 'auto' | number`, `minSize` and `maxSize`, all along the
  parent split's axis.
- **The splitter applies them.** It gains per-panel constraints: `mp-splitter-panel` gets `size`
  (`'auto' | number | null`), `minSize` and `maxSize` inputs. A fixed `size` is what "not resizable"
  means, so there is no separate `resizable` input (S1).
  - A fixed or auto panel keeps its size through `rescale`.
  - `rescale`, the drags and the keys distribute only the space that flexible panels hold.
  - A divider next to a fixed or auto panel is **inert**: no grip, not focusable, no drag.
  - **S1:** an auto panel is `flex: 0 0 auto` with no inline size, and a ResizeObserver on it makes
    the engine rescale.
  - **S1:** the engine owns each divider's `tabindex`, since only it sees both neighbours.
- **The stored weights no longer drift.** Mercator's measured case cannot happen: dragging the divider
  under its toolbar moved nothing on screen but changed the weights from 0.077 / 0.923 to 0.290 / 0.710.
  Now the divider is inert, `splitResizeEnd` never rewrites a fixed panel's weight, and
  `planIntersectionResize` skips fixed panels.
- **A dock-level `minPaneSize` input** (default 48) replaces `:minPanelSize="48"` and `MIN_PANEL_PX`.
- **Rejected:** `sizes: (number | 'auto' | { px })[]`, the issue's suggestion. It breaks
  `normalizeSizesArray`, the multiplicative flatten, `insertWeight`, the intersections and
  `splitResizeEnd` (§2.2), and it puts pixels into a persisted layout.

**D14: from panes to a stack's constraints.**
- A stack's minimum is the **largest** `minSize` of its panes, and its maximum the **smallest**
  `maxSize`, so switching tabs never resizes the stack.
- `size` applies only when **every** pane in the stack agrees; otherwise the stack is weighted.
- **S2:** constraints apply only along the axis of the split that directly holds the stack. A nested
  split always runs across its parent (normalize flattens same-direction splits), so it carries only
  `minPaneSize`.
- **S2:** when the host is smaller than the sum of the minimums, the splitter drops them in
  proportion, as the floating-bounds PRD does for a tiny host.

### 5.6 Opening and closing panes by name (gap 6)

**D15: pure functions over the snapshot.**
- **The snapshot remembers closed panes.** It keeps `closed?: DockClosedPane[]`, each a pane name and
  an **anchor** for where it stood.
- **Every user close writes one,** through the same helper as the API.
- **Functions in `@mintplayer/ui-core/dock`, re-exported by every front:**
  - `closeDockPane(layout, name, panes?)`
  - `openDockPane(layout, name, panes?, where?)`
  - `isDockPaneOpen(layout, name)`
  - `dockOpenPanes(layout)`
- **The consumer writes the result** into `[(layout)]`. A Windows menu ticks its entries with
  `isDockPaneOpen(layout(), name)`.
- **Why functions:**
  - They work the same in all four fronts. The React front has no methods (§2.2), and fixing that
    would change what its ref points to.
  - They are SSR-safe and testable as pure functions.
  - The layout stays the single source of truth.
- **The compiler README's React claim** (L18) is corrected in the same PR.

**The anchors (S5).** A closed pane keeps an **ordered list** of anchors, and reopening takes the first
one whose reference pane is still open:
1. **Every stack mate** (`{ kind: 'stack', with }`): reopen into that pane's stack, wherever it is now.
2. **Both neighbours** in the parent split, the next one first
   (`{ kind: 'beside', pane, zone, share }`). The pane goes back beside the highest ancestor that
   runs along the zone's axis, with its old share. So a pane that stood left of a whole column
   returns left of the column.
3. **Floating bounds** (`{ kind: 'floating', bounds }`): reopen floating there.
4. **A tray slot** (`{ kind: 'tray', side, row, index }`): toolbars.
5. **Fallback:** a floating window at (40, 40) with no width or height, so it takes its content's size.

**A closed pane's content survives.** Its host stays parked (§2.2), so its state survives a close and a
reopen, as overlay content does since #465.

### 5.7 Floating windows sized to their content (gap 7)

**D16: an auto axis is derived, never stored as pixels.**
- `bounds.width` and `bounds.height` become optional. A missing axis is **auto**.
- **CSS derives the rendered size from the content.** `max-content` width and `auto` height, capped at
  the host. The stored intent stays auto, following the floating-bounds PRD: never write bounds
  passively.
  - **S4:** this must be `width: max-content`, not `auto`. An absolutely positioned box shrinks to fit
    the space left of its `left` edge, so `auto` wraps a window moved to the right edge.
  - **S4:** the dock's flex chain needs no change for the content's size to come through.
- **The position clamp needs the rendered size.** A ResizeObserver measures it into `visual`, not into
  the layout.
- **A user resize writes pixels,** and from then on the user's size wins.
- **Which windows can be auto:** those whose root is a single stack or a toolbar. A window holding a
  split always has pixels, since D3 writes them at the merge.
- **The active pane sets the size.** Inactive panes are parked as `display: none` and cannot be
  measured.
- **The SSR output needs no measurement:** the CSS sizes the window.
- **The container-query trap** (CLAUDE.md, "Lit and CSS gotchas"): content with
  `container-type: inline-size` has zero intrinsic inline size, so an auto width collapses.
  - **S4 measured it in Firefox:** 75px, content clipped. Chromium counts a grid's explicit tracks.
  - **`contain-intrinsic-inline-size`** on such content fixes it (measured), and the docs say so.
- **Intake changes too:** `normalizeFloatingLayout` (`core/layout-tree.ts:347-350`) keeps a missing axis
  missing instead of forcing 320 × 200.
- **The minimum depends on what the window holds.** A document or tool window keeps the floors for its
  chrome: 160 × 120 on intake, 192 × 128 for a resize. A toolbar window has none: `normalizeDockSnapshot`
  applies the intake floor knowing `panes` and drops a toolbar window's stored height, and a resize stops
  at the toolbar window's CSS `min-width` (the thumb plus `--dock-toolbar-min-content`, as in a tray).
  A 120px floor turned a status bar into a box several times its height.

### 5.8 Docking at the dock's outer edges (gap 9)

**D17: four edge guides.**
- **When they show:** during any pane or window drag. A toolbar drag shows the trays instead.
- **What a drop does:** it docks the source beside the **root**, across the full width or height.
  - When the root split runs along the same axis, the source is spliced in at its start or end.
  - Otherwise the root is wrapped: `[source, root]` or `[root, source]`.
  - The normalize flatten already turns a wrap into a splice.
- **The incoming weight** comes from the source's current pixel size (a floating window's width, a
  stack's height), as a share of the host, capped at one half.
- **A new zone type** is needed: `{ type: 'edge', side }`, beside today's target-relative `DropZone`.
- **Keyboard:** in move mode, Shift+T, Shift+R, Shift+B and Shift+L dock at the outer edges.

### 5.9 The pane slot's context (gap 10)

**D18.** The `pane` slot gets
`{ pane, kind, floating, active, orientation, overflowing }`.

**`orientation` follows where the pane is docked**, so a palette lays out its icons in a row when it
sits above or below the drawing, and in a column when it sits beside it:
- **A toolbar** gets it from its tray: `'horizontal'` at the top and bottom, `'vertical'` at the left
  and right (D10).
- **A tool pane in the tree** gets it from the split that places it beside the document area: the
  lowest common ancestor of its stack and the nearest document stack.
  - When that split is **horizontal** (the pane is left or right of the document), the orientation
    is `'vertical'`.
  - When that split is **vertical** (above or below), it is `'horizontal'`.
  - **Examples:**
    - Mercator's drawing with palette A docked to its left: the common split is horizontal, so A is
      vertical.
    - Palette B then docked below A, in the same column: B's nearest split ([A / B]) is vertical, but
      its common split with the drawing is still the horizontal one, so B is vertical too. A rule
      based on the nearest split would get that wrong.
    - A palette dropped on the dock's top edge guide: the root becomes a vertical split, so the
      palette is horizontal.
- **Everything else** is `'horizontal'`: a floating pane (Q6), a document pane, and a layout with no
  document pane.
- **It is a pure function of the layout and `panes`.** The server renders the same orientation the
  client hydrates.
- **It is given to every pane.** Document panes ignore it.

**`overflowing`** is true while a toolbar is shrunk in a full row (D10). It is false for every other
pane.

**Re-renders must not re-create content.** A new context object on every render must not re-create
the consumer's content. Spike S1 of #465 measured this for a kept slot in all four fronts, and S6
re-checks it through the dock's teleport.

### 5.10 Cross-cutting

- **Styles.** Trays, the caption, the thumb, the bottom tabs and the edge guides all go into
  `styles/dock.scoped.scss`. The `nav` part the strip already uses still applies. Nothing goes global,
  and no partial is imported (INVARIANTS 1, 2 and 5).
- **Fronts.** All of it lives in the core, the bags and `templates/*.view.vue`. The fronts are
  regenerated.
  - The new input `panes` and the new output `panesClosed` are manifest entries.
  - The slot args are a `defineSlots` change.
  - The splitter panel's inputs are a splitter manifest change.
  - No front gets hand-written code.
- **Labels.** New `DockLabels` entries:
  - the thumb: "Move toolbar: {title}";
  - the window ×, when the window holds several panes ("Close {titles}", the titles as a localized
    list);
  - the caption ×;
  - the edge guides;
  - the tray move-mode keymap.

  Every one is localized, as the dock's labels already are.
- **Accessibility checklist** (CLAUDE.md "Before you open the PR"):
  - The thumb, the caption × and the edge guides each have a keyboard path.
  - The tool stack with one pane is a region, not a lone `tabpanel`.
  - Every new focus ring is declared in the dock's sheet.
  - Every animation honours reduced motion.
  - `*.aria.spec.ts` asserts the roles, names and states.

## 6. Decisions

Accepted. The owner skipped the M0 grill; where the implementation refined a decision, the plan's
"As built" section says how and why.

| # | Decision | Rejected alternative |
|---|---|---|
| D1 | `adopt` ends by scheduling the layout frame (`scheduleLayoutFrame`); the observer's `afterRender` does the DOM work once the front has rendered | A weights attribute in the DOM so the observer fires: it renders state only to trigger code. Calling `afterRender()` itself: it reads the previous layout's DOM |
| D2 | A window's × closes the window and names every pane it closes ("Close Draw, Modify and Organise", as a localized list). Closing one stack is that stack's caption × (Q4) | The × closes only the active pane: "active" is ambiguous across a split |
| D3 | A merge grows the target window by the incoming size, clamped to the host. The weights come from pixels | Halving the target (today) |
| D4 | `panesClosed { panes }` fires after the close and lists every pane; no cancellable event (Q1) | `paneClosing` with `preventDefault` (precedent: code-snippet `lineActivate`): can be added later without breaking anything |
| D5 | `panes` input, code-only; `layout.titles` removed (breaking) | Keeping `titles` beside `panes`: two sources for one string |
| D6 | A stack's look is derived from its panes' kinds | A `style` on the stack node: display data in the layout |
| D7 | `closable` defaults to true. A × shows only when everything it closes may close. No × on document tabs (**reversed by #487:** [dock-tabs-button-bar-485.md](./dock-tabs-button-bar-485.md), D1) | A tab × for documents (Q3) |
| D8 | Tool look: caption + ×, bottom tabs at 2+, the caption drag tears the stack off | Caption drag moving the stack in place |
| D9 | Toolbars live only in trays or a floating toolbar window. Intake moves stray toolbars to the top tray | Toolbars allowed in stacks: the measured 576 × 745 px toolbar |
| D10 | Trays in the snapshot, single-line rows in order, no `offset`. A full row keeps its height: the last toolbar shrinks first, its content scrolls, and the slot gets `overflowing` (Q2) | Wrapping onto a new row (the tray grows and moves the drawing); clipping; offsets |
| D11 | The thumb is a `<button>`. The wrapper is `role="group"`; the content owns `role="toolbar"` | The dock imposing roving focus on the consumer's buttons |
| D12 | `data-dock-drag-handle` starts a pane's drag; M arms move mode on it | Nothing (the issue's optional item) |
| D13 | Weights stay numbers; fixed, auto, min and max come from `panes` through per-panel splitter constraints. `minPaneSize` input | Polymorphic `sizes` entries |
| D14 | A stack's minimum is the largest of its panes' minimums; `size` applies only when its panes agree | The active pane decides: the stack would resize when a tab changes |
| D15 | Open and close through pure snapshot functions; the snapshot keeps `closed` anchors | Component methods: not in React |
| D16 | An auto floating axis is derived by CSS and never written; a user resize writes pixels | Measure once and write back: a passive write, which the floating-bounds PRD forbids |
| D17 | Four edge guides; Shift+T/R/B/L in move mode | Root-level drop only through a stack whose parent is the root (today) |
| D18 | Slot args `{ pane, kind, floating, active, orientation, overflowing }`. A toolbar's orientation comes from its tray; a tool pane's from its common split with the document area; a floating pane's is always horizontal | Orientation from the nearest split (wrong for a second palette in a side column); from the rendered aspect ratio (client-only, flips while resizing) |
| D19 | One PR in this repo and one Mercator PR in MintPlayer.Spark (global rule 8, Q5) | Splitting the bugs into their own PR |

## 7. Risks

- **The splitter change reaches every splitter consumer.** The per-panel constraints default to off,
  so a splitter without them behaves exactly as today. The splitter's own specs guard that.
- **Intake becomes option-dependent.** D9 and D14 read `panes`, so the same layout can normalize
  differently once `panes` is set. When `panes` changes, the core normalizes again and writes the
  result back through the model, as it does for any intake today.
- **Gesture surface.** The caption tear-off, the thumb, the tray hit-testing and the edge guides are all
  new pointer paths. Each gets a keyboard path and an ng e2e. The core's decisions (which slot, which
  zone) are pure functions with unit specs.
- **Coverage.** `dock.core.ts` has no unit spec today. New logic goes into `core/*` pure functions
  (trays, anchors, constraints, merge growth, edge ops), where the coverage gate can see it.
- **Auto-sized windows and container queries:** the zero-intrinsic-size trap (§5.7).

## 8. Questions answered (2026-12-04)

Answered from what Mercator needs. The owner added one point: a tool pane lays out horizontally when
docked at the top or bottom and vertically at the left or right (D18).

| # | Question | Answer | Why |
|---|---|---|---|
| Q1 | A cancellable close (`paneClosing`)? | **No, not now.** `panesClosed` fires after the close and lists every pane | Mercator saves on its own, and its tool windows hold no unsaved state. `closable: false` keeps the drawing. A cancellable event can be added later without breaking anything |
| Q2 | Free placement in a tray row? | **Order only.** A full row keeps its height (D10) | Saved offsets break when the dock gets narrower. A tray that grows by a row moves the drawing under the cursor (Mercator PRD §5.51: 7 failed E2E tests) |
| Q3 | A × on document tabs? | **No, not now** (since #487: **yes**, see [dock-tabs-button-bar-485.md](./dock-tabs-button-bar-485.md)) | Mercator's only document is the drawing, and it must not close. Tool panes close through their caption (§5.3) |
| Q4 | A merged window's ×: everything, or the active stack? | **Everything, and it names everything** ("Close Draw, Modify and Organise") | Users expect a window's × to close the window. Closing one stack is that stack's caption ×, so both actions exist. `panesClosed` lists every pane |
| Q5 | One PR, or the bugs first? | **One PR** (the default of global rule 8; splitting needs the owner's word) | Nothing in Mercator waits on the fixes alone: its CSS hides gap 8 until the features land. Gap 4's fix depends on Q4 and `panesClosed`. Only gap 8 could stand alone, and it is a few lines |
| Q6 | A floating toolbar's orientation? | **Always horizontal** | The slot's `orientation` turns the content back. Resizing a floating toolbar can wrap its buttons (§5.4) |

## 9. Mercator: what each workaround becomes

Paths are in MintPlayer.Spark, `apps/Mercator/Mercator/ClientApp/src/app/editor/`, at the issue's
pinned commit.

| Workaround | Replaced by |
|---|---|
| `editor.component.scss` L18-27: the drawing's hidden strip | `chrome: 'none'` (§5.2) |
| L65-76: the shrunken toolbar tab | `kind: 'toolbar'` and its thumb (§5.4) |
| L78-89: splitter overrides with `!important` | The toolbar in the top tray (§5.4); D13 for anything left in the tree |
| L91-102: hidden one-tab strips in floating windows | `kind: 'tool'`: one caption (§5.3) |
| `tool-windows.ts` L87-115: `CHROME`, `TABS`, `BORDER`, `SLACK`, `windowHeight` | Auto-sized floating windows (§5.7) |
| L103-108: `TOOLBAR_HEIGHT` | Trays are sized to their content (§5.4) |
| L153-226: `withKeptPanes`, `panesOf`, `withoutPane`, `withPane` | `closable/movable/floatable: false` (§5.2); `openDockPane`, `closeDockPane`, `isDockPaneOpen`, `dockOpenPanes` (§5.6) |
| `editor.component.ts` L118-139: the title and kept-pane effects, stripping titles before a save | `panes[name].title` (§5.2); the layout holds no titles |
| The status bar rendered below the dock | A toolbar in the bottom tray. A full row keeps its height, so the drawing never moves (D10) |
| Palettes that lay out the same wherever they are docked | The slot's `orientation`: vertical beside the drawing, horizontal above or below it, or when floating (D18) |

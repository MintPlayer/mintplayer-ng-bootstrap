# Plan — Dock: maximise and restore a pane or a floating window (#507)

PRD: [dock-maximize-507.md](./dock-maximize-507.md)

Status: **M0–M8 done, 2026-12-17**: PR #508. M9 waits for the release. Branch `feat/507-dock-maximize`, from `master`
at `05ec7241f` (after #506). One pull request here, then one in MintPlayer.Spark (M9). Where the build differs from
this plan, the milestone says so; the PRD's §9 has the reasons.

Spike notes go in `docs/prd/spikes/issue-507/`, one short `S<n>-*.md` each: what was measured, where, and what it
settles. Browser checks use the `playwright_node` MCP against the running demos; a spike that needs a static page keeps
it in the spike folder.

**Every library stays zoneless** (#498). The spikes and the Angular specs run zoneless.

**Tests first.** Each milestone that changes behaviour starts by writing its specs, recorded **red** by one targeted
run of only the new specs. Everything else is verified by reading and type-checking. The full sweep runs **once**, in
M8. Push once, at the end of M8.

| Milestone | Scope |
|---|---|
| M0 | Grill: the owner answers the PRD's §8. **Done 2026-12-17**; a spike that contradicts an answer goes back to the owner |
| S1–S5 | Spikes (below). **Done**: notes in `docs/prd/spikes/issue-507/` |
| M1 | Specs (red). **Done** |
| M2 | The layout model and the pure functions (D1–D5, D12). **Done** |
| M3 | Views, templates and the sheet (D6, D7, the button). **Done** |
| M4 | Behaviour: gestures, restore rules, drags (D8–D11). **Done** |
| M5 | Keyboard, context menu, ARIA and announcements (§5.4, §5.6). **Done** |
| M6 | Demos (ng, React, Vue). **Done** |
| M7 | Docs. **Done** |
| M8 | One verification sweep; push once; open the PR. **Done**: PR #508 |
| M9 | MintPlayer.Spark: Mercator adopts the release. **After the release** |

## Spikes

Each spike is small and throwaway: a scratch spec, a static page in the spike folder, or a probe against the running
demo. None of it is committed as product code.

### S1: a maximised docked stack, and a tree that does not move
- **Build both** in the ng demo's dock page, behind a scratch attribute:
  1. **In place:** the tree `visibility: hidden`; the maximised `.dock-stack` visible, `position: absolute; inset: 0`
     against the tree root, with `position: static` on the splits and `.splitter-pane`s on its path (a containing
     block above an `overflow: hidden` ancestor is not clipped by it).
  2. **A maximise layer** in the tree cell, like the slide-out, with the stack's tabs and the active pane's host seated
     in it; the tree copy of the stack hidden with the rest.
- **What to measure**, in Chromium, Firefox and WebKit:
  - `captureLayout()` before maximise and after maximise → browser resize → restore: every `sizes` equal, and every
    panel's measured size back to its old value. Include a `size: 'auto'` tool, and a layout handed in late while
    maximised (#498's case).
  - A scrolled list, a focused input, an `<iframe>` and a WebGL canvas in the maximised pane and in a hidden one:
    state kept through maximise and restore.
  - `verifyIntegrity` and `seatPaneHosts` without changes (1) or with which changes (2).
  - Duplicate ids and two `tablist`s in the accessibility tree (2).
  - The accessibility tree through the DevTools protocol, as #494 S5 did: the hidden tree absent, the maximised stack's
    region present.
  - The server's HTML for a stored maximise: the same tree the client hydrates, maximised on first paint.
- **Decides:** D6's how. M3 waits for it.

### S2: a maximised floating window's box
- **Try the CSS route first:** the floating layer as an in-flow grid item spanning the root's grid with
  `grid-template: subgrid / subgrid` (so it inherits the trays' tracks and the `docked` area's name), a normal window
  positioned against it as today, and a maximised window placed by `grid-area: docked` as an absolutely positioned
  child of a grid container.
- **The fallback:** measure `.dock-docked` against the root (ResizeObserver), keep it in visual state, emit
  `--dock-left/top/width/height` for a maximised window.
- **What to measure**, in three engines:
  - The box: inside the trays at every side, over the strips; follows a browser resize, a tray that appears (a toolbar
    docked into an empty tray) and one that empties.
  - The server's first paint of a stored maximised window (CSS: right at once; measured: one frame wrong?).
  - The box is the root grid's `docked` area, strips covered (Q4). Everything it covers is `inert` (Q9): the docked
    area and the windows below it. Check Tab, a programmatic `focus()`, and the accessibility tree, and that `inert`
    on `.dock-docked` does not stop the pane hosts' consumer content from keeping its state.
  - Every other floating window unchanged: position, the clamp, a drag, the #485 measuring rule (`--dock-host-*`),
    z-order, pointer-events through the layer.
- **Decides:** D7's how.

### S3: double-click against the drags, and touch
- **Probe in the ng demo**, logging `pointerdown`, `click`, `dblclick` and the dock's drag state:
  - A double-click on a document tab and on a tool tab: no drag armed past the threshold, no tab moved, one
    activation that matters (`onClick` activates on both clicks today).
  - A double-click on a tool caption's title (it arms a tear-off).
  - A double-click on a floating tool window's caption: today's drag starts on the press. With D10's armed drag for a
    maximised window, the double-click restores and nothing moves. A floating toolbar's double-click still docks it
    back.
  - Drag a maximised floating window: it restores past the threshold, under the pointer at the same place in its
    caption.
  - Touch: does a double-tap fire `dblclick` on a tab in Chromium's touch emulation and in WebKit, given the dock's
    `touch-action` and long-press drag (#474 touch)? If not, the context menu (long-press) and the button are touch's
    paths, and the README says so.
  - Keyboard move mode started from a floating window while a docked stack is maximised: its candidates list no hidden
    stack, or the drop restores first.
- **Decides:** D8's double-click rows, D9's drag rows and D10.

### S4: the shortcut
- **Shift+Alt+Enter** on a focused tab, a caption, an input inside a pane, and inside a body-host overlay opened from a
  pane (a `bs-select` dropdown), in Chromium, Firefox and WebKit, on Windows (Alt+Shift switches the input language
  when two are installed) and, if the owner has one at hand, macOS (Shift+Option).
- **Bubble against capture:** an app handler that calls `preventDefault` on the same chord wins, and a pane's own
  `stopPropagation` keeps it from the dock.
- **A focus inside a body-host overlay** belongs to no pane in the root: the shortcut does nothing there.
- **Decides:** D8's shortcut row, or a different chord if this one fails.

### S5: the tab context menu
- **Two ways:**
  1. Compose ui-core's `context-menu` directive and `dropdown-menu` into the dock's templates (as the navbar composes
     the dropdown menu): one directive per tab and caption, or one on the root that finds the tab.
  2. A dock-owned menu in the core, as the file manager has (`contextMenu` state, `.context-menu` markup).
- **What to measure:** right-click, Shift+F10 and the ContextMenu key on a focused tab; focus into the menu and back
  to the tab on Escape; the dock's chunk size with each (both ride the dock's lazy chunk, invariant 4); the menu's
  body host and the #494 rule that focus leaving closes a slide-out (a menu opened from a tab while a slide-out is
  open); SSR, with the overlay kept after its first open (#465).
- **Decides:** how M5 builds the menu.

## Milestones

### M1: specs (red)
- **Pure `core/*` specs:**
  - `snapshot`: `maximized` survives `toDockSnapshot`, clone and normalize; a floating `maximized` survives
    `normalizeFloatingLayout`. Normalize drops a docked `maximized` naming a pane that is closed, floating,
    auto-hidden, in a tray or unknown, or whose stack is the whole tree, and a toolbar window's flag.
  - A new `core/maximize.spec.ts`: maximise and restore round trips (docked document, docked tool, floating window)
    leave `root`, `sizes`, active tabs and `bounds` deep-equal to the start; a second docked maximise moves it;
    floating windows independently; `maximizable: false` anywhere in the stack refuses; a toolbar refuses.
  - `closing.spec.ts` and `showing.spec.ts`: D9's table, row by row, the Q9 rows included (a show or a docking drop
    under a maximised floating window restores the windows covering it). **As built**, these rows sit in
    `core/maximize.spec.ts` ("closing and auto-hiding the maximised stack", "showing and opening while maximised"),
    beside the model's own. Drops live in the core, so the Lit spec drives the docking rows through move mode: a move
    into the maximised stack's middle keeps the maximise, one beside it or along an outer edge restores it. Pointer
    drops go through the same paths.
  - **As built:** the pure specs were recorded red (17 of 30 failing against a stub). The Lit and e2e specs were
    written after M4, against the built behaviour.
- **Lit front spec:** `data-maximized` on the docked area; the tree hidden, the stack shown; the button with its
  label, disabled before hydration; the intersection handles gone; a maximised floating window's box (S2's way) and
  `inert` on what it covers (the docked area, the windows below it, never a tray or a window above); the
  double-click on a tab and a caption; the shortcut; `verifyIntegrity` holds. **As built:** a new
  `mp-dock-manager.maximize.spec.ts` (the gestures, the menu, `debugLayoutIntegrity` on), and a maximise block in
  `mp-dock-manager.aria.spec.ts`. jsdom lays nothing out, so the boxes and the hidden intersection handles are e2e's.
- **ng e2e** (`dock-maximize.spec.ts`): maximise and restore by button, double-click, context menu and keyboard; the
  slide-out opens over a maximised pane; opening a pane docked elsewhere restores; a maximised floating window stays
  inside the trays on a resize; dragging it restores it under the pointer.

### M2: the layout model
- **D1:** `maximized` in `dock-layout.ts` (both interfaces); intake in `core/snapshot.ts` and
  `core/layout-tree.ts`.
- **D5:** `maximizable` and `maximizeButton` in `DockPaneOptions`; `dockPaneAllows` learns `maximizable`. **As
  built:** its own helper, `dockPaneCanMaximize` (`core/panes.ts`), as `canAutoHide` has.
- **D9:** `openDockPane`, `showDockPane` and `closeDockPanes` apply the table (a closed tab's `maximized` moves to a
  stack-mate).
- **D12:** the pure functions in a new `core/maximize.ts`, exported from the dock entry.

### M3: views, templates and the sheet
- **Views** in `dock.ts`: `data-maximized` on the docked bag and the stack's bag; the floating bag's maximised state and
  no resizers; the button bags (tool caption, floating caption, document tab strip); no intersections while maximised.
  New `DockLabels`.
- **Templates:** the button in `dock-node.view.vue` and `dock-manager.view.vue`; S1's and S2's markup.
- **The sheet:** S1's and S2's rules; the button's `::before` mask, as the pin's.
- **Regenerate** the fronts (`nx run mintplayer-ui-core:compile-components`) and refresh `cem`.

### M4: behaviour
- **In `dock.core.ts`:** click routing for the button; `onPointerDown`'s no-drag list; `onDblClick` for tabs, tool
  captions and tool or document windows (the toolbar's rule first); D10's armed drag for a maximised window and its
  restore under the pointer; a drag from the maximised stack restoring at its start; a drop that docks restoring
  first; move mode on the maximised stack restoring first; D11's focus rule; `FOCUS_CLASSES` for the button.
  **As built:** a pointer drag restores when the pane leaves the stack (PRD §9). `FOCUS_CLASSES` is unchanged: the
  button is the same element in both states, so the focus stays on it (the e2e checks it).
- **Observe `.dock-docked`** for a measured box, if S2 takes the fallback. **Not needed:** S2 took the CSS route.

### M5: keyboard, context menu, ARIA and announcements
- The shortcut, as S4 settles it. The context menu, as S5 settles it, with Q6's items.
- Announcements through `announce()`.
- **`mp-dock-manager.aria.spec.ts`:** the button's name in both states; the hidden tree out of the accessibility tree
  (jsdom's cascade is partial, so assert on the attribute the sheet keys on, not on a computed `visibility`);
  the menu's roles.

### M6: demos (ng, React, Vue)
- **The CAD section** on the existing dock page: the drawing and a docked list get `maximizeButton`; a floating
  preview window maximises. The keymap on the page: the double-click, the menu, Shift+Alt+Enter.
- **Keep it lean.** No new page.

### M7: docs
- **The dock README:** maximise and restore, where it works, `maximizable`, `maximizeButton`, the layout's two
  `maximized` fields, the pure functions, the restore rules, the keymap, touch.
- **CHANGELOG:** a new feature; nothing breaking.
- **Versions.** **As built:** none bumped. The entry goes under the CHANGELOG's Unreleased section, as #494's and
  #504's did; the release sets the versions.
- **The PRD's §9 "As built"**, where the build differs from the design.

### M8: the one verification sweep
- **Builds:** `nx build` for `mintplayer-web-components`, `-ng-bootstrap`, `-react-bootstrap` and `-vue-bootstrap`.
- **Generated output:** `nx run mintplayer-ui-core:compile-components-check` and `nx run
  mintplayer-web-components:cem --skip-nx-cache`.
- **Unit:** the ui-core dock specs; the `mintplayer-web-components` dock specs; the front conformance specs that list
  the dock.
- **e2e:** `apps/ng-bootstrap-demo-e2e/e2e/dock*.spec.ts`, and the React and Vue `dock-*.spec.ts`, in Chromium and
  Firefox.
- **Every run is capped** with `timeout` and `--testTimeout`.
- **Then** push once and open the PR. The PR body carries the reasoning that outlives the branch.

### M9: MintPlayer.Spark
- **After the release,** Mercator sets `maximizeButton` on the 3D view and the drawing, and stores the maximise with
  its layout.
- **Then** the dependency bump and one Spark PR (MintPlayer/MintPlayer.Spark#900).

## Traps (from #492–#504)

- `apps/ng-bootstrap-demo-e2e/playwright.config.ts` reuses a dev server already running on :4200 outside CI, so a
  stale bundle passes or fails for the wrong reason. Stop the old server first.
- After a core or template change, rerun `nx run mintplayer-ui-core:compile-components`. After a Lit front's inputs
  change, rerun `nx run mintplayer-web-components:cem --skip-nx-cache`.
- jsdom measures every box as 0, and its cascade is partial. The Lit specs stub `getBoundingClientRect`; S1's and
  S2's measurements are browser-only.
- A frame before the render can't be faked with a synchronous `requestAnimationFrame` stub. Hold the front's render
  instead (`holdRender`).
- A Lit model write from a consumer's own input is quiet (no `layoutchange`). To see what the dock hands out, read
  `captureLayout()` or the `layout` property.
- `dockAutoHiddenGroup` returns a sanitized copy (#494 As built): edit the working layout, never a returned copy. The
  same will hold for anything `core/maximize.ts` returns.
- Spark's local checkout may lag its remote. Fetch it, and work against `origin/master` in a worktree.

Found while building it:

- Stopping a background `nx serve` task leaves its `nx.js serve` tree listening on :4200, and the e2e then reuses
  that dev-mode server. Stop the tree by its PID before the e2e.
- `debugLayoutIntegrity` threw "pane X is not rendered" on a Lit dock at attach, and after a keyboard move from a
  window into a docked stack: Lit renders each nested element in a microtask of its own, and the observer woke
  between them. Not #507's (the same move with nothing maximised threw too). Fixed here: a missing pane is an error
  only when a frame later it is still missing.
- `armDrag`'s callback gets the event that crossed the threshold, not the press. Keep the press point in the
  closure when the drag must start from where the press was.
- A background Firefox window in the Playwright MCP runs no `requestAnimationFrame`, so an evaluate that awaits a
  frame hangs. Measure synchronously.

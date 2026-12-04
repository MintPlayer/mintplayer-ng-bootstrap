# Plan — Dock: toolbars, toolbar trays, tool windows, pane options, and two bugs (#474)

PRD: [dock-toolbars-tool-windows-474.md](./dock-toolbars-tool-windows-474.md)

Status: **Implemented in this repo** (2026-12-04). Branch `feat/474-dock-toolbars-tool-windows`, from
`master`. One PR here, and one PR in MintPlayer.Spark (M13).
- **S1–S6 done.** Their notes are in `docs/prd/spikes/issue-474/`, beside the probe pages they measured.
- **M0 skipped.** The owner asked for implementation straight after the spikes. The spikes refined D10,
  D13, D14, D15 and D16; the PRD marks each change with its spike.
- **M1–M11 done.** Where they differ from the milestones below, "As built" at the end says how and why.
- **M12 done locally.** The four library builds, `compile-components-check`, `cem`, the ui-core and
  web-components dock, splitter and conformance specs, and the ng `dock*` e2e in Chromium and Firefox.
  The sweep found three bugs, fixed in the same PR (see "As built").
- **M13 open.** It follows the release, in MintPlayer.Spark.

Spike notes go in `docs/prd/spikes/issue-474/`, one short `S<n>-*.md` each: what was measured, where,
and what it settles. Browser checks use the `playwright_node` MCP against the running demos.

**Tests first.** Each milestone that changes behaviour starts by writing its specs. They are recorded
**red** by one targeted run of only the new specs. Everything else is verified by reading and
type-checking. The full sweep runs **once**, in M12. Push once, at the end of M12.

| Milestone | Scope |
|---|---|
| S1–S6 | Spikes (below) |
| M0 | Grill: with the spike results, the owner confirms or changes D1–D19 (Q1–Q6 are already answered). Skipped by the owner. |
| M1 | Regression specs for both bugs (red) |
| M2 | Both bugs fixed (D1–D4) |
| M3 | The `panes` input; slot args (D5, D7, D18) |
| M4 | Splitter per-panel constraints; dock sizing (D13, D14) |
| M5 | The tool look (D6, D8) |
| M6 | Toolbars and trays (D9–D12) |
| M7 | Floating windows sized to their content (D16) |
| M8 | Open and close by name (D15) |
| M9 | Edge guides (D17) |
| M10 | Demos (ng, React, Vue) |
| M11 | Docs |
| M12 | One verification sweep; push once; open the PR |
| M13 | MintPlayer.Spark: Mercator adopts the release |

## Spikes

The spikes run before M0, so the grill decides on measurements and not on guesses. Each spike is small
and throwaway: a scratch spec, a static HTML page under the spike folder, or a probe against the
running demo. None of it is committed as product code.

### S1: per-panel constraints in the splitter
- **Prototype.** Give the splitter engine per-panel `size` (`'auto'` or px), `minSize`, `maxSize` and
  an inert divider. Start from `splitter.ts` (`rescaleSizes`, `dragSizes`, `keySizes`) and
  `splitter.core.ts` (`apply`, `sync`).
- **Auto panels.** An auto panel is `flex: 0 0 auto`, sized by its content. Find out how the px engine
  learns its size: a ResizeObserver on the panel, or reading it in `sync`.
- **What to measure** in Chromium, Firefox and WebKit:
  - A host resize keeps the fixed and auto panels at their size and rescales only the flexible ones.
  - A drag and each key (arrows, Shift, Home, End) respect the minimums and maximums.
  - An inert divider is not focusable and shows no grip.
  - The content of an auto panel growing (a properties strip gaining a line) moves the dividers next
    to it.
- **Decides:** the splitter-panel API in D13, and whether `rescale` must enforce minimums (it does not
  today).

### S2: from panes to constraints
- **Write it as a pure function:** `(layout node, panes, minPaneSize) → per-split, per-child
  { size, min, max }`. Run it against a table of cases in a scratch spec:
  - a stack of panes with mixed `size` and `minSize` values;
  - nested splits, where constraints sum along an axis and take the maximum across it;
  - a host smaller than the sum of the minimums;
  - a fixed panel next to an intersection handle (`planIntersectionResize`);
  - the normalize flatten of two same-direction splits, one of which holds a fixed panel.
- **Decides:** D14 and the minimum rule for a tiny host.

### S3: tray layout and hit-testing
- **A static page** in the spike folder: the dock root as a grid holding the four trays, the docked area
  in the middle, and the floating layer on top.
- **What to measure:**
  - **A full row keeps its height.** Its last toolbar shrinks first, down to its thumb plus a minimum,
    and only then the one before it.
    - Can CSS alone do that (per-item `flex-shrink`, `min-width`)? Or must the core measure the row and
      set each toolbar's maximum size?
    - Does a shrunk toolbar's content scroll along the row, and does focusing a hidden button scroll it
      into view?
    - What is the cheapest reliable signal for `overflowing` (a ResizeObserver comparing
      `scrollWidth` with `clientWidth`)?
  - A vertical tray works the same way, along its own axis.
  - An empty tray takes exactly 0px.
  - **The docked area never moves when a row fills up.** Its size stays the same, so the drawing does
    not shift under the cursor (Mercator PRD §5.51).
  - A drop marker can find the slot in a row from a pointer position: the gap between two toolbars,
    the start, the end, and a new row on the inner or outer side.
- **Run in** three engines. Watch Firefox's flex-shrink of fixed children (see the memory note).
- **Decides:** D10's CSS (full-row shrinking included), the `overflowing` signal and the hit-testing
  function.

### S4: a floating window sized by CSS
- **What to measure:**
  - A floating window with no `--dock-width` or `--dock-height` and `max-content` or `auto` sizing, with
    a seated pane host, a tool caption, and bottom tabs at two panes.
  - The render clamp with a size measured by a ResizeObserver into `visual`.
  - Content that uses `container-type: inline-size`: confirm the collapse and choose what the docs
    advise.
  - The Angular demo's SSR output: the window has its size before hydration.
- **Decides:** D16, including whether a window with a single stack and two tabs is auto at all. Its
  size would follow the active tab.

### S5: anchors for closed panes
- **Candidate shapes:** a sibling in the same stack; a neighbour and a zone; floating bounds; a tray
  slot; a fallback.
- **Edit sequences** in a scratch spec:
  - Close A, then move its sibling, then reopen A.
  - Close A and then its sibling, and reopen both in either order.
  - Close A, normalize, restore a saved layout, then reopen A.
  - Close a toolbar, change its tray, then reopen it.
- **Decides:** the shape of `DockClosedPane` in D15 and the order in which the anchors are tried.

### S6: gesture sources and slot context
- **Caption tear-off.** Pressing a docked tool caption and moving past `TEAR_OFF_THRESHOLD_PX` tears
  off the **whole stack** into a floating window. The same pointer then drives `beginFloatingDrag`.
  Check pointer capture across the re-render that replaces the pressed element, and compare with the
  tab tear-off path.
- **The thumb and the handle.**
  - Check the touch long-press rules (`docs/prd/dock-touch-long-press-drag.md`).
  - Check text selection, and which `touch-action` value to use (it is frozen at touchstart).
  - A consumer handle that is itself a button must not lose its click.
- **Slot context.** Pass a new `{ pane, kind, floating, active, orientation }` on every render through
  the dock's teleport. Check that the consumer's content is not re-created in any of the four fronts.
  Count with a constructor, `useEffect`, `onMounted` and `connectedCallback`. #465 S1 measured this for
  a kept slot; the teleport is the new part.
- **Decides:** how D8, D11, D12 and D18 are implemented, and whether the compiler needs any change.

## Milestones

### M1: bug specs (red)
- **Lit front spec** (`libs/mintplayer-web-components/dock/src/mp-dock-manager.spec.ts`): set `layout` to
  the same tree with other `sizes`. The splitter's panel sizes follow (gap 8).
- **Pure `core/*` specs for the merge:** docking a window onto the left, right, top or bottom edge of
  another grows the target's bounds by the incoming size, is clamped to the host, and gets weights from
  the pixels (gap 4).
- **Close specs:** the caption, the × `aria-label` and the announcement of a merged window name every
  pane; `panesClosed` carries them.

### M2: both bugs fixed
- **D1:** `adopt` ends with `afterRender()`.
- **D2:** a caption, an `aria-label`, a tooltip and an announcement that name every pane. The titles
  are joined with `Intl.ListFormat` (conjunction, in the document's `lang`): "Close Draw, Modify and
  Organise". New `DockLabels` entries.
- **D3:** `dockNodeBeside` takes weights. Both `handleFloatingStackDrop` and the tab drop onto a
  floating window grow and clamp the target.
- **D4:** a `panesClosed` output in the manifest, emitted from every user close.

### M3: the `panes` input
- **The input:** `DockPaneOptions` and the `panes` input (`kind: false`).
- **Titles:** removed from the snapshot. `dockTitle` reads `panes`. All three intake functions stop
  carrying `titles`.
- **The flags:** `closable`, `movable`, `floatable` and `chrome: 'none'` across every drag source, move
  mode, tear-off and ×.
- **Intake:** it reads `panes`; a change of `panes` normalizes again.
- **The slot:** `{ pane, kind, floating, active, orientation, overflowing }` (`defineSlots` in
  `dock-manager.view.vue`).
- **Orientation:** a pure `paneOrientation(layout, panes, pane)` in `core/`, with a spec table:
  - a toolbar in each tray;
  - a palette left of, right of, above and below the drawing;
  - a second palette below the first one, in a side column (still vertical);
  - a palette on the top edge guide;
  - a floating pane, a document pane, and a layout with no document pane.
- **Regenerate** the fronts (`nx run mintplayer-ui-core:compile-components`) and refresh `cem`.

### M4: sizing
- **The splitter** (from S1): panel inputs `size`, `minSize` and `maxSize` (no `resizable`: a divider
  beside a locked panel is inert by itself, see "As built"). `rescale`,
  `dragSizes` and `keySizes` work on flexible panels only. Inert dividers. A splitter without the new
  inputs is unchanged, and its existing specs prove that.
- **The dock** (from S2): a pure constraint function in `core/` that feeds each split's panels. The
  `minPaneSize` input replaces `:minPanelSize="48"` and `MIN_PANEL_PX`. `splitResizeEnd`,
  `planIntersectionResize` and `equalizeAtDivider` skip fixed panels.

### M5: the tool look
- **Rendering:** `stackView` and `dock-node.view.vue` render a caption with a × (and its drag), tabs at
  the bottom at two or more panes, and a `region` body for one pane.
- **One caption per window:** a floating window whose root is a single tool stack shows one caption.
- **Caption tear-off** (from S6).
- **Specs:** an `*.aria.spec.ts` for the caption, the ×, the tabs at the bottom and the region.

### M6: toolbars and trays
- **The snapshot:** a `toolbars` key in all three intake functions. Intake moves toolbars found in the
  tree to the top tray.
- **Layout:** a root grid with the trays (from S3); single-line rows; empty trays take no space.
- **Full rows:** the last toolbar shrinks first, its content scrolls along the row, and `overflowing`
  reaches the slot. The tray's height never changes on its own.
- **The thumb:** a `<button>`, `disabled` until hydrated. Pointer drags go to a tray slot, a new row or
  float. Move mode: T/B/L/R, F, the arrows, Enter and Escape.
- **Floating toolbar windows:** a caption with the title and a ×, content size, and a double-click that
  docks it back to its remembered slot.
- **`data-dock-drag-handle`:** pointer and M.
- **Tests:** pure specs for the tray operations and the hit-testing; an ng e2e for the drag and the
  keyboard paths. One e2e narrows the dock until the top row is full, and asserts that the docked
  area's rectangle does not change.

### M7: floating windows sized to their content
- **The model:** `bounds.width` and `bounds.height` are optional. `normalizeFloatingLayout` keeps a
  missing axis missing.
- **Rendering:** CSS sizing per S4, and a measured size in `visual` for the clamp.
- **Resizing:** a user resize writes pixels.
- **e2e:** a palette window fits its content with no scrollbar, in both themes.

### M8: open and close by name
- **The snapshot:** `closed` with anchors (from S5).
- **The functions:** `closeDockPane`, `openDockPane`, `isDockPaneOpen` and `dockOpenPanes`, exported
  from `@mintplayer/ui-core/dock` and re-exported by every front's dock entry.
- **Anchors:** every user close records one through the same helper.
- **Tests:** pure specs for the S5 sequences.

### M9: edge guides
- **The zone:** an `edge` zone type, guides in `dock-manager.view.vue`, and hit-testing at the host's
  edges.
- **The tree operation:** dock beside the root, with weights from the pixels.
- **Keyboard:** Shift+T/R/B/L in move mode.
- **Tests:** pure specs for the root operation; an ng e2e.

### M10: demos (ng, React, Vue)
- **One new section on the existing dock page:** a CAD-like shell.
  - A toolbar in the top tray and a status bar in the bottom tray.
  - Two tool palettes of kind `tool`, which lay out in a column when docked beside the drawing and in
    a row when docked above or below it, or floating.
  - A locked drawing with `chrome: 'none'`.
  - A Windows menu built on `isDockPaneOpen` and `openDockPane`.
- **The keymap** is documented on the page (CLAUDE.md, "Before you open the PR").
- **The existing demo's floating panes** move to `kind: 'tool'`, which removes the name shown twice.
- **Keep it lean.** No new page.

### M11: docs
- **The dock README:** pane options, trays, toolbars, the tool look, the open and close functions, the
  keymap, and the container-query caveat for auto-sized windows.
- **The compiler README, L18:** React has no imperative handle for methods.
- **CHANGELOG `### Breaking`:**
  - `layout.titles` is removed;
  - intake moves toolbars out of the tree;
  - `minPanelSize` gives way to `minPaneSize`.
- **Versions.**

### M12: the one verification sweep
- **Builds:** `nx build` for `mintplayer-web-components`, `-ng-bootstrap`, `-react-bootstrap` and
  `-vue-bootstrap`.
- **Generated output:** `nx run mintplayer-ui-core:compile-components-check` and `nx run
  mintplayer-web-components:cem --skip-nx-cache`.
- **Unit:** the ui-core dock and splitter specs; `mintplayer-web-components` (the dock and splitter
  specs); the front conformance specs that list the dock.
- **e2e:** `apps/ng-bootstrap-demo-e2e/e2e/dock*.spec.ts`.
- **Every run is capped** with `timeout` and `--testTimeout`.
- **Then** push once and open the PR. The PR body carries the reasoning that outlives the branch.

### M13: MintPlayer.Spark
- **After the release,** Mercator deletes every row of PRD §9:
  - Drawing: `chrome: 'none'` and locked.
  - Toolbar: in the top tray. Status bar: in the bottom tray.
  - Palettes: `kind: 'tool'`, auto-sized, laid out by the slot's `orientation`.
  - The Windows menu: on `openDockPane` and `isDockPaneOpen`.
  - Titles: from `panes`.
- **Then** its tests, the dependency bump, and one Spark PR.

## As built

Where the implementation differs from the milestones above, and why. M0 (the grill) was skipped by the
owner; these were decided during implementation.

- **No toolbar partial.** The compiler refuses a `:style` bag on a partial's root, and a toolbar needs
  its `--dock-shrink` there, so the toolbar markup is written out twice: in `dock-tray.view.vue` and in
  the floating window of `dock-manager.view.vue`. Both read the same `toolbarView` bags.
- **A tool window's title is a button.** It arms move mode (Enter, Space, M) and starts a drag, like a
  docked caption's title. The dialog is then named by `aria-label` (its title), not by
  `aria-labelledby`, which would read "Move pane: …".
- **No `resizable` panel input.** A divider is inert when the panel on either side is locked (a pixel
  or `'auto'` size); a separate flag added nothing the locks do not already say.
- **Lists of titles fall back to English, never to the runtime's locale.** `dockList` uses
  `labels.locale`, else the dock's `lang`, else `'en'`. A test run under a Dutch Windows locale read
  "Explorer en Search" before this.
- **Two tray helpers beyond S3:** `dropIntoTrays` (a pointer drop; it corrects the target row when
  the dragged toolbar's own row empties) and `moveToolbarToSide` (T/B/L/R in move mode: the end of the
  innermost row).
- **Keyboard float sizes by kind.** F on a document pane opens a 320×200 window, as before; a tool
  pane or a toolbar opens an auto-sized window (D16).
- **`DockLayoutLike` accepts every shape `layout` does** (a bare node and `null` included), so the
  open/close functions take a consumer's signal value as is.
- **No version bump (M11).** The packages carry `0.0.0-PLACEHOLDER`; the release tooling (#445) sets
  versions from the CHANGELOG, whose `### Breaking` entry makes this a major for ui-core and
  web-components.
- **D1 schedules the layout frame, not the whole after-render pass.** Calling `afterRender()` from
  `replaceLayout` ran the integrity check against the DOM of the *previous* layout; with
  `debugLayoutIntegrity` on (the demo's dev mode) it threw on any newly added pane, and the layout was
  never shown. Only the deferred part (push weights, measure, intersections) belongs there; the
  MutationObserver runs the rest once the front has rendered. Found by the ng e2e against a dev
  server; CI serves a production build, where the check is off.
- **A double-click on a floating toolbar's caption is matched to its press.** The press starts a
  toolbar drag, which captures the pointer on the root (the dragged element is re-rendered between
  tray and window), so `click` and `dblclick` target the root. Hit-testing the point does not work
  either: the dragged window is click-through, and Firefox dispatches the `dblclick` before the front
  re-renders the drag state away. `onPointerDown` records the caption's toolbar instead.
- **Inert dividers: rule order.** The inert rule ties the orientation rules on specificity, so it
  must come after them in `splitter.scoped.scss`, or the grip and the resize cursor come back.
- **The demo's Windows menu is a toggle group** (`aria-pressed` buttons) rather than a menu: it is a
  demo of the functions, not of a menu pattern.
- **Owner review: toolbar windows have no minimum size.** The 160 × 120 intake floor moved from
  `normalizeFloatingLayout` to `normalizeDockSnapshot` (`floorFloatingBounds`), which knows `panes`: it
  floors a document or tool window, and drops a toolbar window's height. `resizeFloatingBounds` takes the
  minimum as an argument. The core passes a toolbar window's CSS `min-width`, so the sheet is its one
  source. A toolbar window gets the left and right resizers only.
- **Owner review: a tray grows while a toolbar is dragged over it.** The toolbar docks live in the slot
  under the pointer (`previewToolbarDock`) instead of a 4px marker on the 1px tray, which did not show
  what a drop would do. The 24px band and a row at least that tall keep it from flickering
  (`trays.spec.ts`). A re-floated toolbar keeps the slot and width it had before the drag. A
  `pointercancel` restores the start layout. The drop announces only a changed slot.
- **The demos' Standard toolbar and status bar honour `orientation`.** A vertical Standard toolbar
  stacks its commands, and a vertical status bar writes top to bottom. Live docking showed a horizontal
  toolbar in a side tray, as wide as its whole row, the moment the pointer reached the left edge.

# Plan — Dock: pin and unpin tool windows (auto-hide) (#494)

PRD: [dock-auto-hide-494.md](./dock-auto-hide-494.md)

Status: **S1–S5 and M0–M8 done, 2026-12-15** (the local sweep; the PR body lists it). S5's NVDA check was replaced,
at the owner's word, by a read of Chromium's accessibility tree through DevTools. M9 after the release. The PRD's §9
records where the build differs from the design.

Branch `feat/494-dock-auto-hide` was built on `fix/493-dock-tool-window-sizing`: the slide-out uses #493's bounds and
scrolling. Once #493 (PR #495) was squashed into `master`, the branch was rebased onto `master`
(`git rebase --onto master <#493 tip>`, with the owner's word for the force-push). One PR here, then one PR in
MintPlayer.Spark (M9).

Spike notes go in `docs/prd/spikes/issue-494/`, one short `S<n>-*.md` each: what was measured, where, and what it
settles. Browser checks use the `playwright_node` MCP against the running demos.

**Tests first.** Each milestone that changes behaviour starts by writing its specs. They are recorded **red** by
one targeted run of only the new specs. Everything else is verified by reading and type-checking. The full sweep
runs **once**, in M8. Push once, at the end of M8.

| Milestone | Scope |
|---|---|
| S1–S5 | Spikes (below) |
| M0 | Grill: the owner answers the PRD's questions. **Done before the spikes** (2026-12-15); a spike that contradicts an answer goes back to the owner |
| M1 | Specs (red) |
| M2 | The layout model and the pure functions (D1–D5, D14, D15) |
| M3 | Strips, slide-out and pin button: views and templates (D6–D8, D13) |
| M4 | Behaviour: open, close, resize, pin, move, close (D9–D12) |
| M5 | Keyboard, ARIA and announcements (§5.4) |
| M6 | Demos (ng, React, Vue) |
| M7 | Docs |
| M8 | One verification sweep; push once; open the PR |
| M9 | MintPlayer.Spark: Mercator adopts the release |

## Spikes

Each spike is small and throwaway: a scratch spec, a static page in the spike folder, or a probe against the
running demo. None of it is committed as product code.

### S1: strips, tabs and the slide-out's place
- **A static page** in the spike folder, with the dock's real sheet: the root grid with its trays, the docked area
  as a grid with four strips around the tree, the floating layer, and a slide-out on the left.
- **What to measure** in Chromium, Firefox and WebKit:
  - Vertical tabs on the left and right strips: `writing-mode: vertical-rl` (with `sideways-lr` where it exists)
    versus a rotate. Do they read the right way, measure right, and take focus rings correctly?
  - An empty strip takes no space; a strip with tabs has a constant width.
  - The slide-out above the tree and the intersection handles, below floating windows. Which z-index?
  - Toolbar drags still find the trays, and pane drags the edge guides, with a strip beside them.
- **Decides:** D6, D7 and the z-order.

### S2: closing with overlays inside
- **Probe in the ng demo:** a palette with a `bs-select` or a dropdown and a tooltip, inside a stand-in
  slide-out.
- **What to measure:**
  - The order of `focusout`, `focusin` and `pointerdown` when the dropdown opens into its body host.
  - Whether `ui-core/overlay` records which element opened a body-host overlay. If it does not, what is the
    smallest addition that lets the dock ask "was this overlay opened from inside me?"
  - Escape inside an open dropdown closes the dropdown only.
- **Decides:** D11's "inside" rule. M4 waits for it.

### S3: outer zones and their sides
- **Write `dockAutoHideSide` as a pure function** (the PRD's D3 rule: the lowest split holding a document; the
  stack's branch holds none and is its first or last child) and run it against a table in a scratch spec:
  - a palette alone at the left edge, by edge guide and by drop zone; at the top edge;
  - a column of two palettes at the left: both go `left`, the top one included;
  - `[left column | center: drawing over Output]`: Output goes `bottom`;
  - two drawings side by side with Properties right of one of them: `right` (the PRD's §8 accepted this);
  - a tool stack between two documents, and one tabbed among them: `null`;
  - a layout with no document (the root split decides) and a layout whose root is a single stack (`null`).
- **Decides:** the edge cases of D3. Nothing is measured.

### S4: `showDockPane` on an auto-hidden pane
- **The constraint:** the layout carries no visual state, and React exposes no methods.
- **Options to try:**
  1. A transient `reveal` field on the group, consumed by intake and never written back.
  2. A `layout` change that moves an auto-hidden pane to the front of its group means "open it".
  3. The fallback the owner accepted (Q9): `showDockPane` pins the pane.
- **Measure** 1 and 2 with the Lit front and the React demo: does the slide-out open once, and does a later
  `layoutChange` round trip (the consumer writing back what it got) open it again? If neither is clean, take 3.
- **Decides:** the last bullet of D14.

### S5: the strip's keyboard model
- **Build the strip both ways** in the spike page: a `toolbar` with a roving tabindex, and plain buttons in the
  tab order.
- **Check** with axe, and with NVDA in Firefox if the owner has it at hand: names, `aria-expanded`, the toolbar's
  label, and what Escape in the slide-out reads out.
- **Decides:** §5.4's strip model.

## Milestones

### M1: specs (red)
- **Pure `core/*` specs:**
  - `snapshot`: `autoHidden` survives `toDockSnapshot`, clone and normalize. Unknown, duplicate and
    doubly-placed panes and empty groups are dropped.
  - `closing.spec.ts`: `autoHideDockPane` and `pinDockPane` round trip a palette at each edge and a column of
    two. Pinning with a lost anchor docks along the side. Closing from a group writes an `autoHidden` anchor;
    reopening rejoins the group.
  - `showing.spec.ts`: an auto-hidden pane is open, never in front.
  - `dockAutoHideSide`: S3's table. `autoHideDockPane` refuses a stack with no side, and one whose panes cannot
    all auto-hide.
- **Lit front spec:** the strip tabs render with `aria-expanded="false"`, disabled before hydration. A press opens
  the slide-out with the pane's host seated in it. Escape closes it and focuses the tab. A stack in the document
  area has no pin button.
- **ng e2e** (`dock-auto-hide.spec.ts`): pin and unpin by pointer and by keyboard; focus leaving closes the
  slide-out; a dropdown inside does not; a press in the drawing closes it and reaches the drawing, and with
  `autoHideOutsidePress: 'consume'` it only closes it.

### M2: the layout model
- **D1:** `DockAutoHiddenGroup` and `autoHidden` in `dock-layout.ts`; intake in `core/snapshot.ts`;
  `dockPaneNames`.
- **D3:** `dockAutoHideSide` in `core/`.
- **D4, D5:** `placeStackAt` and the new anchor kind in `core/closing.ts`.
- **D14:** the pure functions, exported from the dock entry.
- **D15:** `canAutoHide` in `DockPaneOptions` and `dockPaneAllows`.

### M3: views and templates
- **Views** in `dock.ts`: the four strips, the slide-out (a tool stack view with a pin button), and the pin button
  in the docked caption. New `DockLabels`.
- **Templates:** the strips and the slide-out in `dock-manager.view.vue`, the pin button in `dock-node.view.vue`.
- **The sheet:** the docked area's grid, the strips, the slide-out, reduced motion.
- **Regenerate** the fronts (`nx run mintplayer-ui-core:compile-components`) and refresh `cem`.

### M4: behaviour
- **In `dock.core.ts`:** click routing for strip tabs and the pin button; the open slide-out as visual state;
  focus-out, outside press and Escape with S2's rule; the `autoHideOutsidePress` input (`'through'` by default,
  `'consume'` stops the press); the resizer writing `share`; Shift+click to pin; move mode
  from the slide-out's caption; `seatPaneHosts` and `verifyIntegrity` for strips and the slide-out;
  `FOCUS_CLASSES`.

### M5: keyboard, ARIA and announcements
- The strip model from S5. `aria-expanded` and `aria-controls` on the tabs. Announcements through `announce()`.
- **`mp-dock-manager.aria.spec.ts`:** roles, names and states, opened and closed.

### M6: demos (ng, React, Vue)
- **The CAD section** on the existing dock page: the palettes can be auto-hidden; one starts hidden on the left.
- **The keymap** on the page: Tab to the strip, the arrows along it, Enter to open, Escape to close, the pin
  button, Shift+click.
- **Keep it lean.** No new page.

### M7: docs
- **The dock README:** auto-hide, outer zones (only a tool stack beside the documents can hide, and an unset
  `kind` is a document), the layout's `autoHidden`, `canAutoHide`, `autoHideOutsidePress`, the pure functions,
  the keymap.
- **CHANGELOG:** a new feature; nothing breaking.
- **Versions.**

### M8: the one verification sweep
- **Builds:** `nx build` for `mintplayer-web-components`, `-ng-bootstrap`, `-react-bootstrap` and
  `-vue-bootstrap`.
- **Generated output:** `nx run mintplayer-ui-core:compile-components-check` and `nx run
  mintplayer-web-components:cem --skip-nx-cache`.
- **Unit:** the ui-core dock specs; the `mintplayer-web-components` dock specs; the front conformance specs that
  list the dock.
- **e2e:** `apps/ng-bootstrap-demo-e2e/e2e/dock*.spec.ts`, and the React and Vue `dock-*.spec.ts`.
- **Every run is capped** with `timeout` and `--testTimeout`.
- **Then** push once and open the PR. The PR body carries the reasoning that outlives the branch.

### M9: MintPlayer.Spark
- **After the release,** Mercator turns auto-hide on for its palettes (`canAutoHide` is on by default for tools) and
  adds "Auto Hide All" to its menu, if the owner wants it there.
- **Then** the dependency bump and one Spark PR.

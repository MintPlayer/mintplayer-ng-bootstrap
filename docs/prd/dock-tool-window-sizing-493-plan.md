# Plan — Dock: every docked region resizes, and stacked tool windows fit their column (#493)

PRD: [dock-tool-window-sizing-493.md](./dock-tool-window-sizing-493.md)

Status: **M0–M6 done, 2026-12-15** (the owner's grill answered Q1–Q7; see the PRD's §8; what was built is the
PRD's §9). Shipped as PR #495, squashed into `master` the same day; M7 (MintPlayer.Spark) waits for the release.
Branch `fix/493-dock-tool-window-sizing`, from `master`. #494 (auto-hide) was a separate PR, built on this one and
rebased onto `master` once it had merged.

Spike notes go in `docs/prd/spikes/issue-493/`, one short `S<n>-*.md` each: what was measured, where, and what it
settles. Browser checks use the `playwright_node` MCP against the running demos.

**Tests first.** Each milestone that changes behaviour starts by writing its specs. They are recorded **red** by
one targeted run of only the new specs. Everything else is verified by reading and type-checking. The full sweep
runs **once**, in M6. Push once, at the end of M6.

| Milestone | Scope |
|---|---|
| S1–S3 | Spikes (below) |
| M0 | Grill: the owner answers the PRD's questions. **Done before the spikes** (2026-12-15); a spike that contradicts an answer goes back to the owner |
| M1 | Specs for both bugs and the new rules (red) |
| M2 | No locks; starting shares (D1–D3) |
| M3 | Per-axis bounds through nested splits (D4, D5) |
| M4 | The pane host scrolls (D7) |
| M5 | Demos and docs |
| M6 | One verification sweep; push once; open the PR |
| M7 | MintPlayer.Spark: Mercator adopts the release |

## Spikes

Each spike is small and throwaway: a scratch spec, a static page in the spike folder, or a probe against the
running demo. None of it is committed as product code.

### S1: the starting share
- **Where an auto pane gets measured.** For each dock path, find the extent the new share should come from:
  - a floating window docked beside a stack (`dock.core.ts:2134`): its measured size (`visual.floatingSizes`);
  - a docked stack dragged beside another (`:2066`): its current rect;
  - move mode's T/R/B/L and Shift+T/R/B/L;
  - a tab dragged out of a stack, whose pane was not alone.
- **Content versus box.** A docked palette's rect is its *panel's* size, not its content's. Measure the content
  (`scrollHeight`/`scrollWidth` of the host, or `max-content`) and compare in Chromium, Firefox and WebKit.
- **The cap.** Check that `edgeShare`'s "at most half" also suits the beside case, with the CAD demo's palettes
  beside the drawing at 1280 and 390 px.
- **Decides:** the shape of D2 and the helper the dock paths share.

### S2: the scrolling pane host
- **A static page** in the spike folder, with the dock's real sheet, and four kinds of content in a short pane:
  1. a palette, as tall as its content (Mercator's Draw);
  2. a list that scrolls itself (`height: 100%; overflow: auto`);
  3. a canvas that fills;
  4. content with `container-type: inline-size` (the zero-intrinsic-size trap, CLAUDE.md).
- **What to measure** in three engines, with `.dock-pane-content { overflow: auto }`:
  - 1 scrolls in the host. 2 scrolls itself, with no second scrollbar. 3 neither scrolls nor shrinks. 4 keeps its
    width.
  - A toolbar body still clips.
  - Keyboard: can the host be scrolled when its content has no focusable element? Does axe flag
    `scrollable-region-focusable`? If so, does the host need `tabindex="0"` only while it overflows?
- **Decides:** D7, and where the rule lives (`.dock-pane-content` or `.dock-stack__pane`).

### S3: bounds through nested splits
- **Write `dockNodeBounds` as a pure function** and run it against a table in a scratch spec:
  - a lone palette with `minWidth` at the left edge;
  - the same palette in a column under another one;
  - a column whose palettes disagree (largest minimum, smallest maximum);
  - a split along the axis (sum plus dividers), three levels deep;
  - a maximum below a minimum (which wins?);
  - a host smaller than the sum of the minimums.
- **Feed it to the splitter** in the CAD demo and check that the drag and the keys stop at the bounds of a column.
- **Decides:** D5 and its conflict rule.

## Milestones

### M1: specs (red)
- **Pure `core/*` specs:**
  - `constraints.spec.ts`: no constraint ever has a `size`. `dockNodeBounds` cases from S3.
  - Starting shares: an auto pane docked beside a stack starts at its content's share, at most half.
- **Lit front spec** (`libs/mintplayer-web-components/dock/src/mp-dock-manager.spec.ts`): no `.splitter-pane` in
  the dock carries `data-size`, and no divider is `data-inert`.
- **ng e2e** (`apps/ng-bootstrap-demo-e2e/e2e/dock-tools.spec.ts`):
  - `:75-82` flips. The divider beside the auto palette is focusable, shows its grip, and moves with the arrow
    keys and with a drag.
  - A lone palette docked along the left edge resizes (bug 1).
  - Three palettes in one column fit inside it at 600 px tall, and the bottom one's last button can be scrolled
    into view and clicked (bug 2).

### M2: no locks, starting shares
- **D1:** `nodeView` (`dock.ts:709-719`) passes no `size`. Drop the dock's locked branches in `weightsFromPixels`
  and `splitResizeEnd`.
- **D2:** the starting-share helper from S1, used at `dock.core.ts:2066` and `:2134` and by move mode.
- **D3:** a number goes through the same helper, as px over the target's extent.

### M3: per-axis bounds
- **D4:** `minWidth`, `maxWidth`, `minHeight`, `maxHeight` in `DockPaneOptions`. `minSize` and `maxSize` go.
- **D5:** `dockNodeBounds` in `core/constraints.ts` replaces `dockSplitConstraints`. Its result feeds each panel's
  `minSize` and `maxSize` on the splitter.
- **Regenerate** the fronts (`nx run mintplayer-ui-core:compile-components`) and refresh `cem`.

### M4: the pane host scrolls
- **D7:** the rule S2 settled, in `dock.scoped.scss`, with toolbars excluded. A focusable host only if S2 says so.

### M5: demos and docs
- **Demos:** the CAD section in ng, React and Vue. The palettes keep `size: 'auto'`. Add a third palette, so a
  column can be filled until it scrolls. The keymap section already lists the divider keys.
- **The dock README:** the pane options table (`size` starts, the per-axis bounds), the "Toolbars that do not fit"
  section stays, a line on scrolling panes.
- **CHANGELOG `### Breaking`:** `size` no longer locks; `minSize`/`maxSize` become per-axis; the dock's panels no
  longer use the splitter's locked panels.
- **Versions.**

### M6: the one verification sweep
- **Builds:** `nx build` for `mintplayer-web-components`, `-ng-bootstrap`, `-react-bootstrap` and
  `-vue-bootstrap`.
- **Generated output:** `nx run mintplayer-ui-core:compile-components-check` and `nx run
  mintplayer-web-components:cem --skip-nx-cache`.
- **Unit:** the ui-core dock and splitter specs; the `mintplayer-web-components` dock and splitter specs; the
  front conformance specs that list the dock.
- **e2e:** `apps/ng-bootstrap-demo-e2e/e2e/dock*.spec.ts`, and the React and Vue `dock-*.spec.ts`.
- **Every run is capped** with `timeout` and `--testTimeout`.
- **Then** push once and open the PR. The PR body carries the reasoning that outlives the branch.

### M7: MintPlayer.Spark
- **After the release,** Mercator:
  - keeps `size: 'auto'` on its palettes (now a starting size);
  - moves any `minSize`/`maxSize` to the per-axis options;
  - resets its saved layouts once (Q4).
- **Then** the dependency bump and one Spark PR.

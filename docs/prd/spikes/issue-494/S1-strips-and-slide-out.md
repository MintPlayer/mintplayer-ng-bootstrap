# S1 — strips, tabs and the slide-out's place (#494 D6, D7, z-order)

**Question.** Where do the strips and the slide-out go in the dock's markup, how do vertical tabs read, and where does
the slide-out sit in the stacking order?

The plan called for a static spike page. It was not built: the strips and the slide-out went straight into the dock's
real sheet, and were measured there, in the Angular demo's CAD section.

## Decision

- **The docked area is a grid**, `'. top .' 'left tree right' '. bottom .'`, with `auto` tracks around a
  `minmax(0, 1fr)` cell. The tree (`.dock-docked > .dock-split`, or a lone stack) takes `tree`; each strip takes its
  side. A side without auto-hidden panes renders no strip, so its track is zero wide.
- **The slide-out shares the tree's cell** (`grid-area: tree`), against its side, `z-index: 50` inside the docked area.
  Its extent is `clamp(min, share × 100%, min(max, 100%))` of that cell, the bounds coming from `dockNodeBounds` of the
  group's panes (#493).
- **Z-order.** `.dock-docked` is a stacking context at `z-index: 0`; the floating layer (5) and the intersection layer
  (120) stand above it. So a floating window always covers a slide-out (read from the sheet, not measured), and the
  intersection handles, which would sit on top of it, are not rendered while a slide-out is open.
- **Vertical tabs:** `writing-mode: vertical-rl` with a 180° rotate on the left, and under `@supports (writing-mode:
  sideways-lr)` the real `sideways-lr` (left) and `sideways-rl` (right), with no transform. The glyphs' tops face the
  dock's outer edge on both sides: the left strip reads bottom to top, the right strip top to bottom.

## Measured (Chromium, `playwright_node` MCP, the ng demo at 1280 × 900)

- The docked area 1103 px wide; the right strip 32 px; the "Properties" tab 28 × 74 px, `sideways-rl`, no transform;
  "Draw" on the left strip 28 × 46 px, `sideways-lr`.
- Properties' slide-out (share 0.22) 236 px wide in a 1071 px tree cell (0.22 × 1071 = 235.6), its right edge on the
  strip's left edge, full height. `elementFromPoint` at its middle hits the slide-out: it is above the drawing.
- A `dl` in the pane spread its rows over the whole height (a grid with a definite height stretches its tracks); the
  demo gives it `align-content: start`. Nothing in the dock changed.

## Not measured here

- **Firefox.** The `playwright_firefox` MCP browser failed to launch (a juggler timeout). The ng e2e
  (`dock-auto-hide.spec.ts`) runs in Firefox too, and checks the slide-out's place against its strip there.
- **WebKit.** Not run. The `@supports` fallback (rotated `vertical-rl`) covers an engine without `sideways-*`.
- **Toolbar and pane drags beside a strip.** Not probed by hand; the existing dock e2e (trays, edge guides) runs
  with the strips' grid in place, and the demo starts with a strip on the right.

## Open for the owner

Which way the left strip reads. This follows the plan (`sideways-lr`, bottom to top, as JetBrains IDEs do). If
Visual Studio's left strip reads top to bottom, that is a one-line change in the sheet.

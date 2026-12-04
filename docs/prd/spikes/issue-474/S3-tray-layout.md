# S3 — Tray layout and full rows (#474)

Probe: `S3-tray-layout.html`, measured on 2026-12-04 in Chromium and Firefox through the Playwright MCP.

**The layout.**
- The dock root is a grid: `"top top top" "left docked right" "bottom bottom bottom"`, with rows
  `auto minmax(0, 1fr) auto` and columns `auto minmax(0, 1fr) auto`.
- The top row holds three toolbars of 10, 8 and 12 buttons.
- Each toolbar is `flex: 0 var(--dock-shrink) auto` with `min-width: 2.5rem`.
- Its body is `overflow: auto`.

## Measured (both engines)

| Dock width | Toolbar widths | Row height | Docked area (top, left, width, height) |
|---|---|---|---|
| 1200 | 358, 290, 426 | 38 | 39, 1, 1156, 522 |
| 900 | 358, 290, **242** | 38 | 39, 1, 856, 522 |
| 700 | 358, 290, **42** (minimum) | 38 | 39, 1, 656, 522 |
| 500 | 358, **90**, 42 | 38 | 39, 1, 456, 522 |
| 300 | **206**, 42, 42 | 38 | 39, 1, 256, 522 |

- **The last toolbar shrinks first in CSS alone.** Each toolbar's `flex-shrink` is 1000 to the power
  of its index: 1, 1000, 1000000. The flex algorithm freezes a toolbar at its minimum and hands the rest
  of the shortfall to the one before it. No measurement in the core is needed.
- **The row height and the docked area never change** (38px; top 39px), however narrow the dock.
- **Scrollbars.** With `scrollbar-width: thin`, Chromium grows the row to 48px as soon as a toolbar
  overflows. Firefox overlays its scrollbar and stays at 38px. So the toolbar body must use
  `scrollbar-width: none`.
- **Focus.** Focusing a clipped button scrolls the body to it (scrollLeft 379). At the 42px minimum,
  though, the body was narrower than the 32px button, so it could not be fully shown. The minimum
  must leave room for one control: thumb plus `--dock-toolbar-min-content`, 2.5rem by default.
- **An empty tray is exactly 0px** (the left tray).
- **A vertical tray** holding a toolbar taller than the dock shrinks it to the tray (518px) and
  overflows the same way, along its own axis.
- **`overflowing`** is `scrollWidth > clientWidth` on the body (`scrollHeight` in a side tray). A
  ResizeObserver on the toolbar body and on its pane host catches both a narrower row and growing
  content.

## What it settles

- **D10's CSS:** the grid, `flex-shrink` from the index, `scrollbar-width: none`, a minimum of thumb plus
  one control, and `overflowing` measured into the view state.
- **Hit-testing a tray during a toolbar drag** is a pure function over measured rectangles:
  - the tray's rows, with the slot between two toolbars or at either end;
  - a band at the tray's outer and inner edge for a new row;
  - for an empty tray, a 24px band along the dock's edge.

  It is `core/trays.ts` (M6), with unit specs.

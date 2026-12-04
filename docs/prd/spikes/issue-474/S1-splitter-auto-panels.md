# S1 — Per-panel constraints in the splitter (#474)

Probe: `S1-splitter-auto.html` (the splitter's own CSS: 8px divider, 3px thumb margins, negative pane
margins), measured on 2026-12-04 in Chromium and Firefox through the Playwright MCP. The two engines
gave identical numbers. WebKit was not measured.

## Measured

| Check | Result |
|---|---|
| A `flex: 0 0 auto` pane with no inline size, beside px-pinned panes | Takes its content's width: 176px for a 176px bar |
| Flexible panes pinned to `weight × (inner − dividers + overlap margins − auto)` | 235 / 471 for weights 1 : 2, and the row fills the 898px inner width exactly |
| The auto pane's content grows by one button | The pane follows (176 → 210px), and a ResizeObserver on the pane fires |
| A vertical auto pane whose text wraps onto a second line | 31 → 50px. The pinned pane above absorbs the 19px through `flex-shrink: 1` |

## What it settles

- **An auto panel is `flex: 0 0 auto` with no inline size.** The engine never writes its size. It
  reads the size back for its own `sizes` array and for the space the flexible panels share.
- **A fixed panel is `flex: 0 0 auto` with the px size.**
- **The engine observes its auto panes with a ResizeObserver** and rescales when one changes.
  Otherwise its stored sizes drift from the screen, as the vertical case shows: the browser shrinks
  the pinned pane, and the engine is never told.
- **`rescale`, the drags and the keys work on the flexible panels only.** Minimums and maximums are
  per panel. When the space cannot hold every minimum, the minimums are dropped in proportion, as the
  floating-bounds PRD does for a tiny host.
- **The engine owns each divider's focusability.** A divider is inert when the panel on either side of
  it is fixed or auto. Only the engine sees both neighbours (a panel only knows itself), and it
  already writes the divider's `aria-*` values in `describe()`. So the panel's bag stops writing
  `tabindex`; the engine writes `tabindex="0"` on a live divider and nothing on an inert one, together
  with `data-inert` for the sheet. This changes nothing on the server: a divider had no `tabindex`
  before hydration anyway.
- **The panel API:** `size: 'auto' | number | null`, `minSize: number | null` and `maxSize: number | null`.
  The panel writes them as `data-size`, `data-min-size` and `data-max-size` on its pane, where the
  engine reads them as it reads everything else about its panels.

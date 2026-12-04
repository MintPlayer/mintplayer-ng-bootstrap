# S4 — A floating window sized by CSS (#474)

Probe: `S4-auto-window.html`, which copies the dock's floating-window rules. Measured on 2026-12-04 in
Chromium and Firefox through the Playwright MCP.

## Measured

| Window | Chromium (w × h, content) | Firefox |
|---|---|---|
| w1: a 3-column palette, one pane | 118 × 187, fits | 118 × 188, fits |
| w2: a palette under two tabs | 167 × 187 (the tab strip sets the width), fits | 167 × 188, fits |
| w3: a palette with `container-type: inline-size`, short title | 118 × 187, fits | **75 × 188, clipped** |
| w3 with `contain-intrinsic-inline-size: 116px` | — | 130 × 188, fits |
| w4: a wrapping row of 14 buttons, `width: auto`, near the right edge of a 300px dock | **104 × 295** (wrapped to min-content) | 102 × 296 |
| w4 with `width: max-content; max-width: 100%` | 298 × 115 | 298 × 116 |

- **The dock's own flex chain does not block the content size.** The stack's `flex: 1 1 0`, the
  pane's `overflow: hidden` and the host's `flex: 1 1 auto` all let the content through. The
  candidate fix (`flex-basis: auto` on an auto window's stack) changed nothing, so it is not needed.
- **`width: auto` is wrong.** An absolutely positioned box shrinks to fit the space left of its
  `left` edge, so a window moved to the right edge would wrap. An auto axis renders as
  `width: max-content` and `max-width: 100%`. Height is `auto` with `max-height: 100%`.
- **The container-query trap is real in Firefox.** Content with `container-type: inline-size` adds
  nothing to the width (75px: just the "CQ" title and the ×). Chromium still counts a grid's explicit
  tracks. The docs advise `contain-intrinsic-inline-size` on such content (measured to fix it), or a
  fixed window width.
- **SSR:** the size is pure CSS, so the server-rendered window already has its content's size.

## What it settles

- D16 as proposed, with `max-content` in place of `auto`.
- **The position clamp needs the rendered size.** A ResizeObserver on each auto window writes its size
  into `visual` (`floatingSizes`), and the render clamp and the drag start use it. The layout keeps
  `width` and `height` absent.
- **A window with two tabs is auto too.** Its width is the larger of the tab strip and the active
  pane, so it can change when the tab changes. Accepted: the user's resize writes pixels and ends it.

# S4: an auto-sized window after `reconcileDockLayout` (#485 item 5)

Run 2026-12-12 in Chromium with the real Lit front (`harness.mjs`, scenes `#reconcile-…`). A saved window stands at
`left: 1500` with no width, and is reconciled for a viewport of 1000 × 500.

| Content | `left` in the layout | Drawn at | Width | Visible |
|---|---|---|---|---|
| A box of 220 px | 952 | 777 | 223 | all of it |
| Wrapping buttons | 952 | 797 | 203 | all of it |
| A wrapping button bar | 952 | 915 | 85 | all of it |
| A one-row button bar | 952 | 834 | 166 | all of it |

- **The layout data is as the issue says:** `left` is the viewport's width minus 48.
- **The screen is not.** The dock measures the window and draws it inside (`clampBoundsToHost` in `floatingView`). A
  frame callback reads 952, the next reading 3 ms later 777. This note first called 952 "the first painted frame". That
  was wrong, see below.
- A dock made narrower afterwards keeps the window inside (377 of 600). A wider one draws it at the stored 952 again.
  Neither writes the layout or emits `layoutChange`.
- Mercator's own clamp (`inside()` in `tool-windows.ts`) has a unit test on the layout data only. Nothing found in that
  repository shows the strip on a screen.

## Corrected while building (2026-12-12 and 2026-12-13)

A frame callback runs before ResizeObserver, and that runs before the paint. So what a callback reads may never be shown.

| Front | Browser | Painted outside? |
|---|---|---|
| Lit, `probe-first-paint.js` | Chromium, Firefox, WebKit | never |
| Angular demo, `dock-485.spec.ts` with an IntersectionObserver | Chromium | in 0 of 3 runs |
| Angular demo, the same | Firefox | **in 1 of 3 runs, 115 px** |
| React demo, after measuring sooner | Firefox, WebKit | **in 1 of 1 run each, 115 px** |
| Vue demo, after measuring sooner | Chromium, Firefox, WebKit | in 0 of 1 run each |
| Angular demo, with the fix of D9 | Chromium, Firefox | in 0 of 10 runs each |
| React demo, with the fix of D9 | Chromium, Firefox, WebKit | in 0 of 10 runs each |

"Measuring sooner" was the first fix: read the size right after a render instead of in the ResizeObserver. It was enough
for Angular (0 of 10 runs in Chromium and Firefox) and not for React, whose next render is a task of its own. D9's sheet
needs no second render.

An IntersectionObserver reads the rectangle of the frame that is painted. A message posted from a frame callback, which
the probe uses, can report too much: a render may come between the paint and the message.

**Not covered here:** Mercator itself was not run. If the strip stays visible there, something differs from this harness,
such as a dock that is hidden or has no size when it first renders.

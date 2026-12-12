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
- **The screen is not.** The dock measures the window and draws it inside (`clampBoundsToHost` in `floatingView`). Only
  the first painted frame shows the strip: 952 in that frame, 777 in the next, 3 ms later.
- A dock made narrower afterwards keeps the window inside (377 of 600). A wider one draws it at the stored 952 again.
  Neither writes the layout or emits `layoutChange`.
- Mercator's own clamp (`inside()` in `tool-windows.ts`) has a unit test on the layout data only. Nothing found in that
  repository shows the strip on a screen.

**Not covered here:** Mercator itself was not run. If the strip stays visible there, something differs from this harness,
such as a dock that is hidden or has no size when it first renders.

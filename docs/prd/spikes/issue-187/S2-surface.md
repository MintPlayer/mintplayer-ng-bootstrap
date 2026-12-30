# S2 — 500 blocks and 700 connections, in four fronts

2026-12-30. A generated component ([`fronts/core/flow-surface`](./fronts/core/flow-surface/src/index.ts)) in four production builds, Chromium, the owner's desktop with other
programs open (CPU at 41 to 48 % before the run). An empty page measured before, between and after was in time in 96 to 100 % of its frames.
"In time" is a frame of at most 17.5 ms. 90 frames a measurement: enough for a verdict, not for differences of a few percent.

**It works: gestures reach 60 frames a second in all four fronts, and nothing jumps.** [`probe-surface.mjs`](./fronts/probe-surface.mjs), [`probe-text.mjs`](./fronts/probe-text.mjs).

| In time | Angular | React | Vue | Lit |
|---|---|---|---|---|
| Pan, culled | 99–100 % | 100 % | 99 % | 98 % |
| Zoom 100 % to 25 % and back, culled | 99 %, **86 % when first** | 99 % | 99 %, **91 % when first** | 99 % |
| Pan, all 500 rendered | 95–100 % | 98 % | 97–98 % | 99 % |
| Pan at 25 %, all 500 in the window | 99 % | 98 % | 99 % | 99 % |
| Drag 1; drag 50; drag 50 with a mark each frame | 100 % | 100 % | 100 % | 100 % |
| One render with 500 blocks | 6.2–6.9 ms | 8.1 ms | 5.7–6.9 ms | 6.8 ms |
| One render with 88 blocks | 2.3–2.5 ms | 2.6 ms | 2.0–4.2 ms | 1.8 ms |

Whichever front was measured first in a run was slower at zooming out, so that is the start of the browser and not the front.
An earlier run at 100 % CPU gave 123 ms for React's render; it did not come back.

**Right in every front:**
- the block's place in each frame after a drop, after Escape and after a refusal;
- the block during a drag while something else renders. Without the repaint, Vue and Lit put it back for good, and Angular and React didn't;
- the pointer: 61, 37 px moved is 61.00, 37.00 px at 25 %, 100 % and 400 %.

**Text** is as sharp after a zoom as on a page drawn at that zoom from the start: 100 %, 150 % and 400 % in Chromium, Firefox and WebKit, during the zoom as
well as at rest. (At 25 % the pages can't be compared: the reference had fewer blocks.)

## What it decides

- **No `will-change`, also not during a gesture.** With it, a frame cost the main thread 9 to 11 ms with everything in the window; without it 2 to 5 ms, and it was as smooth
  (measured in Vue, twice each).
- **The culled box grows by half a window when zooming out**, so 100 % to 25 % renders twice. It was not measured apart from the layer.
- **Bags kept per block aren't needed.** They save about 2 ms at 500 blocks (Angular: 6.2 to 4.1 ms).
- **The repaint stays**: a `MutationObserver` on `style` and `d` that compares before it writes.

Not looked at: a phone, a slow computer, frames in Firefox and WebKit, and blocks with an app's own content.

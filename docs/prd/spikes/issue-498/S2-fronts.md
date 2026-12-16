# S2 — Which fronts drop a fit (#498)

**Question.** A split without `sizes` arrives after the dock is on screen. Does every front fit its sized stack, or
does one render after the dock's layout frame, so the frame decides on the old DOM?

## Harness

`index.html` + `harness.ts` mount the real dock in one front (`?front=lit|react|vue`) in a 390×600 box (a phone),
with the CAD shape of the issue: a `drawing` pane over a stack of three `size: 'auto'` tool panes.
`front-*.ts` are the three mounts: the Lit element, `@mintplayer/react-bootstrap/dock` and
`@mintplayer/vue-bootstrap/dock`, each with the app holding the layout the way that framework does.
Six scenes (`?scene=`):

| scene        | first layout | later layout                                              |
|--------------|--------------|-----------------------------------------------------------|
| `initial`    | the split    | none (control)                                            |
| `late`       | the drawing  | the split, from a timer once the dock is live (the issue) |
| `late-frame` | the drawing  | the same, from an animation frame (Mercator's `whenStill`) |
| `late-echo`  | the drawing  | the same, the app storing every `layoutChange` and giving it back |
| `helper`     | the drawing  | the split through `showDockPane` (Mercator's `unfoldDrawing`) |
| `weights`    | the drawing  | the split with `sizes: [1, 1]` (Mercator's `foldSketches`) |

The page records whether a splitter panel was ever content-sized (`data-size`), the panels' heights and the last
reported `sizes`. `probe.mjs` runs every front × scene in Chromium, Firefox and WebKit (Playwright):

```
npx vite --config docs/prd/spikes/issue-498/vite.config.mts      # port 4798
node docs/prd/spikes/issue-498/probe.mjs 4                        # 4 runs per case
```

## Result (4 runs per case, 2026-12-15)

| front | `initial` | `late` | `late-frame` | `late-echo` | `helper` | `weights` |
|-------|-----------|--------|--------------|-------------|----------|-----------|
| Lit   | 12/12 | 12/12 | 12/12 | 12/12 | 0/12 | 0/12 |
| Vue   | 12/12 | 12/12 | 12/12 | 12/12 | 0/12 | 0/12 |
| React | 12/12 | **7/12** (Chromium 4, Firefox 3, WebKit 0) | **8/12** (WebKit 0) | **6/12** (Firefox 2, WebKit 0) | 0/12 | 0/12 |

A fitted run ends at 487/105px (the tools' row and caption); an unfitted one at 296/296px.

## What it means

- **`helper` and `weights` are S1's trigger**, in every front and engine: a split with `sizes` is never fitted, and
  `showDockPane` writes them. D4 fixes the helper's half.
- **React drops a late fit (D1).** React renders an update from a timer, a frame or a passive effect in a
  Scheduler task, which can come after the dock's animation frame (WebKit: always). The frame then runs on the DOM
  of the layout before: no `.dock-split` holds the tools yet, so `fitPending` counted them "no longer in a split",
  dropped the fit, and the split rendered with even weights. Lit and Vue render in a microtask, always before the
  frame.
- **Zoneless Angular** renders in a task it races between a timer and a frame (S5): a frame the dock asked for before
  the state changed can run first, as in React. The ng demo's late scene (`afterNextRender`) is the regression check.
- **Q2 (PRD §9):** React can drop the fit, so the React demo gets the scene and its e2e, beside the ng demo. Vue
  cannot, so it gets neither.

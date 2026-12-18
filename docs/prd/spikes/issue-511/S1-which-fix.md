# S1 — Where a tool stack is fitted to the panel before it, and which fix is right (#511)

**Question.** Does #511 reproduce outside Mercator? In which fronts, engines and layouts? And which fix is right: the
issue's two, or one in the splitter?

## Harness

`harness.ts` mounts the real dock from source in one front (`?front=lit|react|vue`, the #498 fronts) in a 1000×600 box,
with a weighted layout, then gives it another one without weights that holds a tool stack. Every frame it records the size
of the fitted pane, whether it is content-sized (`*`, `data-size`) and the inline size it still carries (`{…}`). At the
end it compares the pane with what its content asks for.

| Scene | What stood there, and what replaces it |
|---|---|
| `control` | one stack; then tools, drawing, props |
| `narrower`, `wider` | a panel of 59px or 394px; then the tools in its place |
| `vertical` | the same in a vertical split |
| `turned` | a horizontal split; then a vertical one |
| `fixed` | a panel of 98px; then a stack of `size: 320` |
| `last` | the tools in the last place instead of the first |
| `count` | two panels; then three |

`FIX` patches a candidate into the cores as Vite serves them, so the sources stay as they are:

| `FIX` | What it does |
|---|---|
| `retry` | the issue's fix 1: `fitPending` treats a sized pane with an inline size as not rendered, and tries again a frame later |
| `strip` | the issue's fix 2: `fitPending` removes the inline size before it measures |
| `release` | the splitter removes it from a locked pane in its own MutationObserver callback |

```
FIX=none PORT=4801 npx vite --config docs/prd/spikes/issue-511/vite.config.mts
node docs/prd/spikes/issue-511/probe.mjs 1 all chromium,firefox,webkit 4801
```

## Results (2026-12-18)

**Right in the end**, as runs of `control`, `narrower`, `wider`, `vertical`, `fixed` and `count`, in three fronts:

| | `none` | `retry` | `strip` | `release` |
|---|---|---|---|---|
| Chromium | 3/18 | 18/18 | 18/18 | 18/18 |
| Firefox | 3/18 | 18/18 | 18/18 | 18/18 |
| WebKit | 3/18 | 18/18 | 18/18 | 18/18 |

The three that are right without a fix are the control, once per front. `last` goes wrong as `wider` does, and `turned` is
right without a fix (both measured without a fix in Chromium only).

**Frame by frame** (Chromium, Lit; the content asks for 174px, and 320px in `fixed`):

```
            narrower                          wider                             fixed
none        59*{59} > 60{60}                  394*{394} > 398{398}              98*{98} > 100{100}
retry       59*{59} > 174* > 176{179} > 176   394*{394} > 174* > 176{179} > 176 98*{98} > 320* > 324{329} > 324
strip       59*{59} > 176{176}                394*{394} > 176{176}              98*{98} > 324{324}
release     174* > 176{176}                   174* > 176{176}                   320* > 324{324}
```

In Firefox and WebKit the palette asks for 71 and 72px across instead of 174px, so their numbers differ in `narrower` and
`wider`. The pattern is the same.

## What it means

- **#511 is not a race that is sometimes lost.** The dock always measures before the splitter cleans up, in every front.
- **It goes both ways.** A wider panel before it leaves the tools too wide. A fixed size is ignored.
- **`turned` is right** because the splitter clears its inline sizes when its orientation changes.
- **All three fixes end right. Only `release` is right from the first frame.** The other two paint one frame at the old
  size, and `retry` one more at unscaled weights.
- **`release` touches only the splitter**, which wrote the size. Its callback runs after the render and before the next
  frame, whichever of the two observers runs first: the dock's own callback measures no panes.
- **The last 1.2%** (174 → 176, 320 → 324) is in the control too. The dock shares out the splitter without its dividers
  (972px). The splitter also counts the 3px that the panes slide under each side of a divider (984px).

Not covered: Angular. The harness has no Angular front, so the ng demo's e2e checks it (PRD §7).

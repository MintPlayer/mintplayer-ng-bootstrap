# S3 — When a kept nest is merged, and what the merge costs on screen (#504, PRD Q1)

**Question (Q1).** D1 keeps a nest while one of its splits has no weights. The fit gives the outer split weights, so
the nest can be merged after it. Should the dock merge it right after it writes weights itself, or leave it to the
next normalization? And does the merge move anything?

## Harness

`harness.ts` mounts the real dock from source in one front (`?front=lit|react|vue`, the #498 fronts, at 390×600).
It hands the dock a layout late, through `showDockPane`, as Mercator's unfold does: `vertical(vertical[1,1](drawing,
sketch), tools)`, with the tools `size: 'auto'`. Every frame for 60 frames it records:
- the heights of the drawing, the sketch and the tools (px, `drawing/sketch/tools`; a row is printed only when it
  changes);
- how many `.dock-split` elements the dock renders;
- the pane hosts that moved to another pane body (re-seated: their content loses focus, an `iframe` reloads).

Then, after `|`, it gives the dock `showDockPane(<the layout it reported>, 'sketch')` from a task, as a click would,
and records 40 frames more. `&echo=1` gives the dock back every layout it reports. `&scene=flat` is the control: the
same three panes in one split without weights, no nest, which #504 doesn't touch.

```
npx vite --config docs/prd/spikes/issue-504/vite.config.mts      # :4799
node docs/prd/spikes/issue-504/probe.mjs 2 nest
node docs/prd/spikes/issue-504/probe.mjs 1 flat
```

The probe runs Lit, React and Vue, with and without the echo, in Chromium, Firefox and WebKit. Angular runs the same
core; its zoneless render is a task, like React's (#498 S2).

## Results

Rows are the same in every engine unless noted. React's first row is at times `600/0/0`: the bare layout, sampled
before React rendered the new one.

**1. D1, merged in the fit's commit, weights pushed in the layout frame (as before):**

```
nest  lit/vue    240/196/44 > 300/98/82 > 240/196/44     splits 2 > 1   re-seated 3
nest  react      240/196/44 > 488/4/0 > 240/196/44       (or 195/151/135 for the middle row)
```

The merge reshapes the outer split; for one painted frame its new panels have the sizes the splitter had before.

**2. D1, merge left to the next normalization (an echo guard in `adopt`):**

```
nest  all        240/196/44 > 144/100/236 > 239/195/45 | > 480/60/0 > 240/196/44     splits 2 > 1   re-seated 3
```

The fit itself now paints a frame with the tools at an even share (`144/100/236`). And the merge comes with the
helper's no-op layout, after `|`: every host in the split re-seated and a wrong frame, for a call that changes
nothing.

**3. The control, flat, before any change (the fit #493 shipped):**

```
flat  all        240/196/44 > 195/151/135 > 239/195/46
```

The same wrong frame: the dock pushes the even fallback into the splitter, the fit commits its weights in that
frame, and the render that drops the panel's `data-size` is painted before the next frame pushes them. A #493 bug
in every front and engine, not something the nest causes.

**4. Final: D3 (merge in the commit that weights) and D5 (weights pushed in `afterRender`, none into a split
being fitted):**

```
nest  all        240/196/44 | > 240/196/44                splits 2 > 1   re-seated 3 (once, in the fit's render)
flat  all        240/196/44 > 239/195/46 | > 239/195/46   (the fit's own 2px; the final size as before)
```

Between 3 and 4, a push in `afterRender` alone left Vue a wrong first frame (`146/102/44`; flat `200/156/44`).
Vue attaches a new splitter in the same tick, so the even fallback reached a split whose tools were still being
fitted, around their content-sized panel. A split with a stack being fitted now gets no push until the fit writes its
weights.

After these runs, the Lit spec for D5 found one more case: in jsdom the dock's callback ran before the splitter had
rendered its new panel, and the sizes it pushed were stored but not applied. The push now also waits until the
splitter shows as many panels as the split has children. It only adds a wait; the browsers above showed no frame it
would change.

## Answer

**Q1: right after the dock writes weights (PRD D3).** A merge always reshapes the split and re-seats its pane hosts.
In the fit's commit that happens in the frames the layout arrives in, where the hosts are seated anyway. Left to the
next normalization, it rides on whatever layout the app gives next, a no-op included. The dock then never hands out
a weighted nest, so an echo normalizes to what it has and changes nothing; no guard is needed for it.

**Found on the way (PRD D5):** the dock pushes weights in the render that needs them, from its MutationObserver
callback, which runs after the render and before the paint in every front. A split with a stack being fitted waits
for the fit.

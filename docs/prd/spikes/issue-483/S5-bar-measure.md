# S5 — Measuring a grouped bar (#483)

Page: [s5-bar-measure.html](./s5-bar-measure.html). Script: [run-spikes.mjs](./run-spikes.mjs). Chromium,
Firefox and WebKit, at DPR 1 and 2, 2026-12-11.

The bar has 13 buttons in 4 joined `.btn-group`s, with a `.vr` separator between groups and a `.25rem`
gap. 300 random subsets of the buttons were removed from a live strip. Its real width was then compared
with two predictions made from a measuring copy:
- **naive:** the sum of the widths plus one uniform gap. This is priority-nav's `computeOverflowIds` today.
- **grouped:**
  - within a group, the sum of the visible widths plus (k − 1) inner gaps;
  - between visible groups, the outer gap.

The copy gives an inner gap of −1px (Bootstrap's joined borders) and an outer gap of 9px (gap, separator, gap).

| Largest error over 300 subsets | Chromium | Firefox | WebKit |
|---|---|---|---|
| naive | 25px | 25px | 25px |
| grouped, buttons hidden with `display: none` | 3px | 3px | 3px |
| grouped, buttons **not rendered** | 0px | 0.00003px | 0px |

DPR 2 gave the same numbers as DPR 1.

**Findings.**
- **Overflowed buttons must not be rendered in the strip.** If they are only hidden, Bootstrap's
  `> :not(.btn-check:first-child) + .btn` still gives the first visible button of a group a −1px margin, and
  `:first-child` / `:last-child` give it the wrong corners. So the strip's template renders only the buttons
  that fit (D6), and the menu the rest.
- **The math needs groups, not a per-item gap.** `computeOverflowIds` gains an optional group per item and two
  gaps, inner and outer. Without groups it is exactly today's function, so priority-nav does not change.
- **A group must be `flex: none` in a nowrap row.** By default Bootstrap's `.btn-group` shrinks: a group's
  natural 216px went to 168px at a 300px bar, squashing its buttons.
- **One measuring copy per bar, buttons only.** The copy renders every button once, with its `iconTemplate`
  (the cost priority-nav already pays). Group and separator sizes come from the two gaps it measures. The
  copy's buttons are inert and `aria-hidden`.
- **Q5.** Single buttons overflow, by priority, and an emptied group goes with its separator. The menu repeats
  group headers. Whole-group overflow would waste a whole group's width before anything had to go.

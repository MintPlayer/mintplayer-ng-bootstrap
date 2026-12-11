# S3 — Hit testing across connected and nested lists (#483)

Page: [s3-hit-test.html](./s3-hit-test.html). Script: [run-spikes.mjs](./run-spikes.mjs). Chromium,
Firefox and WebKit, 2026-12-11.

The page has 6 groups (an outer vertical list) of 35 items each (inner wrapping lists), 210 items in a
600px scroller. Over group 2 sits a "floating window" with its own list, and one group is empty.
- **A:** `elementFromPoint`, then the nearest `[data-list]`, then fresh item rects on every move.
- **C:** the same list lookup, with each list's item rects cached and cleared on scroll.

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| ms per hit, A | 0.054 | 0.058 | 0.049 |
| ms per hit, C | 0.008 | 0.018 | 0.008 |
| A and C disagree (2,000 points) | 0 | 0 | 0 |

Every engine resolved the probe points the same way:

| Probe | Result |
|---|---|
| a group's header | the outer list, before that group (`groups`, 1) |
| the left half of item 3 | its list, index 3 |
| the right half of item 3 | its list, index 4 |
| the gap between items 1 and 2 | its list, index 2 |
| the floating window over group 2 | the window's list, not group 2 |
| an empty list, scrolled into view | that list, index 0 |

The first run probed the empty list while it was scrolled out of view, and missed it. A list outside the
viewport cannot be pointed at, so that is right; auto-scroll brings it in.

**Result.**
- **Find the list with `elementFromPoint`.** The topmost element wins, so a floating window over another list
  is handled without any z-order bookkeeping. The innermost `[data-list]` wins too, so a group's header (outside
  its inner list) addresses the outer list.
- **Compute the index from rects cached per list**, cleared on scroll and resize. That is 5 to 7 times
  cheaper, and it stays right while the preview moves things: `getBoundingClientRect` includes transforms.
- **The index rule:**
  - in a vertical list, the first item whose vertical midpoint is below the pointer;
  - in a horizontal or wrapping list, rows by vertical extent, then the first item whose horizontal midpoint
    is right of the pointer;
  - past the end, the length.
- **The ghost must be `pointer-events: none`,** or `elementFromPoint` returns it.
- **A list in an inactive dock tab has no rects and is never hit.** That is correct: it can't be seen.
  "Move to…" reaches it while it is mounted (Q10).

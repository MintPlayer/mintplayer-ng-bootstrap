# S6, S7, S9 — What happens around a panel in the top layer (#512)

Real fronts from source, in Chromium, Firefox and WebKit. The three engines agree on every row.

```
npx vite --config docs/prd/spikes/issue-512/vite.config.mts                         # :4811
PROMOTE=1 PORT=4812 npx vite --config docs/prd/spikes/issue-512/vite.config.mts     # the overlay stack patched (D7)
node docs/prd/spikes/issue-512/probe-moved.mjs                                      # S6
node docs/prd/spikes/issue-512/probe-popups.mjs                                     # S7, S9
```

## S9 — Are the typeahead's list and the navbar's dropdown cut off?

Yes. The share of each that can be pressed (Lit):

| | a plain box | `overflow: hidden` | the dock's top tray |
|---|---|---|---|
| the typeahead's list | 100% | **0%** | **0%** |
| the navbar's dropdown, wide | 100% | **14%** | **14%** |

## S7 — Overlays over a popover

| | today | with D7 |
|---|---|---|
| a tooltip opened in a datatable's filter panel | **0%** | 98–100% |
| a dropdown opened in it | **0%** | 100% |
| a modal opened over an open datepicker | the calendar is painted **over** the modal | the modal covers it |
| a modal over an open More panel | the panel is painted **over** the modal | the modal covers it |
| the same, while the modal fades out | over | **over** |

- The last row is D7 without more: closing takes the host out of the top layer when the fade begins, so the panel jumps in
  front of a modal that is still there. The host has to stay until the fade is over.
- The fade scene first measured a modal that closed at once (its stylesheet gave `.show` no duration, and the overlay reads
  the duration while `.show` is still on), so its "over" said nothing about a fade. Corrected and measured again while
  building D7: the spike's patch is over the modal during a real fade, the built code is behind it, in all three engines.
- A press in a dropdown opened from a filter panel closes that filter panel. The browser closes a `popover="auto"` on any
  press outside it. The pick itself works. Today the dropdown can't be pressed at all.

## S6 — The dock moves a toolbar while its panel is open

The layout moves the toolbar from the top tray to the bottom one, and in a second run moves another toolbar.

| | Lit, React, Vue |
|---|---|
| the panel's element | the same node, in its new tray |
| the top layer | it has left it |
| `aria-expanded` | still `"true"` |
| a `toggle` event | none |
| a ResizeObserver on the panel | one call, after the move |
| another toolbar moves | nothing changes: the dock only moves a pane whose place changed |

- **The ResizeObserver is the signal**, and `trackBeside` already has one on the panel. No frame budget, no check after a
  render.
- In Lit the move detaches and attaches the core as well, and D9 closes it there. **So the other fronts close it too**,
  instead of showing it again: one behaviour in all four.
- Not covered here: Angular. Its e2e does it (PRD §7).

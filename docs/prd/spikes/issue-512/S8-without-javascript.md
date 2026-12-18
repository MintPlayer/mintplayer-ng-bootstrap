# S8 — A panel that isn't cut off, with JavaScript switched off (#512)

**Question.** The owner wants More and the navbar's dropdown to escape a clipping parent without JavaScript too (PRD §8,
Q3 and Q4). Can they, in every engine, and what does the navbar lose by it?

## Harness

Three probes with static markup and scripts disabled. **No library code runs**: the boxes copy the CSS that matters, such as
the `contain: layout paint size style` of `.dock`. They press the toggle, then read the panel's place and how much of it
`elementFromPoint` finds.

```
node docs/prd/spikes/issue-512/probe-noscript.mjs          # five ways, four parents, at the top and the bottom
node docs/prd/spikes/issue-512/probe-noscript-two.mjs      # two navs on a page, left to right and right to left
node docs/prd/spikes/issue-512/probe-noscript-navbar.mjs   # the navbar's dropdown: cap, inline submenu, focus
```

## Results (2026-12-18)

Chromium 151, Firefox 153 and WebKit 26.5.

**1. Escaping.** The same in all three engines:

| | plain, `overflow: hidden` | the dock's containment, or a clipped `transform` | Place |
|---|---|---|---|
| `popovertarget` + `popover`, anchored to the nav by name | 100% | 100% | under the nav, over it at the bottom |
| the same, with the browser's own popover styles only | 100% | 100% | the middle of the screen |
| `<details>`, its panel `position: fixed` and anchored | 100% | **29%** | under the toggle; over it at the bottom, but not in the last two parents |

- A popover with `inset: auto` and no anchor lands in the corner of the screen in Chromium, and over its own toggle in
  Firefox and WebKit.
- The button as the popover's implicit anchor was not placed right in any engine. The probe doesn't set
  `position-anchor: auto`, which may be why. The name works, and the panel belongs at the nav's end anyway.
- Enter opens the popover and Escape closes it, without script. Tab goes to the first link in Chromium and Firefox. In
  WebKit the focus went to no link; whether that is only Safari's setting for Tab and links is not checked.

**2. Two navs with the same anchor name.** The first nav's panel opens under the second one, 240px off, in every engine.
With `anchor-scope` on the nav each opens at its own, also right to left.

**3. The navbar's dropdown as `<details>`,** with a submenu that makes it longer than the screen:

| | bar at the top | bar at 200px | at 200px, in `overflow: hidden` |
|---|---|---|---|
| today | 544px, scrolls | 544px, **184px past the screen's bottom** | **cut off** |
| fixed and anchored, with today's cap | **24px** | 224px, 136px unused | 224px, 136px unused |
| fixed and anchored, capped at `calc(100% - 1rem)` | 544px, scrolls | 344px, scrolls | 344px, scrolls |

The submenu unfolds inline in every row, and `:focus-within` opens the closed menu.

**4. A long panel,** measured while building D12 (`probe-noscript-long.mjs`: 3 and 30 items, the nav at the top, the middle
and the bottom, and right to left inside a left-to-right page):

| | 3 items | 30 items |
|---|---|---|
| the CSS of the first round | right, but on the wrong side of a right-to-left nav | **runs off the screen**, in every engine |
| a `position-area` with capped fallbacks | right, except right to left in Firefox | the same; it scrolls, below or above, whichever has the room |
| **built**: anchored by its edges, an area only in the capped fallback | right everywhere | right everywhere, except right to left in Firefox |

- Firefox puts any `position-area` of a right-to-left box in a left-to-right page a whole panel off the screen. A page that is
  right to left as a whole is fine. So the gap is a panel longer than the screen's room, in Firefox, without JavaScript, in a
  nav whose direction differs from the page's.

**5. What was built,** from the fronts' own server markup and sheets (`server.ts`, `probe-noscript-built.mjs`), opened with
Enter and with JavaScript off: 14 cases per engine. More is 100% pressable in all of them, the dock included, at 3 and at 30
items, above a nav at the bottom, and right to left. The navbar's dropdown is too, with its submenu unfolded inline, except in
the dock's containment, where it is cut off as it was before. These cases stand in a box with the dock's CSS. A real dock
shows no pane content without JavaScript, so neither can be in one (found while writing the e2e).

## What it means

- **More becomes a real button with `popovertarget`**, and its checkbox goes. Without anchor positioning it falls back to the
  browser's own place, the middle of the screen, where all of it can be used.
- **The navbar keeps its `<details>`.** It loses nothing it does today. The gap is a navbar in a dock or in a clipped,
  transformed parent.
- **The cap has to change with the place.** In today's formula `100%` is the trigger's height. For a fixed panel it is the
  screen's. In a `position-area` it is the room below the bar, which needs no assumption about where the bar stands.
- **Every anchor name needs an `anchor-scope`**, on the nav and on each dropdown.

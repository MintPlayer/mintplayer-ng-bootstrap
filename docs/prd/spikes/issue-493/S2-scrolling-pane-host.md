# S2 — a scrolling pane host (#493 D7)

**Question.** Can `.dock-pane-content` get `overflow: auto` without breaking content that scrolls itself, fills
its pane, or sizes itself from its container, and is a scrolling host reachable by keyboard?

**Probe.** [`S2-scrolling-pane-host.html`](./S2-scrolling-pane-host.html) copies the dock's rules for
`.dock-stack`, `.dock-stack__pane` and `.dock-pane-content` into two columns, today's (`overflow` unset, the
pane clips) and the candidate (`overflow: auto` on the host), each holding five kinds of content in a 90 px
pane. `window.measure()` reports the results. Served over HTTP (Playwright refuses `file:`), measured in
Chromium 159 and Firefox 150. WebKit was not measured (#474 skipped it too).

## Results with the candidate (both engines identical)

| Content | Result |
|-|-|
| A palette, 180 px of tools | the host scrolls, every tool reachable (today the pane clips it at 90 px) |
| A list that scrolls itself (`overflow: auto; min-height: 0`) | scrolls itself; the host shows **no** second scrollbar |
| A canvas filling the pane (`flex: 1 1 auto`) | fills; no scroll |
| `container-type: inline-size` content | keeps the pane's width; the host scrolls |
| `height: 100%` content with a border | no stray scrollbar: the flex child shrinks to 86 px |

**Keyboard.** Both engines put a scrolling host with no focusable content in the Tab order on their own, and
ArrowDown scrolls it (Chromium 0 → 40 px, Firefox 57 px). **No `tabindex` is needed**, and adding one would put a
second stop in front of content that has its own.

## Decision

- `.dock-pane-content { overflow: auto }`, in the dock's scoped sheet.
- A toolbar's host keeps `overflow: visible` inside `.dock-toolbar__body` (which clips): a toolbar's content is
  clipped, not scrolled (#483 Q15), and a button bar moves what does not fit into its More menu.
- Nothing changes for content that already fits, scrolls itself or fills its pane; that is the whole demo set
  and Mercator's panels.

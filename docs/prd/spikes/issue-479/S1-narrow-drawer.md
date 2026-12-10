# S1: the narrow layout (D8)

Measured 2026-12-10:
- the ng demo's file manager (production serve), patched live in Chromium at 390×844 and 1280×800;
- `S1-narrow-drawer.html` (a stand-in with the splitter's measured inline widths) in Chromium, Firefox and
  WebKit through Playwright 1.62.1, with touch enabled in Chromium and WebKit.

## Results

| Check | Chromium | Firefox | WebKit |
|---|---|---|---|
| Narrow, closed: tree pane collapsed to 0px, content pane takes the full width | yes | yes | yes |
| Opened by `popovertarget` (no script): drawer 327×full height at the left | yes | yes | yes |
| A popover inside a 0px `overflow: hidden` splitter pane still renders (top layer) | yes | yes | yes |
| Escape closes | yes | yes | yes |
| Focus back on the Folders button after Escape | yes | yes | **no** (a click does not focus a button in WebKit, so there is nothing to restore to) |
| A tap outside closes (light dismiss) | yes | yes | yes |
| Wide: the same element is in flow (167px pane), Folders button hidden | yes | yes | yes |
| Opened narrow, then widened: still a drawer until dismissed | yes, once the drawer look keys on `:popover-open` | yes | yes |

On the live demo (Chromium):
- **The splitter does not refit when a pane is hidden.** With the tree's pane `display: none`, the content
  pane keeps its measured `width: 166.8px` of 342px. The engine's inline `width` and `flex` must be
  overridden below the breakpoint (`width: auto !important; flex: 1 1 0 !important; min-width: 0`), and the
  tree's pane collapsed to `0` (not `display: none`: an ancestor with `display: none` would hide the open
  popover too). Without `min-width: 0` the datatable's min-content width pushes the pane 6px past the host.
- After the viewport went 1280 → 390 → 1280 the engine still had its own sizes (548/548), so the
  overrides do not disturb it.
- Choosing a folder in the open drawer navigates (crumb "Documents"), but the drawer stays open: the
  core must close it.
- The treeview keeps one tab stop when its element moves into the top layer (it is the same element).

## What it settles

- **D8 mechanism: (a), the tree pane itself as `popover="auto"`.** It needs no second treeview and no
  offcanvas, works in three engines, and opens with no script. (b) and (c) were not built: (a) passed
  every check, and both would keep a second copy of the tree's state.
- **Breakpoint: `@container` on the host, 36rem.** The host gets `container-type: inline-size`. The
  file manager always has a width from its context (it fills its parent), so the zero-intrinsic-width trap
  of CLAUDE.md does not bite. Note it in the README all the same.
- **CSS (in the group's sheet):**
  - drawer look on `.tree-pane:popover-open`, outside any container query;
  - wide: `.tree-pane[popover]:not(:popover-open)` back in flow (`display: block; position: static`
    and the UA's popover box reset), Folders button `display: none`;
  - narrow: the tree's pane `width: 0 !important; flex: 0 0 0 !important; overflow: hidden`, the divider
    hidden, the content pane `width: auto !important; flex: 1 1 0 !important; min-width: 0`.
  The `!important`s override the splitter engine's inline style. A splitter API to hide a panel would be
  cleaner, but the engine cannot see a container query without a ResizeObserver (#329).
- **Core:**
  - `aria-expanded` on the Folders button follows the popover's `toggle` event (Escape and light dismiss
    close it natively);
  - choosing a folder closes the drawer;
  - on close, if focus was inside the drawer, the core moves it to the Folders button itself (WebKit
    does not).
- **No-JS (PRD §6):** the drawer opens without script, but its tree items cannot navigate. Recommendation:
  render the Folders button disabled until hydrated, like the toolbar, so no-JS users meet no dead end.

## Not measured

- A real Android phone and iOS Safari, as the issue asks: the owner's device check. Look at the drawer
  (open, choose, Escape via the back gesture), a long press on a row (context menu), and scrolling a long
  list. No #479 change touches the touch paths, since D12 ignores touch.

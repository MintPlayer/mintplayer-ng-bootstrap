# S2: a button drag over a background tab (#485 item 1)

Run 2026-12-12 in Chromium with the real Lit fronts (`harness.mjs`, scene `#tabs`): bars `a` and `b` are tabs of one
stack, `b` in the background; bar `c` stands in a pane beside them. All three share a `connect` key.

| Case | Result |
|---|---|
| Drag from `c`, hold 1.6 s over the tab of `b` | Nothing happens. The issue is confirmed |
| Events the tab gets during that drag | None. The engine captures the pointer, so `pointerenter`, `pointerover` and `pointermove` go to the dragged button. The tab gets them only after the release |
| Drag from `c`, pane `b` activated mid-drag (a click sent to its tab) | Works with no other change: the line shows in `b`, and the drop moves the button there. Where the focus goes was not looked at |
| Drag from `a`, pane `b` activated mid-drag | **The drag ends at once.** No line, no ghost, and the drop does nothing |

**Why the last case fails.** Bringing `b` forward sends the host of `a` to `.dock-parking` (`seatPaneHosts`). In the
Lit front that move disconnects the bar, which destroys its `SortableList`, and `destroy()` ends the active drag
(`sortable-list.ts`). The issue doesn't mention this case; it only describes a drag from a third window. It is the more
natural one: two bars in tabs of the same window.

**So the dock can't notice the drag by itself.** The engine has to tell it, and the pane a drag started in has to stay
where it is until the drag ends.

## S2b: hide the pane instead of moving it

Run 2026-12-12 with the Lit fronts, and with D4 built in `seatPaneHosts`: the host is hidden where it is while it holds
`[data-sortable-dragging="pointer"]`. Probes: `probe-same-stack.js` through `probe-browsers.mjs` (headless Chromium,
Firefox and WebKit), and `probe-touch.js` (Chromium, through CDP).

| Case, bars `a` and `b` in one stack | Chromium | Firefox | WebKit |
|---|---|---|---|
| Mouse: `b` comes forward mid-drag, the drop in `b` lands | yes | yes | yes |
| Escape mid-drag: nothing moved, the pane is parked | yes | yes | yes |
| Pane `a` can be shown again afterwards | yes | yes | yes |
| Touch: hold, `b` comes forward, the drop lands | yes | – | – |

- **No `pointercancel`** in any of them. The engine listens on the document, so it doesn't need the capture of an
  element that is hidden. The fallback (capture on the root element) isn't needed.
- **The end of the drag** reaches the dock through its own `MutationObserver`, with the marker in its attribute filter.
- **The focus is lost.** Hiding the pressed button drops the focus to `<body>`, so it doesn't follow the button to `b`.
  The engine has to remember that the item had it (plan, M6).
- **A hidden list measures 0 × 0 at the page's corner.** `#hit` would find the source list "near" a pointer there, so
  M6 leaves out lists that aren't displayed.

**Not measured:** Angular, React and Vue, which the e2e specs cover (plan, M1), and a real phone.

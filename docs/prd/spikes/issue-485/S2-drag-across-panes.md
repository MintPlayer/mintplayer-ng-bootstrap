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

**Not measured yet (plan, S2b):**
- the same-stack case in Angular, React and Vue, where moving a host doesn't disconnect a component, but the captured
  element does become hidden;
- Firefox and WebKit;
- touch, where the browser binds the gesture to the element first touched.

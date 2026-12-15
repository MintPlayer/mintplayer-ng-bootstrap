# S2 — closing with overlays inside (#494 D11)

**Question.** A dropdown or tooltip opened from a palette renders into a body host, outside the dock. How does the
dock tell "focus or a press went into an overlay from my slide-out" from "the user left"?

## Decision

- **Any body host counts as inside.** `insideSlideOut(node)` is true for the slide-out, the dock's own strips, and
  anything under `[data-mp-overlay]` (`BODY_HOST_ATTRIBUTE` from `@mintplayer/ui-core/overlay`). The overlay does not
  record its opener, and none was added. The cost: an overlay opened from elsewhere that stays open while a slide-out
  is open (most close on the press that opened the slide-out) also counts as inside, so focus moving into it keeps
  the slide-out open. An app's own popup that is not a ui-core body host counts as outside.
- **The press rule** is a document `pointerdown` listener in the capture phase, registered only while a slide-out is
  open. It reads `composedPath()[0]`, so a press inside a shadow root is judged by its real target.
- **The focus rule** is a document `focusin` listener in the capture phase, registered with it. It replaced a
  `focusout` listener on the dock: focus that went into a body host has left the dock, so when it moved on from there
  to the page, the dock heard nothing, and the slide-out stayed open. Found in the browser (below); the Lit spec covers
  it now.
- **Focus that goes nowhere** (a press on a bare spot) fires no `focusin`: the press rule decides.
- **Escape** is a bubble-phase `keydown` on the dock that respects `defaultPrevented`, so a dropdown inside that
  handles its own Escape closes only itself.

## Measured (Chromium, `playwright_node` MCP, the ng demo)

The CAD palettes hold no dropdown, so a stand-in body host was appended to `<body>`: `div[data-mp-overlay]` with a
button, at `z-index: 2000`.

| Step | Slide-out |
|---|---|
| Focus moves from the slide-out into the stand-in, by `focus()` and by a click | stays open |
| Focus moves from the stand-in to a page button (first build) | **stayed open: the bug** |
| The same after the `focusin` change | slides back |
| Escape in the slide-out | slides back; focus on its strip tab |
| A click in the drawing | slides back; the drawing got `pointerdown`, `mousedown` and `click` |

## Not measured

The order of `focusout`, `focusin` and `pointerdown` when a real `bs-select` opens. The rule does not depend on it:
both listeners only ask whether the new target is inside.

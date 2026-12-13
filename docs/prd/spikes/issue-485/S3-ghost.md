# S3: the ghost of an icon button (#485 item 4)

Run 2026-12-12 in Chromium with the real Lit front (`harness.mjs`, scene `#bar`), `display="icon"` and an
`iconTemplate`.

- **Today:** the ghost's content is the text `Copy`, 52 px wide, in a box with 40 px of room. The sheet cuts it with an
  ellipsis: "C…".
- **A clone of the button in the ghost,** with the ghost's own padding and border removed: the icon shows, with the
  button's own border, colour and radius. The button styles reach it in the top layer, because the clone keeps its
  classes and its `data-mps` stamp.
- **What must come off the clone:** `data-sortable-dragging` (it dims the clone to 0.4), `data-sortable-item`,
  `aria-describedby`, `tabindex`, the bar's own `data-bb-*` attributes, and every `id` inside it.

**A trap for whoever repeats this:** the `playwright_node` browser has a window, and the real mouse pointer reaches the
page. In the first screenshot of the clone the ghost was missing: it had followed the real pointer out of the picture.

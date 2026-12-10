# S3: drag to move (D12)

Measured 2026-12-10 against the ng demo's file manager (production serve, list view, 1280×800) in
Chromium, Firefox and WebKit (Playwright 1.62.1), with mouse drags between rows. No D12 code exists yet.
The probe watched what the browser and the datatable do with such a drag today, so the core knows
what it must handle.

## Results

| Check | Chromium | Firefox | WebKit |
|---|---|---|---|
| One `elementFromPoint(…).closest('tbody tr[data-row-key], [role=treeitem][data-node-id], [data-fm-navigate], .icon-card')` finds a row (`data-row-key`), a tree item (`data-node-id`) and a crumb (`data-fm-navigate`, `""` for Home) | yes | yes | yes |
| Drag from row 1 to row 3: `click` fires on `TBODY` (the common ancestor), so the datatable ignores it | yes | yes | yes |
| Same drag: text selected across the rows ("Documents — … Music — …") | **yes** | no | **yes** |
| Drag out and back to the starting row: `click` on that row, which selects it | yes | yes | yes |
| `preventDefault()` on the row's `pointerdown`: no text selection | yes | yes | yes |
| …but focus no longer follows a plain click (row "music" selected, focus stays on "docs") | yes | yes | yes |
| `user-select: none` on `tbody`: no text selection, and click and focus behave as before | yes | yes | yes |
| `dragstart` or `pointercancel` during any of these drags | none | none | none |

The treeview already has `user-select: none`; the datatable's cells have `auto`.

## What it settles

- **Hit test:** `elementFromPoint` at the pointer, then `closest()` on the selector above. Each kind carries
  its folder id in its own attribute; a file row or card is not a target. The ghost must be
  `pointer-events: none`, or it is the hit.
- **Text selection:** `user-select: none` on the list's rows and on the cards, in the group's sheet
  (anchored, `/*! @mps-global */`, on the datatable rows the file manager renders), and `user-select: text`
  back on the rename input. **Not** `preventDefault` on `pointerdown`: that also stops focus following
  the click, which breaks the datatable's keymap.
- **The click after a drag:** a drag that ended where it started still clicks that row. The core
  swallows the next `click` (capture, `stopPropagation` + `preventDefault`) after `DragGesture.end()`
  reports a drag. A plain press without movement stays a click.
- **Ghost:** a `popover="manual"` element in the template, shown during the drag, so it is in the top
  layer above any clipping or stacking ancestor. It has `pointer-events: none`, and its position is a
  `:style` binding the core computes (like the context menu's). It shows the dragged name, or "n items".
- **Auto-scroll (not measured; needs the code):** while the pointer is within 2rem of the top or bottom
  edge of the scroller under it (`.content-body` or `.tree-pane`, both measured as the scrollers), a rAF
  loop scrolls that scroller at a speed proportional to the depth. It stops on leave, drop or Escape.
  Virtual scrolling re-renders rows as it scrolls; the hit test reads the DOM at drop time, so it sees
  the current rows.
- **Column resize:** no conflict. Its handles live in `thead` (`datatable.core.ts` `onPointerDown` acts
  only on `.resize-handle`), and D12 starts only from `tbody` rows and cards.
- **OS file drag (D11):** no conflict. An OS drag into the page fires HTML5 `dragenter`/`dragover`/`drop`,
  never `pointerdown`, so the two paths never meet. The links' `draggable="false"` (S6) keeps a native
  drag from starting inside the page.

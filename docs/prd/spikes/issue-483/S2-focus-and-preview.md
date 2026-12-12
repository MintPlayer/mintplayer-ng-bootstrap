# S2 — The drop preview and focus while the consumer owns the data (#483)

Page: [s2-focus-move.html](./s2-focus-move.html). Script: [run-spikes.mjs](./run-spikes.mjs). Chromium,
Firefox and WebKit, 2026-12-11.

**What the fronts do to a moved node.** Each front reorders keyed nodes by moving them: Angular's `@for` with
`track`, React's `key`, Vue's `:key`, Lit's `repeat`. The page measures whether a focused node stays focused
when it is moved.

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| `insertBefore` keeps focus | no | no | no |
| `append` keeps focus | no | no | no |
| `moveBefore` exists | yes | yes | no |
| `moveBefore` keeps focus | yes | yes | — |

**Result.**
- **Every front loses focus on a keyboard move.** So the engine restores it after the consumer's re-render.
- **No ids are needed for that** (Q11):
  - The engine holds the moved element.
  - When the consumer keys by identity or `trackBy`, the same node comes back, connected, at its new place.
    The engine focuses it.
  - When the consumer rebuilt its objects, the old node is gone. The engine then focuses the item at `to.index`
    in the target list.
  - The engine waits for the change with a MutationObserver on the lists involved, bounded by a few frames,
    like `whenRendered` in #481.
- **`moveBefore` cannot be relied on.** WebKit lacks it, and the fronts don't use it.

**The preview (decided by reading, D2).** The list never reorders the consumer's DOM during a drag.
- An **insertion indicator** (a line between two items) and a **ghost** (the item's label) both render in one
  top-layer popover owned by the engine. CSS custom properties place it, as the file manager's ghost does
  (`file-manager.core.ts:1292`).
- The dragged item is marked `data-sortable-dragging` and dims.
- Transforms on the consumer's nodes are rejected:
  - They would fight the fronts' own style bindings.
  - `getBoundingClientRect` includes transforms, so the hit test would read moved rects (S3).
- **What only the real components can show.** Whether a nested list works in all four fronts, and the jump
  between the drop and the consumer's re-render, are checked by the M1 e2e on the real `sortable-list`.

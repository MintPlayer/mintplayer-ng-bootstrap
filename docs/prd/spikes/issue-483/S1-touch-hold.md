# S1 — Touch: hold to drag against page scroll (#483)

Page: [s1-touch.html](./s1-touch.html). Script: [run-spikes.mjs](./run-spikes.mjs) (Chromium only: CDP
`Input.dispatchTouchEvent`, 390 × 700, `hasTouch`, `isMobile`). Run 2026-12-11.

Each scenario is a touch on item 6, then 12 moves of 15px upward 16 ms apart. "quick" moves after 30 ms, and
"hold" after 700 ms. The hold in the page is 600 ms.

| Variant | Scenario | Page scrolled | `pointercancel` | `pointermove` after the hold | `touchmove` prevented |
|---|---|---|---|---|---|
| A: no `touch-action`, `preventDefault` after the hold | quick, body | 165px | 1 | 0 | 0 |
| A | hold, body | 0 | 0 | 12 | 12 |
| A | quick, handle | 165px | 1 | 0 | 0 |
| A | hold, handle | 0 | 0 | 12 | 12 |
| B: `touch-action: none` on the handle | quick, body | 165px | 1 | 0 | — |
| B | hold, body | 165px | 1 | 1 | — |
| B | quick, handle | 0 | 0 | 0 | — |
| B | hold, handle | 0 | 0 | 12 | — |

**Result.**
- **Variant A works for the whole item:**
  - A quick swipe scrolls the page, and the browser cancels the pointer, so no drag starts.
  - A hold then a move drags, and the page does not move. Every `touchmove` after the hold was still
    cancelable.
  - This is what the file manager does (`file-manager.core.ts:1438-1441`).
- **Variant B:**
  - The handle can never scroll the page.
  - The body can never drag.
  - A hold on the body is lost to scrolling.
- **No `contextmenu` and no callout under emulation.** Real devices differ:
  - Android Chrome fires `contextmenu` on a long press.
  - iOS Safari shows its callout unless `-webkit-touch-callout: none` and `user-select: none` are set.
- **Decision (D2, Q3):**
  - Touch drags the whole item, after the hold, with variant A.
  - The engine cancels `contextmenu` while a press is held, and the item carries `-webkit-touch-callout: none`
    and `user-select: none` while it is draggable.
- **Owner check before merge:** an iPhone and an Android phone, in the button bar demo's customize mode. Check
  that a swipe scrolls, that a hold drags, and that no callout or selection appears. Emulation cannot show
  these.

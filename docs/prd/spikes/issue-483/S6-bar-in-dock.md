# S6 — A button bar inside a dock toolbar (#483)

Script: [s6-dock.mjs](./s6-dock.mjs), against the ng demo's CAD dock (`/enterprise/dock`). Chromium,
Firefox and WebKit, 2026-12-11.

A stand-in bar replaced the Standard toolbar's content: a clipping host (`overflow: hidden; min-width: 0`)
around a nowrap strip of 14 buttons, 873px wide. The viewport was then narrowed. All three engines gave the
same numbers:

| Viewport | Toolbar | Body (client / scroll) | Bar host | Dock's `overflowing` |
|---|---|---|---|---|
| **The dock as it is** (pane content `flex: 0 0 auto`, #474) | | | | |
| 1400 | 899 | 873 / 873 | 873 | — |
| 900 | 734 | 708 / 873 | **873** | true |
| 600 | 562 | 536 / 873 | **873** | true |
| **Opt-in** (pane content `flex: 0 1 auto; min-width: 0`) | | | | |
| 1400 | 899 | 873 / 873 | 873 | — |
| 900 | 734 | 708 / 708 | **708** | — |
| 600 | 562 | 536 / 536 | **536** | — |

**Findings.**
- **As it is, a bar in a toolbar cannot overflow.**
  - #474 keeps a toolbar's content at its own size, so that the body scrolls and the dock can tell.
  - The bar's host therefore stays 873px wide in a 536px body. It never learns that it has less, and the dock
    marks the toolbar overflowing.
  - No CSS inside the bar can fix this: a percentage against a content-sized parent is cyclic.
- **With the pane content allowed to shrink:**
  - the bar gets exactly the body's width;
  - the toolbar still takes the bar's full width when the row has room;
  - the dock's flag stays off.
- **So the dock gets an opt-in, per pane (D10):** `overflow: 'scroll' | 'content'` in `DockPaneOptions`.
  - `scroll` (the default) is #474's behaviour, unchanged.
  - `content` shrinks the pane's content with its toolbar, along the toolbar's axis, so the content handles its
    own overflow.
  - It cannot be the default. Ordinary content would then squash its own buttons instead of letting the body
    scroll.
- **Layering.**
  - The dock's root is `position: relative` with `z-index: auto`, so it is not a stacking context.
  - Floating windows (z 10 and up) and a body-level overlay at z 1000 (Bootstrap's dropdown) share the root
    stacking context, and the overlay was on top in every engine.
  - But `promoteFloating` adds 2 on every raise, and the value persists (F3). After about 500 raises a window
    covers dropdowns, and after about 510 the fixed navbar too.
  - So the compaction ceiling (D8, Q13) is **500**, not 9000. Above it, normalize renumbers the floating
    windows to `10 + 2 × rank`.

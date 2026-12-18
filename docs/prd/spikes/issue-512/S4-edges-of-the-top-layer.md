# S4 — What else changes when the panel is in the top layer (#512)

**Question.** S3 picks `popover="manual"`. What does that break: a long panel, a modal over it, a nav that gets room
again, a nav that moves in the document?

`probe-edges.mjs` runs each case on the S3 harness (both servers running). The modal case reads a **pixel** of the
screenshot: `elementFromPoint` skips the panel once the modal makes it inert, so it would say "covered" while the panel
is painted on top.

## Results (2026-12-18; the same in Chromium, Firefox and WebKit)

The window is 620px high.

| Case | Result |
|---|---|
| 30 items more, top tray | 8 to 1313px: past the window's end, and pushed back **over the nav and its More button** |
| the same, capped at the room on the larger side | 135 to 612px, under the nav, all of it pressable (it scrolls) |
| the same in the bottom tray, capped | 8 to 405px: it opens above the nav |
| a modal overlay opened while it is open, `today` | the modal covers the panel |
| the same, `popover` | **the panel is painted over the modal** |
| the same, `popover+host` | the modal covers the panel |
| the nav gets room for every item while it is open, `today` | **an empty box of 160×18px stays open**, and `aria-expanded="true"` stays on a More button that is now invisible |
| the nav's element moves in the document while it is open, `popover` | the panel leaves the top layer, `aria-expanded` stays `"true"`, and the panel shows where it would without the top layer |

## What it means

- **A cap is needed.** Today the page can scroll to a long panel's end. A fixed one has no such way out, and the clamp in
  `besidePlacement` pushes a panel that fits nowhere over its own anchor. Capped at the room on the larger side, it always
  fits on one side.
- **The overlay stack has to know about the top layer.** Its own contract is "z-order by open order"
  (`overlay-stack.ts:10`). Nothing in `<body>` can be above a popover, whatever its z-index.
- **The empty box is a defect of today**, which the top layer would only make more visible.
- **The browser closes a popover whose element moves, and the core does not hear of it.** The core's state has to be
  reconciled with it. In Lit a move also detaches and attaches the core. In the other fronts it does not, and the dock
  moves pane content itself (`seatPaneHosts`). S6 in the plan measures that.

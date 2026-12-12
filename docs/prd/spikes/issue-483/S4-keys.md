# S4 — Keyboard collisions (#483)

Page: [s4-keys.html](./s4-keys.html). Script: [run-spikes.mjs](./run-spikes.mjs). Chromium, Firefox and
WebKit, 2026-12-11.

**What was measured.**
- In all three engines, every chord reached the page's `keydown`: Alt+ArrowLeft/Right/Up/Down, Alt+PageUp/
  PageDown and Alt+Home/End.
- With `preventDefault`, the page stayed.
- **The control is inconclusive.** Without `preventDefault`, a synthesized Alt+ArrowLeft did *not* go Back in
  any engine. Playwright's keys reach the page but not the browser's own shortcuts, so this run cannot show
  that `preventDefault` keeps the page against a real Alt+Left.

**What is known without the run.**
- Chrome and Firefox let a page take a non-reserved shortcut by cancelling its `keydown`. The reserved ones
  are Ctrl+N, Ctrl+T, Ctrl+W and the like.
- Alt+Left and Alt+Right are not reserved. The engine cancels them only when it acts: inside a sortable list,
  on an item, with a move to make.

**Result.**
- **The keymap stays:**
  - Alt+Arrow along the axis, and Alt+Home/End (`reorderTarget`);
  - Alt+PageUp/PageDown to the previous or next connected list;
  - `preventDefault` only when a move happened. *(Replaced by PRD Q17, 2026-12-12: the list always keeps its
    chords, and announces the item's position when it cannot move.)*
- **Owner checks before merge, with a real keyboard:**
  - Alt+Left on a horizontal list's item does not go Back, in Chrome and Firefox on Windows.
  - What NVDA speaks for one move, in browse and focus mode: the announcement once, and not again as the
    focused item's name.

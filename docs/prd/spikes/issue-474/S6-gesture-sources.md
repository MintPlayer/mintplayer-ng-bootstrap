# S6 — Gesture sources and slot context (#474)

Settled by reading the existing tear-off path (`dock.core.ts`) and the generated fronts, plus #465 S1.

## Caption tear-off

- **The tab tear-off already survives a re-render.**
  - `convertToFloating` removes the pane from its stack mid-gesture, and the tab element under the
    pointer is replaced.
  - The drag still continues, because it is driven by window listeners in the capture phase
    (`startDragTracking`), not by the tab.
  - Touch captures the pointer on the dock root (`armTouch`), which survives the re-render.
- **A tool caption works the same way.** Past the threshold, tear off the whole stack into a new
  floating window at the stack's rectangle. Capture the pointer on the root and continue with
  `beginFloatingDrag` on that window: its window listeners do not need the caption element.

## Thumb, caption and content handle

- **None of them has a click action** (the caption's × is excluded first, as the floating ×
  already is). So none needs the tab's touch long-press, which exists to keep a tab's tap and its
  strip swipe.
  - Each arms after the same small move for every pointer type: 5px for a mouse or pen, 10px for
    touch.
  - Each is `touch-action: none` in the sheet. touch-action is frozen at touchstart, so it must be
    there from the first frame.
- **`[data-dock-drag-handle]`** gets `touch-action: none` through an anchored rule:
  `.dock-pane-content[data-mps=dock] [data-dock-drag-handle]` (`@mps-global`, final form).
- **A consumer button with the handle attribute keeps its click.** A press without movement never
  arms. After a drag, the pointer is released elsewhere, so no click fires.

## Slot context

- **#465 S1 measured this:** a kept slot given a new context object on every render is not
  re-created, in all four fronts.
- **The dock's teleport is no different:**
  - Lit re-renders `teleport(p.host, …)` into the same host.
  - Vue's `<teleport :to>` keeps its target.
  - React's portal is keyed by pane.
  - Angular's outlet updates its context in place.
- **M3's Lit spec checks it:** after a pane floats (so its `floating` changes), its content element
  is the same instance.

## What it settles

- D8, D11 and D12 need no compiler change.
- The new gestures share one arming helper: threshold, then the gesture. The tab path keeps its
  touch long-press.

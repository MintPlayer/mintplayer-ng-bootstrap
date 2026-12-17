# S3: double-click against drags, and touch (#507 D8, D10)

**Question.** Does a double-click reach the tab, the tool caption and the floating caption while each of them arms or
starts a drag on the press? And how does a drag that starts on a maximised window restore it?

**Read** (`dock.core.ts`, 2026-12-17):

- A **tab** (`onPointerDown` → `armPaneDrag`) and a **tool caption's title** (`armDrag` → `tearOffStack`) only arm:
  the drag begins after 5px (10px for touch) of travel, and a release before that is a click. Nothing captures the
  pointer before the drag begins, so both clicks and the `dblclick` land on the tab or the title. The first click
  activates the tab (or reports the caption, #486); the second does nothing new.
- A **floating caption** starts its drag on the press (`beginFloatingDrag`): it captures the pointer on the chrome,
  raises the window, shows the edge guides, and the window follows every pixel of travel. `windowMoved` (the 5px
  threshold) only decides whether the release's click still counts as a press on the caption. The capture puts the
  click on the chrome, measured for #486 in three browsers, and the `dblclick` with it: `closestOwn(target,
  '.dock-floating__chrome')` finds it. A toolbar window is the exception (its drag re-renders the toolbar, and its
  `dblclick` arrives on the root, `captionPress`). It keeps "dock back" (D8).
- `preventDefault()` on `pointerdown` suppresses only the compatibility mouse events, never `click` / `dblclick`.

**Answer.** Every double-click target in D8 works as it is: `onDblClick` gains the three cases (a tab, a tool
caption's title, a non-toolbar window's chrome) after the two it has.

**The maximised window's drag (D10).** It must not move on the press. So a press on a maximised window's chrome
arms instead (`armDrag`, the same thresholds). When the drag begins:

1. the window's restore box is `floatingBox(index)`: its `bounds`, with an auto axis at the size last measured
   before it was maximised (S2: the size observer skips a maximised window);
2. the pointer's place across the maximised caption, as a fraction of its width, and its offset from the caption's
   top, are kept;
3. the window is restored at `left = pointer − fraction × restored width`, `top = pointer − offset` (clamped into
   the host), published (`commit`, so the view drops `data-maximized` in the same render the drag starts in), and
   `beginFloatingDrag` takes over from that box with the move event as its start.

**Touch.** A double tap sends `dblclick` where the browser does not keep the double tap for zooming. The dock's
captions and tabs are `touch-action: none` (#485), so it arrives. The caption button (`maximizeButton`) and the
shortcut do not depend on it. A long press stays a drag (#485): the context menu has no touch gesture of its own, as
D8 says (right-click, Shift+F10, ContextMenu). That a real phone sends the double tap is for the owner's check on a
device, like #489's.

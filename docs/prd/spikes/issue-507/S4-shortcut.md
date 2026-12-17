# S4: the shortcut, Shift+Alt+Enter (#507 D8)

**Question.** Does Shift+Alt+Enter reach the dock, and can an app inside a pane keep it for itself?

**Read** (2026-12-17):

- The dock's `onKeyDown` listens in the **capture** phase on the root, so move mode and toolbar move mode see their
  keys before a pane's content does. A shortcut there would beat every app binding inside a pane. So the maximise
  key gets a **bubble-phase** listener of its own on the root (the precedent is `onSlideOutEscape`), which acts only
  when `defaultPrevented` is false: an app that handles Shift+Alt+Enter calls `preventDefault()` and keeps it.
- In move mode, `onMoveModeKey` takes Enter before it looks at the modifiers and commits the move, consuming the key:
  the bubble listener then sees `defaultPrevented` and does nothing. In toolbar move mode the same.
- Browsers: no page-level default for Shift+Alt+Enter in Chromium, Firefox or Safari (Alt+Enter is an address-bar
  key only). On Windows, Alt+Shift is the input-language hotkey only when released with no other key between, so
  Enter in between does not switch. On macOS `event.key` is still `Enter` with Option+Shift, and `altKey` is set.
- Screen readers: NVDA and JAWS use Insert / CapsLock as their modifier and do not take Shift+Alt+Enter in browse or
  focus mode. In NVDA's browse mode, keys go to the virtual buffer, as with every dock key (#474 D8): move mode has the
  same constraint.
- Mercator (`C:\Repos\MintPlayer.Spark`): no binding for Alt+Enter or Shift+Alt+Enter anywhere (grep, 2026-12-17).

**The pane it acts on.** The pane focus is in: the focused element's closest `[data-dock-pane-body]` (content), or
its tab, caption or floating chrome (`data-pane`). A focused element in the slide-out, a tray or a strip is not in a
maximisable place (D4): nothing happens and the key is not consumed. When the key acts, it is consumed.

**Answer.** Shift+Alt+Enter, a bubble-phase root listener, skipped when `defaultPrevented`, when move mode or
toolbar move mode is on, and on a repeat.

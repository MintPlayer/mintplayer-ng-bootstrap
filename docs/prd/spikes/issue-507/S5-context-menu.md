# S5: the context menu (#507 D8, Q6)

**Question.** Compose the `context-menu` directive (`ui-core/context-menu`, a panel in a body host), or render a menu
the dock owns?

**Read** (2026-12-17):

- No `.view.vue` template composes another group's directive: the compiler emits a directive for a consumer's
  element, not for a node inside another group's template. Composing it would be new compiler work.
- The directive's panel lives in a body host. The dock's outside-press and outside-focus rules (#494 D11) treat
  everything outside the root as outside, and #494 had to learn which body-host overlays focus may go to. A menu
  outside the root would reopen that.
- The file manager renders its own menu inside the component (`file-manager.core.ts` `openMenu` / `closeMenu`,
  `role="menu"` / `menuitem` bags in `file-manager.ts`, `.context-menu` in its sheet), the precedent for a component's
  own command menu.

**Answer: a dock-owned menu**, rendered by the dock manager's template inside the root (like the slide-out), with
its state in `DockVisualState` (`menu: { pane, x, y, items } | null`) and its items from the pane's options. The
server renders no menu (it is closed), so nothing differs between server and client.

- `role="menu"` with `role="menuitem"` buttons, a roving `tabindex`, Up/Down/Home/End, Enter/Space to pick, Escape
  or Tab to close, focus back to the tab or caption it was opened from. An outside press closes it.
- Opened by `contextmenu` (right-click; `preventDefault` only when the dock opens a menu) on a tab, a tool caption's
  title or a non-toolbar floating caption, and by Shift+F10 or the ContextMenu key on the same, focused. A keyboard
  open anchors to the element's bottom-left corner, a pointer open to the pointer.
- **Clipping.** The root has `contain: paint`, so the menu cannot leave the dock's box. It is placed inside the root
  and clamped into it, flipping up or left when it would cross the bottom or right edge; in a dock smaller than the
  menu it scrolls (`max-height: 100%`). A dock is a workspace, much larger than a five-item menu, so this is accepted.
- It stacks above the floating layer and the intersections (`z-index` above 120, below the edge guides at 9000,
  which only show during a drag, when no menu is open).
- Items (Q6): Maximize or Restore, Move, Float, Auto-hide, Close, each only where allowed. Move starts keyboard move
  mode on the pane with focus back on the tab or caption, so a pointer user who picks it can still drop with the keys.
  Float does what move mode's F does (`commitMoveAsFloat`). Auto-hide only for a stack that may auto-hide
  (`autoHideSide` not null, `canAutoHide`); Float only for a docked pane that may float.

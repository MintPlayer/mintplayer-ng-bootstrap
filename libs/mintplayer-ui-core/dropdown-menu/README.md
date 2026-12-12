# `@mintplayer/ui-core/dropdown-menu`

The menu behaviour of a rendered `.dropdown-menu` (the WAI-ARIA menu pattern), shared by the dropdown, the
navbar's dropdowns and the button bar's "More" menu. It has no trigger or positioning of its own.

`attachDropdownMenu(menu, { onSelect?, mode? })` owns it and returns the disposer. It re-syncs on every
child-list change, so items a front adds or removes later are covered.

- **`mode: 'menu'`** (default): every item's control gets `role="menuitem"` and one roving tab stop; the
  arrow keys and <kbd>Home</kbd> / <kbd>End</kbd> move between enabled items; <kbd>Enter</kbd> /
  <kbd>Space</kbd> click a bare item (one that is not a `<button>`, a link or a `<summary>`, which activate
  themselves). Headers get `role="presentation"`, dividers `role="separator"`.
- **`mode: 'navigation'`**: the disclosure navigation a navbar dropdown is: links keep their native role
  and stay Tab-reachable; the arrow keys are only a shortcut.
- **Authored item roles** (#483): an item whose control already carries `role="menuitemcheckbox"` or
  `role="menuitemradio"` keeps it, and its `aria-checked` with it, so a toggle command in a menu is
  announced as checked or not. Any other role is replaced by `menuitem`.
- A disabled item (`.disabled`, or `aria-disabled="true"`) stays in the menu with `aria-disabled`, and the
  arrow keys skip it.

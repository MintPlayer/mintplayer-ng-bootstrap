# `@mintplayer/ui-core/button-bar`

A toolbar drawn from data (#483): `bs-button-bar` (Angular), `BsButtonBar` (React, Vue), `mp-button-bar`
(Lit). Buttons that do not fit move into a "More" menu, least important first. In customize mode the user
adds commands from the developer's catalog, removes them, and moves buttons and groups, within a bar and
between connected bars. **The bar reports every change and applies none**: your app owns the groups.

```html
<bs-button-bar aria-label="Standard" [commands]="commands" [groups]="groups()" [(mode)]="mode"
  (buttonClick)="run($event.command.id)"
  (customizeChange)="groups.set(applyButtonBarChange(groups(), $event))">
  <i *bsButtonBarIconTemplate="let command" class="bi" [class]="'bi-' + command.icon"></i>
</bs-button-bar>
```

## Data

- **`commands`**: the catalog, every command a bar may show: `{ id, label, icon?, category?, pressed?, disabled? }`.
  - `label` is always the button's accessible name, also when only the icon shows.
  - `category` is its heading in the "Add command" picker.
  - Setting `pressed` (`true` or `false`) makes it a toggle (`aria-pressed`, and `menuitemcheckbox` in More).
    The app owns the state: flip it in your `buttonClick` handler.
  - A `disabled` command stays focusable, with `aria-disabled`, and reports no click.
- **`groups`**: `{ label, buttons: { command, priority? }[] }[]`. A button places a command; the same command
  may sit in several places. A lower `priority` stays visible longer; a button without one overflows
  first, from the end. A group keeps any other fields you give it.

Groups and buttons are matched by object identity, like Angular's `@for` track; give `trackBy` when they
are rebuilt from storage on every change.

## Inputs and outputs

| Input | Default | |
|---|---|---|
| `commands` | `[]` | The catalog. |
| `groups` | `[]` | The groups and their buttons. |
| `mode` | `'use'` | `use` or `customize`, two-way; "Done" sets it back to `use`. |
| `variant` | `'outline-secondary'` | The Bootstrap button variant of every button. |
| `display` | `'icon-text'` | `icon`, `text` or `icon-text`. |
| `orientation` | `'horizontal'` | `horizontal` or `vertical` (a side tray of the dock). |
| `wrap` | `false` | Take more lines instead of moving buttons into More. |
| `connect` | this bar | Bars with the same key exchange groups and buttons. |
| `trackBy` | identity | A key per group or button. |
| `messages` | English | Strings over `DEFAULT_BUTTON_BAR_MESSAGES`. |

| Output | Payload |
|---|---|
| `buttonClick` | `{ command, button, group }`: a press on an enabled command, in the bar or in More. |
| `customizeChange` | A `ButtonBarChange` (below). |

The icon is a slot (`iconTemplate`) given the command; without one, `icon` shows as text (a glyph).

## Customize mode

Each group gets a header (its name opens Rename, Move with the arrow keys, Move to…, Remove) and an "Add a
command" button that opens the picker: a filterable list of the catalog by category. Each button opens
Move to…, Move with the arrow keys and Remove. After the last group: "Add a group", "Reset" and "Done".
Removing a group that still has buttons asks first, inline.

Every change arrives as one `customizeChange`:

```ts
type ButtonBarChange =
  | { type: 'move'; kind: 'button'; item; from: { list: group, index }; to: { list: group, index } }
  | { type: 'move'; kind: 'group'; item; from: { list: groups, index }; to: { list: groups, index } }
  | { type: 'button-add'; command; to: { list: group, index } }
  | { type: 'button-remove'; item; from: { list: group, index } }
  | { type: 'group-add'; label; to: { list: groups, index } }
  | { type: 'group-rename'; item; label }
  | { type: 'group-remove'; item; from: { list: groups, index } }
  | { type: 'reset' };
```

`applyButtonBarChange(groups, change, create?)` applies one, immutably: untouched groups keep their
identity, and a change that does not concern `groups` returns `groups` itself. `create(label)` builds a new
group in your own shape (default `{ label, buttons: [] }`). `reset` is yours to handle: put your preset
back.

**Connected bars.** A move can leave one bar and join another, so give the change to every bar that shares
the `connect` key; each takes its own half:

```ts
customize(change: ButtonBarChange) {
  if (change.type === 'reset') return this.restorePresets();
  this.standard.set(applyButtonBarChange(this.standard(), change));
  this.review.set(applyButtonBarChange(this.review(), change));
}
```

"Move to…" lists the groups of the connected bars **that are in customize mode too**; give them one shared
`mode` (the demo's "Customize toolbars" button does).

## Keyboard

- The bar is one tab stop (`role="toolbar"`): <kbd>←</kbd> / <kbd>→</kbd> (<kbd>↑</kbd> / <kbd>↓</kbd> when
  vertical) between its buttons, <kbd>Home</kbd> / <kbd>End</kbd> to either end.
- <kbd>Enter</kbd> or <kbd>Space</kbd> on More opens it, and in a horizontal bar <kbd>↓</kbd> / <kbd>↑</kbd>
  too (on the first / last item); a toggle there keeps it open, <kbd>Escape</kbd> closes it and returns to
  More.
- Customize mode: <kbd>Enter</kbd> on a button or a group name opens its options; <kbd>Alt</kbd> + arrows
  move the focused button or group (the sortable keymap, see `@mintplayer/ui-core/sortable`); the picker's
  filter takes <kbd>↑</kbd> / <kbd>↓</kbd> and <kbd>Enter</kbd>.

## Server rendering

With no JavaScript the bar renders every button, wrapped onto as many lines as it needs and disabled:
without the core no button can do anything. Hydration measures it and moves what does not fit into More.

## In a dock toolbar

A dock toolbar gives its content the toolbar's real size, so a button bar in it moves what does not fit
into its own More menu. Pass the slot's `orientation` on, and a side tray gets a vertical bar.

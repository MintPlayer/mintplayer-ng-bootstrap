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

- **`commands`**: the catalog, every command a bar may show: `{ id, label, title?, icon?, category?, note?, pressed?, disabled? }`.
  - `label` is always the button's accessible name, also when only the icon shows.
  - `title` is its tooltip, in the bar and in More: a description, its shortcuts. Without one, an icon-only
    button shows its label.
  - `category` is its heading in the "Add command" picker.
  - `note` shows beside the label in that picker and is part of the option's name there: "Copy In Draw". The
    filter does not search it. It is your text, so build the commands again after each `customizeChange`, for
    every connected bar (the demo's "Bars in tabs" does).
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
| `wrap` | `false` | Take more lines instead of moving buttons into More (below). |
| `stack` | `false` | Wrap, with each group on a line of its own and a rule between them (below). |
| `connect` | this bar | Bars with the same key exchange groups and buttons. |
| `changed` | `true` | Do the groups differ from your preset? "Reset" asks first while they do. |
| `trackBy` | identity | A key per group or button. |
| `messages` | English | Strings over `DEFAULT_BUTTON_BAR_MESSAGES`. |

| Output | Payload |
|---|---|
| `buttonClick` | `{ command, button, group }`: a press on an enabled command, in the bar or in More. |
| `customizeChange` | A `ButtonBarChange` (below). |

The icon is a slot (`iconTemplate`) given the command; without one, `icon` shows as text (a glyph).

## Wrapping

With `wrap` the groups take as many lines as they need. A group wider than the bar wraps its own buttons too,
so a narrow tool window shows one large group as a grid; give the buttons icons of one size and they line up in
columns. The buttons stay joined, and only the outer corners of the whole block are round. Every line starts at
the bar's edge: a separator shows only between groups beside each other.

With `stack` each group gets a line of its own, also when two would fit beside each other, with a horizontal rule
between them. It wraps by itself, so `wrap` is not needed. The groups of a vertical bar are stacked already; there
`stack` does what `wrap` does.

A vertical bar wraps a group taller than itself into columns; when it holds several groups, give the box around it
a width, because only Chromium makes such a box as wide as all the columns. Customize mode always wraps; there a
vertical group stays one column.

## Sizes

Custom properties, set on the bar or on any element around it:

| Property | Default | |
|---|---|---|
| `--mp-button-bar-btn-padding-x` | Bootstrap's | The buttons' padding left and right. Bootstrap's `--bs-btn-padding-x` has no effect from the bar, because every `.btn` sets it itself. |
| `--mp-button-bar-btn-padding-y` | Bootstrap's | The same, top and bottom. |
| `--mp-button-bar-gap` | `0.25rem` | The space between groups. |
| `--mp-button-bar-separator-space` | `0.125rem` | Extra space on each side of a separator. |

Give them a length (`0px`, not `0`). More counts with the same padding. With `--mp-button-bar-btn-padding-x: 0.375rem`,
six 20px icons fit on a line of 202px.

## Customize mode

Each group gets a header (its name opens Rename, Move with the arrow keys, Move to…, Remove) and an "Add a
command" button that opens the picker: a filterable list of the catalog by category. Each button opens
Move to…, Move with the arrow keys and Remove. After the last group: "Add a group", "Reset" and "Done".
Removing a group that still has buttons asks first, inline. A dragged button shows itself under the pointer, a
dragged group its name.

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

**Reset** throws the user's changes away, so it asks first, in place ("Reset this toolbar?", with the focus
on Cancel). The bar does not know your preset: tell it whether there is anything to lose with `changed`, and
Reset does not ask when there is not. `applyButtonBarChange` keeps the identity of what it does not touch, so
comparing with the preset is enough:

```ts
readonly changed = computed(() => this.groups() !== PRESET);
```

In Vue keep the groups in a `shallowRef`: a deep `ref` hands out a proxy, which never equals the preset. When
your reset does more than the bar (a whole dock layout, say), change the question with
`messages.confirmReset`.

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
`mode` (the demo's "Customize toolbars" button does). It also lists a bar that is not displayed, such as one in
a background tab of the dock; focus then stays in the bar the button left. The keys skip such a bar.

## Keyboard

- The bar is one tab stop (`role="toolbar"`): <kbd>←</kbd> / <kbd>→</kbd> (<kbd>↑</kbd> / <kbd>↓</kbd> when
  vertical) between its buttons, <kbd>Home</kbd> / <kbd>End</kbd> to either end.
- <kbd>Enter</kbd> or <kbd>Space</kbd> on More opens it, and in a horizontal bar <kbd>↓</kbd> / <kbd>↑</kbd>
  too (on the first / last item); a toggle there keeps it open, <kbd>Escape</kbd> closes it and returns to
  More.
- Customize mode: <kbd>Enter</kbd> on a button or a group name opens its options; <kbd>Alt</kbd> + arrows
  move the focused button or group (the sortable keymap, see `@mintplayer/ui-core/sortable`); the picker's
  filter takes <kbd>↑</kbd> / <kbd>↓</kbd> and <kbd>Enter</kbd>.
- Customize mode: <kbd>Delete</kbd> or <kbd>Backspace</kbd> removes the focused button, and the focus goes to the
  next one. On a group's name it removes the group, and asks first when it still has buttons.
- Customize mode: these keys show beside the bar while keyboard focus is on a button or a group
  (`messages.instructions`); <kbd>Escape</kbd> hides them until focus comes back. If you replaced that text, add
  Delete to it.

## Server rendering

Until the page is live the bar renders every button disabled (without the core no button can do anything), on
one row cut off at the bar's edge. That is the height it keeps, so nothing below it moves when hydration
measures it and puts what does not fit into More. With no JavaScript at all the cut-off buttons stay out of
sight; a bar with `wrap` shows them all, on as many lines as it needs.

## In a dock toolbar

A dock toolbar gives its content the toolbar's real size, so a button bar in it moves what does not fit
into its own More menu. Pass the slot's `orientation` on, and a side tray gets a vertical bar.

With connected bars in the tabs of one dock, hold a dragged button over a tab for half a second: that pane comes
forward, and the button can be dropped in its bar.

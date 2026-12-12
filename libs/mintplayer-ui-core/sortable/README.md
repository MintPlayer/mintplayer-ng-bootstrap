# `@mintplayer/ui-core/sortable`

Lists the user reorders (#483). An item moves by dragging it (a mouse after 4px, a finger after a 600 ms
hold), by <kbd>Alt</kbd> + arrow keys, or by picking it up with <kbd>Space</kbd> on its handle. Lists with
the same `connect` key exchange items. **The list reports each move; your data stays yours**: nothing moves
in the DOM until you apply the move and render again.

Two ways in, in every front:

| | Angular | React | Vue | Lit |
|---|---|---|---|---|
| A list of items | `bs-sortable-list` | `BsSortableList` | `BsSortableList` | `mp-sortable-list` |
| Your own markup | `[bsSortable]`, `[bsSortableItem]`, `bsSortableHandle` | `useBsSortable`, `useBsSortableItem`, `useBsSortableHandle` | `v-bs-sortable`, `v-bs-sortable-item`, `v-bs-sortable-handle` | `bsSortable()`, … |

## A list

```html
<bs-sortable-list aria-label="Fruit" [items]="fruits()" (move)="fruits.set(applySortableMove(fruits(), $event))">
  <span *bsSortableListItemTemplate="let fruit">{{ fruit }}</span>
</bs-sortable-list>
```

Items are matched by object identity, like Angular's `@for` track; give `trackBy` when they are rebuilt
(a fresh array of fresh objects on every fetch).

## Your own markup

The container takes the list, each item element the object it stands for, and an optional handle (a named
`<button>`) gives the keyboard a pick-up key:

```html
<div [bsSortable]="lanes()" orientation="horizontal" aria-label="Lanes" (move)="moveLane($event)">
  @for (lane of lanes(); track lane.name) {
    <section [bsSortableItem]="lane">
      <button type="button" bsSortableHandle [attr.aria-label]="'Move lane ' + lane.name">⠿</button>
      …
    </section>
  }
</div>
```

**In Vue and Lit `move` is a DOM event that bubbles.** With a list inside a list, listen with
`@move.self` (Vue) or check `event.target` (Lit), or the outer list also hears the inner list's moves.

## Inputs

| Input | Default | |
|---|---|---|
| `items` | `[]` | The list component's items, rendered through its `itemTemplate` slot. |
| `trackBy` | identity | A key per item. |
| `list` | `items` | The array (or any value) named in every move. On the directive it is the directive's own value. |
| `connect` | none | Lists with the same key exchange items. |
| `orientation` | `'vertical'` | `vertical`, `horizontal` or `wrap`: the arrow keys and the drop line follow it. |
| `disabled` | `false` | No dragging and no keyboard moves. |
| `itemLabel` | the item's text | The item's name in announcements. |
| `canDrop` | any | `(item, from, to) => boolean`: may the item go there? Asked of the list it would land in, while hovering. |
| `confirmDrop` | yes | `(move) => boolean \| Promise<boolean>`: asked once, at the drop; `false` puts the item back. |
| `messages` | English | Strings over `DEFAULT_SORTABLE_MESSAGES`: the instructions, the handle name, every announcement. |

## The move

```ts
interface SortableMove<T, L> {
  item: T;
  from: { list: L; index: number };
  to: { list: L; index: number };   // the index once the item has left its old place
}
```

**Only the list the item lands in reports the move**, so a move between two connected lists is reported
once. Give the same handler to both, and let each list take its own half: `applySortableMove(list, move)`
removes the item from `list` if it left it, inserts it if it joined it, and returns `list` itself when the
move does not concern it. Lists are matched by identity, so pass the array the list was given; the Vue front's
`applySortableMove` also matches the proxy an ordinary `ref` hands out with the array behind it.

```ts
moveTask(move: SortableMove) {
  this.todo.set(applySortableMove(this.todo(), move));
  this.done.set(applySortableMove(this.done(), move));
}
```

## Keyboard

- <kbd>Alt</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> (<kbd>←</kbd> / <kbd>→</kbd> in a row) moves the focused item
  one place; <kbd>Alt</kbd> + <kbd>Home</kbd> / <kbd>End</kbd> to either end; <kbd>Alt</kbd> +
  <kbd>Page Up</kbd> / <kbd>Page Down</kbd> into the previous or next connected list. The keys skip a list
  that is disabled or not displayed (in a background tab, say): the item and its focus would vanish there.
- The list keeps its chords also when the item cannot move (it is at the end, or its last move still waits
  for `confirmDrop`), and announces where the item is. <kbd>Alt</kbd> + <kbd>←</kbd> is the browser's Back,
  so one press too many would otherwise leave the page. A disabled list, and an arrow that is not on the
  list's axis, leave the key to the browser.
- <kbd>Space</kbd> on a handle picks the item up: the arrows show where it would land, <kbd>Enter</kbd> or
  <kbd>Space</kbd> drops it, <kbd>Escape</kbd> puts it back.
- Every handle is described by the list's instructions (`aria-describedby`), and every move is announced.
- **The instructions show below the list while keyboard focus is inside it**: the same text, for someone who
  sees the screen but does not use a mouse. A mouse or touch user never sees them. <kbd>Escape</kbd> hides
  them until focus comes back, so inside a dialog the first <kbd>Escape</kbd> closes the hint and the next
  one the dialog. Change the text with `messages.instructions`; an empty string shows nothing.

## Under the pointer

A dragged item shows its name in a box of its own size. `SortableList`, the engine behind the fronts, takes
`ghost: (element) => Node | null` to show a node of yours instead; the button bar passes a copy of the button. The
engine does not copy your items itself, because a copied form field, video or custom element would start a second
life.

**An element that wants to know when a drag rests on it** carries the attribute `data-mp-drag-hold`. After half a
second it gets one bubbling `mp-drag-hold` event, and the next one only after the drag has left it. It gets no
pointer events of its own during the drag. The dock's tabs use this to bring their pane forward. The names are in
`@mintplayer/ui-core/drag`: `DRAG_HOLD_ATTR`, `DRAG_HOLD_EVENT` and `DRAG_HOLD_MS`.

## Caveats

- The <kbd>Alt</kbd> chords are untested on a real screen reader in browse mode; pick-up mode is the path
  that does not depend on them.
- Touch was tested in emulation only (a 600 ms hold, then a drag; a quick swipe scrolls).

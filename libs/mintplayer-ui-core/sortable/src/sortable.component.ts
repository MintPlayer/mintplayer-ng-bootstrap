import type { ComponentGroup } from '@mintplayer/ui-core/component';

const common = {
  connect: { default: 'null', kind: 'string', doc: 'Lists with the same key exchange items.' },
  orientation: { default: "'vertical'", kind: 'string', doc: "`vertical`, `horizontal` or `wrap`: the arrow keys and the drop line follow it." },
  disabled: { default: 'false', doc: 'No dragging and no keyboard moves.' },
  messages: { default: 'null', kind: false, doc: 'Strings over the English defaults (`DEFAULT_SORTABLE_MESSAGES`): the instructions, the handle name, every announcement.' },
  itemLabel: { default: 'null', kind: false, doc: "The item's name for announcements; default its text." },
  canDrop: { default: 'null', kind: false, doc: '`(item, from, to) => boolean`: may the item go there? Asked of the list it would land in.' },
  confirmDrop: { default: 'null', kind: false, doc: '`(move) => boolean | Promise<boolean>`: asked once at the drop; `false` puts the item back.' },
} as const;

const move = {
  move: {
    type: 'SortableMove',
    doc: 'An item moved into this list: `{ item, from: { list, index }, to: { list, index } }`, `to.index` after it left its old place. Apply it; nothing moved yet.',
  },
} as const;

/**
 * The sortable group's manifest (#483): `bs-sortable-list` (Angular), `BsSortableList` (React, Vue),
 * `mp-sortable-list` (Lit), and the `[bsSortable]`, `[bsSortableItem]` and `[bsSortableHandle]`
 * directives (`useBsSortable`, `v-bs-sortable`, Lit `bsSortable`, …).
 */
export default {
  group: 'sortable',
  style: { scope: 'sortable' },
  components: {
    'sortable-list': {
      core: 'sortableListCore',
      doc: [
        'A list the user reorders by dragging an item (a mouse after 4px, a finger after a 600 ms hold), by Alt+Arrow keys,',
        'or by picking it up with Space on its handle. Connected lists (`connect`) exchange items. It reports each move',
        'and the consumer applies it.',
      ].join('\n'),
      inputs: {
        type: 'SortableListInputs',
        fields: {
          items: { default: '[]', kind: false, doc: 'The items, rendered through the `itemTemplate` slot.' },
          trackBy: { default: 'null', kind: false, doc: "A key per item, like Angular's `@for` track; default object identity." },
          list: { default: 'null', kind: false, doc: 'The list named in every move; default `items`.' },
          ...common,
        },
      },
      outputs: move,
    },
  },
  directives: {
    sortable: {
      core: 'sortableCore',
      doc: [
        "Makes the element's `[bsSortableItem]` children (or any element marked `data-sortable-item`) sortable. In Vue and",
        'Lit `move` is a DOM event that bubbles: in nested lists, listen with `@move.self` (Vue) or check the target.',
      ].join('\n'),
      inputs: {
        type: 'SortableInputs',
        fields: {
          list: { default: 'null', kind: false, alias: 'bsSortable', doc: 'The list named in every move; when it is the array of items, items need no `sortable-item`.' },
          ...common,
        },
      },
      outputs: move,
    },
    'sortable-item': {
      core: 'sortableItemCore',
      doc: 'An item of the enclosing `sortable` list, standing for `item`.',
      inputs: {
        type: 'SortableItemInputs',
        fields: {
          item: { default: 'null', kind: false, alias: 'bsSortableItem', doc: "The consumer's object this element stands for." },
        },
      },
    },
    'sortable-handle': {
      core: 'sortableHandleCore',
      doc: "A handle inside an item: put it on a named `<button>`. Space picks the item up; it is described by the list's keyboard instructions.",
    },
  },
} satisfies ComponentGroup;

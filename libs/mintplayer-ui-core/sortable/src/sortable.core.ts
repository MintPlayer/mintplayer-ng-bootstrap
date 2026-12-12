import { defineCore, type CoreBag } from '@mintplayer/ui-core/component';
import { hydratedAttr } from '@mintplayer/ui-core/store';
import {
  attachSortableHint,
  clearSortableItem,
  defaultItemLabel,
  setSortableItem,
  SORTABLE_HELP_CLASS,
  SORTABLE_LIST_ATTR,
  DEFAULT_SORTABLE_MESSAGES,
  sortableHelpId,
  sortableHelpNode,
  sortableItemOf,
  sortableKeys,
  SortableList,
  sortableListAround,
  sortableListOf,
  sortableMessages,
  type SortableMessages,
  type SortableMove,
  type SortableOrientation,
  type SortablePosition,
} from './engine';

/**
 * The sortable group (#483 D2, D4, Q1): one engine (`SortableList`) under three ways in.
 *
 * - `sortable-list`: a component that renders `items` through the `itemTemplate` slot, with a handle per item.
 * - The `sortable` directive on the consumer's own container, `sortable-item` on each item (needed only
 *   when the container's `list` is not the array of items) and `sortable-handle` on a button inside an
 *   item, which gets the keyboard instructions.
 * - The button bar's customize mode, which drives the engine itself.
 *
 * A move is reported by the list the item lands in, never applied: the consumer updates its arrays
 * and re-renders. No-JS: Tier 2. The server renders a plain list; handles and instructions come with
 * hydration.
 */

/** Common to the directive and the component. */
export interface SortableCommonInputs<T = unknown, L = unknown> {
  /** Lists with the same key exchange items (#483: not `group`, which the button bar uses). */
  connect: string | null;
  orientation: SortableOrientation;
  disabled: boolean;
  /** Strings, over the English defaults. */
  messages: Partial<SortableMessages> | null;
  /** The item's name for announcements and the handle; default its text (or `label` / `name`). */
  itemLabel: ((item: T) => string) | null;
  /** May `item` go there? Asked while hovering and for each keyboard step, of the list it would land in. */
  canDrop: ((item: unknown, from: SortablePosition, to: SortablePosition<L>) => boolean) | null;
  /** Asked once at the drop; `false`, or a promise of it, puts the item back (Q4). */
  confirmDrop: ((move: SortableMove) => boolean | Promise<boolean>) | null;
}

export interface SortableEvents {
  move: SortableMove;
}

/* ----- the directives ----- */

export interface SortableInputs<T = unknown, L = unknown> extends SortableCommonInputs<T, L> {
  /** The list as the consumer knows it, named in every move; when it is the array of items, items need no `sortable-item`. */
  list: L | null;
}

const lists = new WeakMap<HTMLElement, SortableList>();

const commonOptions = (read: () => SortableCommonInputs) => ({
  connect: () => read().connect,
  orientation: () => read().orientation,
  disabled: () => read().disabled,
  messages: () => read().messages,
  itemLabel: (item: unknown) => read().itemLabel?.(item) ?? null,
  canDrop: (item: unknown, from: SortablePosition, to: SortablePosition) => read().canDrop?.(item, from, to) ?? true,
  confirmDrop: (move: SortableMove) => read().confirmDrop?.(move) ?? true,
});

export const sortableCore = defineCore<SortableInputs, Record<never, never>, CoreBag, SortableEvents>({
  view: ({ inputs, hydrated }) => ({
    [SORTABLE_LIST_ATTR]: true,
    'data-orientation': inputs.orientation,
    role: 'list',
    'aria-disabled': inputs.disabled ? 'true' : null,
    ...hydratedAttr(hydrated),
  }),
  attach: (api) => {
    const list = new SortableList(api.host, {
      ...commonOptions(api.inputs),
      list: () => api.inputs().list,
      item: (element, index) => {
        const declared = sortableItemOf(element);
        if (declared) return declared.item;
        const value = api.inputs().list;
        return Array.isArray(value) ? value[index] : undefined;
      },
      move: (move) => api.emit('move', move),
    });
    lists.set(api.host, list);
    const detachHint = attachSortableHint(api.host, {
      node: () => (api.inputs().disabled ? null : sortableHelpNode(api.host.ownerDocument, sortableMessages(api.inputs().messages).instructions)),
      applies: (target) => sortableListAround(target) === list,
    });
    return () => {
      detachHint();
      list.destroy();
      lists.delete(api.host);
    };
  },
  inputsChanged: (api) => lists.get(api.host)?.refresh(),
});

export interface SortableItemInputs<T = unknown> {
  /** The consumer's object this element stands for. */
  item: T | null;
}

export const sortableItemCore = defineCore<SortableItemInputs, Record<never, never>, CoreBag>({
  view: () => ({ 'data-sortable-item': true, role: 'listitem' }),
  attach: (api) => {
    setSortableItem(api.host, () => api.inputs().item);
    return () => clearSortableItem(api.host);
  },
});

interface SortableHandleState {
  help: string | null;
}

/**
 * A handle the consumer renders (put it on a `<button>` and name it): Space on it picks the item up,
 * and it is described by the keyboard instructions in its list's language.
 */
export const sortableHandleCore = defineCore<Record<never, never>, SortableHandleState, CoreBag>({
  state: () => ({ help: null }),
  view: ({ state, hydrated }) => ({ 'data-sortable-handle': true, 'aria-describedby': hydrated ? state.help : null }),
  attach: (api) => {
    const win = api.host.ownerDocument.defaultView;
    // The list attaches in the same pass, in an order no front promises: read it on the next frame.
    const resolve = () => {
      const container = api.host.closest(`[${SORTABLE_LIST_ATTR}]`);
      const list = container ? sortableListOf(container) : null;
      api.setState({ help: sortableHelpId(api.host.ownerDocument, (list?.messages ?? DEFAULT_SORTABLE_MESSAGES).instructions) });
    };
    const frame = win?.requestAnimationFrame ? win.requestAnimationFrame(resolve) : (resolve(), undefined);
    return () => {
      if (frame !== undefined) win?.cancelAnimationFrame(frame);
    };
  },
});

/* ----- the component ----- */

export interface SortableListInputs<T = unknown, L = unknown> extends SortableCommonInputs<T, L> {
  items: readonly T[];
  /** A key per item, like Angular's `@for` track; default the item itself (object identity). */
  trackBy: ((item: T, index: number) => unknown) | null;
  /** The list named in every move; default `items`. */
  list: L | null;
}

export interface SortableListRow {
  readonly key: string;
  readonly item: unknown;
  readonly index: number;
  readonly label: string;
  readonly root: CoreBag;
  /** The handle, once hydrated (Tier 2: no control before it can work). */
  readonly handle: CoreBag | null;
}

export interface SortableListView {
  readonly root: CoreBag;
  readonly list: CoreBag;
  readonly rows: readonly SortableListRow[];
  /** The instructions node, once hydrated. */
  readonly help: CoreBag | null;
  readonly helpText: string;
}

const listOf = (api: { host: HTMLElement }) => api.host.querySelector<HTMLElement>(`:scope > [${SORTABLE_LIST_ATTR}]`);

export const sortableListCore = defineCore<SortableListInputs, Record<never, never>, { view: SortableListView }, SortableEvents>({
  view: ({ inputs, hydrated, id }) => {
    const messages = sortableMessages(inputs.messages);
    const keys = sortableKeys(inputs.items, inputs.trackBy);
    const helpId = `${id}-help`;
    const live = hydrated && !inputs.disabled;
    return {
      view: {
        root: { class: 'sortable-list', ...hydratedAttr(hydrated) },
        list: {
          class: 'sortable-list-items',
          [SORTABLE_LIST_ATTR]: true,
          'data-orientation': inputs.orientation,
          role: 'list',
          'aria-disabled': inputs.disabled ? 'true' : null,
        },
        rows: inputs.items.map((item, index) => {
          const label = inputs.itemLabel?.(item) ?? defaultItemLabel(item);
          return {
            key: keys[index],
            item,
            index,
            label,
            root: { class: 'sortable-list-item', 'data-sortable-item': true },
            handle: live
              ? { type: 'button', class: 'sortable-handle', 'data-sortable-handle': true, 'aria-label': messages.handle(label), 'aria-describedby': helpId }
              : null,
          };
        }),
        help: live ? { id: helpId, class: SORTABLE_HELP_CLASS, popover: 'manual' } : null,
        helpText: messages.instructions,
      },
    };
  },
  attach: (api) => {
    const container = listOf(api);
    if (!container) return undefined;
    const list = new SortableList<unknown, unknown>(container, {
      ...commonOptions(api.inputs),
      itemLabel: (item) => api.inputs().itemLabel?.(item) ?? defaultItemLabel(item),
      list: () => api.inputs().list ?? api.inputs().items,
      item: (_element, index) => api.inputs().items[index],
      move: (move) => api.emit('move', move),
    });
    lists.set(api.host, list);
    const detachHint = attachSortableHint(api.host, {
      node: () => api.host.querySelector<HTMLElement>(`:scope > .${SORTABLE_HELP_CLASS}`),
      applies: (target) => sortableListAround(target) === (list as SortableList),
    });
    return () => {
      detachHint();
      list.destroy();
      lists.delete(api.host);
    };
  },
  inputsChanged: (api) => lists.get(api.host)?.refresh(),
});

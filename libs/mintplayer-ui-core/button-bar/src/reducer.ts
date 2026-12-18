import type { ButtonBarButton, ButtonBarChange, ButtonBarGroup, ButtonBarList } from './types';

const insert = <T>(items: readonly T[], index: number, item: T): T[] => {
  const at = Math.max(0, Math.min(items.length, index));
  return [...items.slice(0, at), item, ...items.slice(at)];
};

/** `items` without the entry at `index`, when that entry is `item` (else unchanged: a stale change). */
const without = <T>(items: readonly T[], index: number, item: T): readonly T[] =>
  items[index] === item ? items.filter((_, i) => i !== index) : items;

/**
 * Applies one change to a bar's groups (#483 Q12) and returns the new groups; the input is not
 * touched. A changed group is a new object (its buttons changed), every other group keeps its
 * identity, and groups this change does not touch come back as the same array. A move between two
 * bars names both bars' groups: apply it to each, and each takes its half.
 *
 * A flyout whose buttons changed is a new object too, with the command of its first one. An empty flyout
 * stays, like an empty group, until the user takes it away.
 *
 * `reset` returns the groups unchanged: the bar does not know your preset. Handle it yourself.
 * `create` builds the group `group-add` asks for, when your groups carry more than a label (an id).
 */
export function applyButtonBarChange<G extends ButtonBarGroup = ButtonBarGroup>(
  groups: readonly G[],
  change: ButtonBarChange,
  create: (label: string) => G = (label) => ({ label, buttons: [] }) as ButtonBarGroup as G,
): readonly G[] {
  const map = <T>(items: readonly T[], each: (item: T) => T): readonly T[] => {
    const next = items.map(each);
    return next.some((item, i) => item !== items[i]) ? next : items;
  };
  /** `edit` gets every list: each group, and then the flyouts in it, as they were. */
  const mapButtons = (edit: (list: ButtonBarList, buttons: readonly ButtonBarButton[]) => readonly ButtonBarButton[]): readonly G[] =>
    map(groups, (group) => {
      const buttons = map(edit(group, group.buttons), (button) => {
        if (!button.flyout) return button;
        const flyout = edit(button, button.flyout);
        return flyout === button.flyout ? button : { ...button, command: flyout[0]?.command ?? button.command, flyout };
      });
      return buttons === group.buttons ? group : { ...group, buttons };
    });
  /** `item`, at `index`, replaced by others. */
  const replace = (items: readonly ButtonBarButton[], index: number, item: ButtonBarButton, by: readonly ButtonBarButton[]): readonly ButtonBarButton[] =>
    items[index] === item ? [...items.slice(0, index), ...by, ...items.slice(index + 1)] : items;
  switch (change.type) {
    case 'move':
      if (change.kind === 'group') {
        const item = change.item as G;
        const removed = change.from.list === groups ? without(groups, change.from.index, item) : groups;
        if (change.to.list !== groups) return removed;
        return insert(removed, change.to.index, item);
      }
      return mapButtons((list, buttons) => {
        const removed = list === change.from.list ? without(buttons, change.from.index, change.item) : buttons;
        return list === change.to.list ? insert(removed, change.to.index, change.item) : removed;
      });
    case 'button-add':
      return mapButtons((list, buttons) => (list === change.to.list ? insert(buttons, change.to.index, { command: change.command }) : buttons));
    case 'button-remove':
      return mapButtons((list, buttons) => (list === change.from.list ? without(buttons, change.from.index, change.item) : buttons));
    case 'flyout-add': {
      const { item, from } = change;
      const flyout: ButtonBarButton = { command: item.command, priority: item.priority ?? null, flyout: [item] };
      return mapButtons((list, buttons) => (list === from.list && !item.flyout ? replace(buttons, from.index, item, [flyout]) : buttons));
    }
    case 'flyout-remove': {
      const { item, from } = change;
      return mapButtons((list, buttons) => (list === from.list && item.flyout ? replace(buttons, from.index, item, item.flyout) : buttons));
    }
    case 'group-add':
      return change.to.list === groups ? insert(groups, change.to.index, create(change.label)) : groups;
    case 'group-rename':
      return groups.some((group) => group === change.item)
        ? groups.map((group) => (group === change.item ? { ...group, label: change.label } : group))
        : groups;
    case 'group-remove':
      return change.from.list === groups ? without(groups, change.from.index, change.item as G) : groups;
    case 'reset':
      return groups;
  }
}

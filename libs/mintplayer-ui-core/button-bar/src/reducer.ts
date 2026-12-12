import type { ButtonBarButton, ButtonBarChange, ButtonBarGroup } from './types';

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
 * `reset` returns the groups unchanged: the bar does not know your preset. Handle it yourself.
 * `create` builds the group `group-add` asks for, when your groups carry more than a label (an id).
 */
export function applyButtonBarChange<G extends ButtonBarGroup = ButtonBarGroup>(
  groups: readonly G[],
  change: ButtonBarChange,
  create: (label: string) => G = (label) => ({ label, buttons: [] }) as ButtonBarGroup as G,
): readonly G[] {
  const mapButtons = (edit: (group: G) => readonly ButtonBarButton[]): readonly G[] => {
    let changed = false;
    const next = groups.map((group) => {
      const buttons = edit(group);
      if (buttons === group.buttons) return group;
      changed = true;
      return { ...group, buttons };
    });
    return changed ? next : groups;
  };
  switch (change.type) {
    case 'move':
      if (change.kind === 'group') {
        const item = change.item as G;
        const removed = change.from.list === groups ? without(groups, change.from.index, item) : groups;
        if (change.to.list !== groups) return removed;
        return insert(removed, change.to.index, item);
      }
      return mapButtons((group) => {
        const removed = group === change.from.list ? without(group.buttons, change.from.index, change.item) : group.buttons;
        return group === change.to.list ? insert(removed, change.to.index, change.item) : removed;
      });
    case 'button-add':
      return mapButtons((group) => (group === change.to.list ? insert(group.buttons, change.to.index, { command: change.command }) : group.buttons));
    case 'button-remove':
      return mapButtons((group) => (group === change.from.list ? without(group.buttons, change.from.index, change.item) : group.buttons));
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

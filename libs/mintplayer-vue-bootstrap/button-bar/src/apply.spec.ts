import { describe, expect, it } from 'vitest';
import { ref, toRaw } from 'vue';
import { applyButtonBarChange, type ButtonBarGroup } from './index';

/** As in `sortable`: the bar reports the raw groups, an app's plain `ref` holds proxies of them (#484). */
describe('applyButtonBarChange with a plain ref', () => {
  const start = () => ref<readonly ButtonBarGroup[]>([{ label: 'File', buttons: [{ command: 'new' }, { command: 'open' }] }, { label: 'Edit', buttons: [] }]);
  const shape = (groups: readonly ButtonBarGroup[]) => groups.map((group) => `${group.label}: ${group.buttons.map((button) => button.command).join(' ')}`);

  it('applies every kind of change the bar reports', () => {
    const groups = start();
    const raw = () => toRaw(groups.value);
    groups.value = applyButtonBarChange(groups.value, { type: 'move', kind: 'button', item: raw()[0].buttons[0], from: { list: raw()[0], index: 0 }, to: { list: raw()[1], index: 0 } });
    expect(shape(groups.value)).toEqual(['File: open', 'Edit: new']);
    groups.value = applyButtonBarChange(groups.value, { type: 'group-rename', item: raw()[1], label: 'Mine' });
    expect(shape(groups.value)).toEqual(['File: open', 'Mine: new']);
    groups.value = applyButtonBarChange(groups.value, { type: 'move', kind: 'group', item: raw()[1], from: { list: raw(), index: 1 }, to: { list: raw(), index: 0 } });
    expect(shape(groups.value)).toEqual(['Mine: new', 'File: open']);
    groups.value = applyButtonBarChange(groups.value, { type: 'group-add', label: 'New', to: { list: raw(), index: 2 } });
    groups.value = applyButtonBarChange(groups.value, { type: 'button-remove', item: raw()[1].buttons[0], from: { list: raw()[1], index: 0 } });
    expect(shape(groups.value)).toEqual(['Mine: new', 'File: ', 'New: ']);
  });

  it('returns the groups themselves for a change that does not concern them', () => {
    const groups = start();
    expect(applyButtonBarChange(groups.value, { type: 'group-add', label: 'x', to: { list: [], index: 0 } })).toBe(groups.value);
  });
});

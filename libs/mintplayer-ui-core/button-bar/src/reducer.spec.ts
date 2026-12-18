import { describe, expect, it } from 'vitest';
import { applyButtonBarChange } from './reducer';
import type { ButtonBarGroup } from './types';

const bold = { command: 'bold' };
const italic = { command: 'italic' };
const save = { command: 'save' };
const make = (): ButtonBarGroup[] => [
  { label: 'Format', buttons: [bold, italic] },
  { label: 'File', buttons: [save] },
];

/** #483 Q12. */
describe('applyButtonBarChange', () => {
  it('moves a button inside its group, to the final index', () => {
    const groups = make();
    const next = applyButtonBarChange(groups, { type: 'move', kind: 'button', item: bold, from: { list: groups[0], index: 0 }, to: { list: groups[0], index: 1 } });
    expect(next[0].buttons).toEqual([italic, bold]);
    expect(next[1]).toBe(groups[1]);
    expect(groups[0].buttons).toEqual([bold, italic]);
  });

  it('moves a button to another group', () => {
    const groups = make();
    const next = applyButtonBarChange(groups, { type: 'move', kind: 'button', item: italic, from: { list: groups[0], index: 1 }, to: { list: groups[1], index: 0 } });
    expect(next.map((g) => g.buttons)).toEqual([[bold], [italic, save]]);
  });

  it('takes its half of a move between two bars, and leaves an untouched bar as it was', () => {
    const left = make();
    const right: ButtonBarGroup[] = [{ label: 'View', buttons: [] }];
    const change = { type: 'move', kind: 'button', item: save, from: { list: left[1], index: 0 }, to: { list: right[0], index: 0 } } as const;
    expect(applyButtonBarChange(left, change)[1].buttons).toEqual([]);
    expect(applyButtonBarChange(right, change)[0].buttons).toEqual([save]);
    const other: ButtonBarGroup[] = [{ label: 'Other', buttons: [] }];
    expect(applyButtonBarChange(other, change)).toBe(other);
  });

  it('moves a group, within a bar and between bars', () => {
    const groups = make();
    expect(applyButtonBarChange(groups, { type: 'move', kind: 'group', item: groups[0], from: { list: groups, index: 0 }, to: { list: groups, index: 1 } })).toEqual([groups[1], groups[0]]);
    const target: ButtonBarGroup[] = [];
    const change = { type: 'move', kind: 'group', item: groups[1], from: { list: groups, index: 1 }, to: { list: target, index: 0 } } as const;
    expect(applyButtonBarChange(groups, change)).toEqual([groups[0]]);
    expect(applyButtonBarChange(target, change)).toEqual([groups[1]]);
  });

  it('adds a placement of a command, a second time too', () => {
    const groups = make();
    const next = applyButtonBarChange(groups, { type: 'button-add', command: 'bold', to: { list: groups[1], index: 1 } });
    expect(next[1].buttons).toEqual([save, { command: 'bold' }]);
  });

  it('removes a placement by position, and ignores a stale one', () => {
    const groups = make();
    expect(applyButtonBarChange(groups, { type: 'button-remove', item: italic, from: { list: groups[0], index: 1 } })[0].buttons).toEqual([bold]);
    expect(applyButtonBarChange(groups, { type: 'button-remove', item: italic, from: { list: groups[0], index: 0 } })).toBe(groups);
  });

  it('adds, renames and removes groups, keeping the consumer’s own fields', () => {
    interface Mine extends ButtonBarGroup {
      id: string;
    }
    const groups: Mine[] = [{ id: 'g1', label: 'A', buttons: [] }];
    const added = applyButtonBarChange(groups, { type: 'group-add', label: 'B', to: { list: groups, index: 1 } }, (label) => ({ id: 'g2', label, buttons: [] }));
    expect(added.map((g) => [g.id, g.label])).toEqual([['g1', 'A'], ['g2', 'B']]);
    const renamed = applyButtonBarChange(added, { type: 'group-rename', item: added[0], label: 'Z' });
    expect(renamed[0]).toEqual({ id: 'g1', label: 'Z', buttons: [] });
    expect(applyButtonBarChange(renamed, { type: 'group-remove', item: renamed[1], from: { list: renamed, index: 1 } }).map((g) => g.id)).toEqual(['g1']);
  });

  /** The flyouts: a placement that holds placements. */
  describe('with a flyout', () => {
    const make = (): ButtonBarGroup[] => [
      { label: 'Format', buttons: [{ command: 'bold', flyout: [bold, italic] }, save] },
      { label: 'File', buttons: [] },
    ];

    it('moves a button in, out, and along inside it; its command stays the first one’s', () => {
      const groups = make();
      const [flyout] = groups[0].buttons;
      const into = applyButtonBarChange(groups, { type: 'move', kind: 'button', item: save, from: { list: groups[0], index: 1 }, to: { list: flyout, index: 0 } });
      expect(into[0].buttons).toEqual([{ command: 'save', flyout: [save, bold, italic] }]);
      const out = applyButtonBarChange(groups, { type: 'move', kind: 'button', item: bold, from: { list: flyout, index: 0 }, to: { list: groups[1], index: 0 } });
      expect(out.map((g) => g.buttons)).toEqual([[{ command: 'italic', flyout: [italic] }, save], [bold]]);
      const along = applyButtonBarChange(groups, { type: 'move', kind: 'button', item: bold, from: { list: flyout, index: 0 }, to: { list: flyout, index: 1 } });
      expect(along[0].buttons[0]).toEqual({ command: 'italic', flyout: [italic, bold] });
      expect(along[1]).toBe(groups[1]);
      expect(groups).toEqual(make());
    });

    it('moves the flyout itself as one button', () => {
      const groups = make();
      const [flyout] = groups[0].buttons;
      const next = applyButtonBarChange(groups, { type: 'move', kind: 'button', item: flyout, from: { list: groups[0], index: 0 }, to: { list: groups[1], index: 0 } });
      expect(next[0].buttons).toEqual([save]);
      expect(next[1].buttons[0]).toBe(flyout);
    });

    it('adds to it and removes from it, and keeps it once empty', () => {
      const groups = make();
      const [flyout] = groups[0].buttons;
      const added = applyButtonBarChange(groups, { type: 'button-add', command: 'save', to: { list: flyout, index: 2 } });
      expect(added[0].buttons[0].flyout).toEqual([bold, italic, { command: 'save' }]);
      let next: readonly ButtonBarGroup[] = groups;
      for (const item of [bold, italic]) next = applyButtonBarChange(next, { type: 'button-remove', item, from: { list: next[0].buttons[0], index: 0 } });
      expect(next[0].buttons[0]).toEqual({ command: 'italic', flyout: [] });
    });

    it('makes a flyout of a button, and takes one apart', () => {
      const groups: ButtonBarGroup[] = [{ label: 'File', buttons: [bold, { ...save, priority: 1 }] }];
      const item = groups[0].buttons[1];
      const made = applyButtonBarChange(groups, { type: 'flyout-add', item, from: { list: groups[0], index: 1 } });
      expect(made[0].buttons).toEqual([bold, { command: 'save', priority: 1, flyout: [item] }]);
      const apart = applyButtonBarChange(made, { type: 'flyout-remove', item: made[0].buttons[1], from: { list: made[0], index: 1 } });
      expect(apart).toEqual(groups);
      // A stale position, and a flyout of a flyout, change nothing.
      expect(applyButtonBarChange(groups, { type: 'flyout-add', item, from: { list: groups[0], index: 0 } })).toBe(groups);
      expect(applyButtonBarChange(made, { type: 'flyout-add', item: made[0].buttons[1], from: { list: made[0], index: 1 } })).toBe(made);
    });
  });

  it('leaves reset to the consumer', () => {
    const groups = make();
    expect(applyButtonBarChange(groups, { type: 'reset' })).toBe(groups);
  });
});

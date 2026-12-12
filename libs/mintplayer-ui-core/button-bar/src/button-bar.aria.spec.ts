import { describe, expect, it } from 'vitest';
import { connectButtonBar, INITIAL_STATE, type ButtonBarInputs, type ButtonBarState } from './view';

const INPUTS: ButtonBarInputs = {
  commands: [
    { id: 'save', label: 'Save', icon: 'S', category: 'File' },
    { id: 'bold', label: 'Bold', icon: 'B', category: 'Format', pressed: true },
    { id: 'print', label: 'Print', icon: 'P', category: 'File', disabled: true },
  ],
  groups: [
    { label: 'File', buttons: [{ command: 'save' }, { command: 'print' }] },
    { label: 'Format', buttons: [{ command: 'bold' }] },
  ],
  mode: 'use',
  variant: 'outline-secondary',
  display: 'icon-text',
  orientation: 'horizontal',
  wrap: false,
  stack: false,
  connect: null,
  changed: true,
  trackBy: null,
  messages: null,
};

const view = (state: Partial<ButtonBarState> = {}, inputs: Partial<ButtonBarInputs> = {}, hydrated = true) =>
  connectButtonBar({ ...INPUTS, ...inputs }, { ...INITIAL_STATE, ...state }, 'bb', hydrated, 'Standard');

const customize = (state: Partial<ButtonBarState> = {}) => view({ mode: 'customize', ...state });

describe('button bar ARIA: use mode', () => {
  it('is a named toolbar of named groups, and only a toolbar once its keys work', () => {
    expect(view().root).toMatchObject({ role: 'toolbar', 'aria-label': 'Standard', 'aria-orientation': null });
    expect(view({}, { orientation: 'vertical' }).root['aria-orientation']).toBe('vertical');
    expect(view().groups.map((group) => [group.root['role'], group.root['aria-label']])).toEqual([['group', 'File'], ['group', 'Format']]);
    expect(view({}, {}, false).root['role']).toBeNull();
  });

  it('names a button by its label, also when only the icon shows', () => {
    expect(view().groups[0].buttons[0].root['aria-label']).toBeNull();
    const icon = view({}, { display: 'icon' }).groups[0].buttons[0];
    expect(icon.root['aria-label']).toBe('Save');
    expect(icon.iconBox?.['aria-hidden']).toBe('true');
    expect(icon.text).toBeNull();
  });

  it('writes the state of a toggle and of a disabled command, which stays focusable (Q7)', () => {
    const [file, format] = view().groups;
    expect(format.buttons[0].root['aria-pressed']).toBe('true');
    expect(file.buttons[0].root['aria-pressed']).toBeNull();
    expect(file.buttons[1].root).toMatchObject({ 'aria-disabled': 'true', disabled: false });
  });

  it('makes More a menu button whose state follows the menu', () => {
    const closed = view({ overflow: ['1:0'] });
    expect(closed.more).toMatchObject({ 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-controls': null });
    const open = view({ overflow: ['1:0'], phase: 'shown', kept: true, menu: { kind: 'more', group: -1, button: -1 } });
    expect(open.more?.['aria-expanded']).toBe('true');
    expect(open.more?.['aria-controls']).toBe(open.menu?.['id']);
    expect(open.menu?.['role']).toBe('menu');
    expect(open.entries.find((entry) => entry.text === 'Bold')?.root).toMatchObject({ role: 'menuitemcheckbox', 'aria-checked': 'true' });
  });

  it('keeps the measure copy inert and out of the accessibility tree', () => {
    expect(view().measure).toMatchObject({ 'aria-hidden': 'true', inert: true });
  });
});

describe('button bar ARIA: customize mode', () => {
  it('describes every movable button and group by one node, never a live region (Q18)', () => {
    const v = customize();
    const id = v.help?.['id'];
    expect(v.help?.['popover']).toBe('manual');
    expect(v.help?.['aria-live']).toBeUndefined();
    const described = v.groups.flatMap((group) => [group.headerButton, ...group.buttons.map((button) => button.root)]);
    expect(described).toHaveLength(5);
    expect(described.every((bag) => bag?.['aria-describedby'] === id && bag?.['aria-haspopup'] === 'menu')).toBe(true);
    expect(view().help).toBeNull();
  });

  it('names what "Add a command" adds to, and offers a dialog', () => {
    expect(customize().groups.map((group) => group.add)).toMatchObject([
      { 'aria-label': 'Add a command to File', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
      { 'aria-label': 'Add a command to Format', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
    ]);
  });

  it('asks its questions in a named group, in place of the control that raised them', () => {
    const removing = customize({ confirming: 0 }).groups[0];
    expect(removing.confirm?.root).toMatchObject({ role: 'group', 'aria-label': 'Remove group' });
    expect(removing.headerButton).toBeNull();
    const resetting = customize({ confirmingReset: true }).tail;
    expect(resetting?.confirm?.root).toMatchObject({ role: 'group', 'aria-label': 'Reset this toolbar?' });
    expect(resetting?.reset).toBeNull();
  });

  it('marks an empty name invalid and points at the message that stays', () => {
    const { rename, renameError } = customize({ renaming: 0, renameInvalid: true }).groups[0];
    expect(rename).toMatchObject({ 'aria-label': 'Group name', 'aria-invalid': 'true' });
    expect(rename?.['aria-errormessage']).toBe(renameError?.attrs['id']);
    expect(renameError?.text).toBe('A group needs a name.');
  });

  it('keeps one tab stop, also when the remembered one is gone', () => {
    const stops = (state: Partial<ButtonBarState>) => {
      const v = customize(state);
      const bags = [...v.groups.flatMap((group) => [group.headerButton, ...group.buttons.map((button) => button.root), group.add]), v.tail?.addGroup, v.tail?.reset, v.tail?.done];
      return bags.filter((bag) => bag?.['tabindex'] === '0').length;
    };
    expect(stops({})).toBe(1);
    expect(stops({ active: 'reset' })).toBe(1);
    expect(stops({ active: 'reset', confirmingReset: true })).toBe(1);
  });
});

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

  describe('flyouts', () => {
    const flyout = (...commands: string[]) => [{ label: 'File', buttons: [{ command: commands[0], flyout: commands.map((command) => ({ command })) }] }];

    it('is a menu button named after its default, whose tooltip says how the list opens', () => {
      const [button] = view({}, { groups: flyout('save', 'print') }).groups[0].buttons;
      expect(button.root).toMatchObject({ 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-controls': null, 'aria-pressed': null, title: 'Right-click for more' });
      expect(button.label).toBe('Save');
      expect(view({}, { groups: flyout('save', 'print'), display: 'icon' }).groups[0].buttons[0].root).toMatchObject({ 'aria-label': 'Save', title: 'Save\nRight-click for more' });
    });

    it('follows its list, a named menu with toggles as checkbox items', () => {
      const open = view({ phase: 'shown', kept: true, menu: { kind: 'flyout', group: 0, button: 0 } }, { groups: flyout('save', 'bold', 'print') });
      const { root } = open.groups[0].buttons[0];
      expect(root).toMatchObject({ 'aria-expanded': 'true', 'aria-controls': open.menu?.['id'] });
      expect(open.menu).toMatchObject({ role: 'menu', 'aria-label': 'Save and more' });
      expect(open.entries.map((entry) => [entry.text, entry.root['role'], entry.root['aria-checked'], entry.root['aria-disabled']])).toEqual([
        ['Save', 'menuitem', null, null],
        ['Bold', 'menuitemcheckbox', 'true', null],
        ['Print', 'menuitem', null, 'true'],
      ]);
    });

    it('is pressed with its default, and mixed while another of its commands is', () => {
      expect(view({}, { groups: flyout('bold', 'save') }).groups[0].buttons[0].root['aria-pressed']).toBe('true');
      const other = view({}, { groups: flyout('save', 'bold') }).groups[0].buttons[0].root;
      expect(other['aria-pressed']).toBe('mixed');
      expect(other['class']).toContain('active');
    });

    it('is an ordinary button with one command, and not there with none', () => {
      const [one] = view({}, { groups: flyout('save') }).groups[0].buttons;
      expect(one.root).toMatchObject({ 'aria-haspopup': null, 'aria-expanded': null });
      expect(view({}, { groups: [{ label: 'File', buttons: [{ command: 'save', flyout: [] }] }] }).groups).toEqual([]);
    });

    it('is a named group with its own options and "Add a command" while customizing', () => {
      const box = view({ mode: 'customize' }, { groups: flyout('save', 'print') }).groups[0].buttons[0].flyout;
      expect(box?.root).toMatchObject({ role: 'group', 'aria-label': 'Save and more' });
      expect(box?.options).toMatchObject({ 'aria-label': 'Save and more', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
      expect(box?.add).toMatchObject({ 'aria-label': 'Add a command to Save and more', 'aria-haspopup': 'dialog' });
      expect(box?.buttons.map((button) => button.root['aria-haspopup'])).toEqual(['menu', 'menu']);
      // Sorted along the bar, so laid out along it.
      expect(box?.box).toMatchObject({ 'data-orientation': 'wrap', class: 'btn-group button-bar-buttons' });
      const vertical = view({ mode: 'customize' }, { groups: flyout('save', 'print'), orientation: 'vertical' }).groups[0].buttons[0].flyout;
      expect(vertical?.box).toMatchObject({ 'data-orientation': 'vertical', class: 'btn-group-vertical button-bar-buttons' });
      // An empty one shows too: it is the only place to fill it or take it away.
      expect(view({ mode: 'customize' }, { groups: [{ label: 'File', buttons: [{ command: 'save', flyout: [] }] }] }).groups[0].buttons[0].flyout?.buttons).toEqual([]);
    });
  });

  describe('folding groups', () => {
    const folding = (folded: boolean, inputs: Partial<ButtonBarInputs> = {}) => view({}, { stack: true, groups: [{ label: 'File', buttons: [{ command: 'save' }], folded }], ...inputs }).groups[0];

    it('is a button that names the group and says whether it is open', () => {
      const open = folding(false);
      expect(open.headerButton).toMatchObject({ 'aria-expanded': 'true', 'aria-controls': open.box['id'] });
      expect(open.box['hidden']).toBe(false);
      const closed = folding(true);
      expect(closed.headerButton).toMatchObject({ 'aria-expanded': 'false', 'aria-controls': closed.box['id'], tabindex: '0' });
      expect(closed.box['hidden']).toBe(true);
      expect(closed.buttons).toEqual([]);
    });

    it('folds in a stacked bar only, and never while customizing', () => {
      for (const group of [folding(true, { stack: false }), folding(true, { orientation: 'vertical' })]) {
        expect(group.headerButton).toBeNull();
        expect(group.buttons).toHaveLength(1);
      }
      const customizing = view({ mode: 'customize' }, { stack: true, groups: [{ label: 'File', buttons: [{ command: 'save' }], folded: true }] }).groups[0];
      expect(customizing.headerButton?.['aria-haspopup']).toBe('menu');
      expect(customizing.buttons).toHaveLength(1);
    });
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

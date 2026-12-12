import { el, hostCore, patchBag } from '../../_conformance/host-core';
import { SortableList } from '@mintplayer/ui-core/sortable';
import { buttonBarCore } from './button-bar.core';
import { applyButtonBarChange } from './reducer';
import type { ButtonBarChange, ButtonBarCommand, ButtonBarGroup } from './types';
import { filterCommands, type ButtonBarButtonView, type ButtonBarGroupView, type ButtonBarInputs, type ButtonBarView } from './view';

const COMMANDS: ButtonBarCommand[] = [
  { id: 'bold', label: 'Bold', icon: 'B', category: 'Format', pressed: false },
  { id: 'italic', label: 'Italic', icon: 'I', category: 'Format', pressed: true },
  { id: 'underline', label: 'Underline', category: 'Format', disabled: true },
  { id: 'save', label: 'Save', category: 'File' },
  { id: 'open', label: 'Open', category: 'File' },
];

const groups = (): ButtonBarGroup[] => [
  { label: 'Format', buttons: [{ command: 'bold', priority: 1 }, { command: 'italic' }, { command: 'underline' }] },
  { label: 'File', buttons: [{ command: 'save' }, { command: 'open' }] },
];

const inputs = (o: Partial<ButtonBarInputs> = {}): ButtonBarInputs => ({
  commands: COMMANDS,
  groups: groups(),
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
  ...o,
});

const button = (b: ButtonBarButtonView) => el('button', b.root, b.iconBox && el('span', b.iconBox, b.icon ?? ''), b.text && el('span', b.text, b.label));
const group = (g: ButtonBarGroupView) =>
  el(
    'div',
    g.root,
    g.separator && el('span', g.separator),
    g.header &&
      el(
        'div',
        g.header,
        g.headerButton && el('button', g.headerButton, g.label),
        g.rename && el('input', g.rename),
        g.renameError && el('div', g.renameError.attrs, g.renameError.text),
        g.confirm && el('div', g.confirm.root, el('span', null, g.confirm.text), el('button', g.confirm.yes, 'Remove'), el('button', g.confirm.no, 'Cancel')),
      ),
    el('div', g.box, ...g.buttons.map(button)),
    g.add && el('button', g.add, '+'),
  );

/** The panel is kept, like a front's body host: the core wires listeners on it once per open. */
const panel = (view: ButtonBarView) => {
  const existing = document.getElementById('mp-test-panel');
  if (!view.panel) return existing?.remove();
  const node = existing ?? document.body.appendChild(el('div'));
  patchBag(node, view.panel);
  node.replaceChildren(
    ...[
      view.menu && el('div', view.menu, ...view.entries.map((entry) => el('div', entry.root, entry.text))),
      view.picker &&
        el(
          'div',
          view.picker.root,
          el('input', view.picker.input),
          el('div', view.picker.listbox, ...view.picker.categories.map((c) => el('div', c.root, el('div', c.header, c.label), ...c.options.map((o) => el('div', o.root, o.label))))),
          view.picker.empty && el('div', view.picker.empty, view.picker.emptyText),
        ),
    ].filter((n): n is HTMLElement => !!n),
  );
};

const markup = ({ view }: { view: ButtonBarView }, host: HTMLElement) => {
  patchBag(host, view.root);
  panel(view);
  return [
    view.measure &&
      el('div', view.measure, el('div', { class: 'button-bar-measure btn-toolbar' }, ...view.measureGroups.map(group), el('div', { class: 'btn-group' }, view.measureMore && el('button', view.measureMore, view.moreText)))),
    el(
      'div',
      view.strip,
      ...view.groups.map(group),
      view.moreBox && el('div', view.moreBox, view.more && el('button', view.more, view.moreText)),
      view.tail &&
        el(
          'div',
          { class: 'button-bar-tail' },
          view.tail.addGroup && el('button', view.tail.addGroup, view.texts.addGroup),
          view.tail.addInput && el('input', view.tail.addInput),
          view.tail.addError && el('div', view.tail.addError.attrs, view.tail.addError.text),
          view.tail.reset && el('button', view.tail.reset, view.texts.reset),
          view.tail.confirm &&
            el('div', view.tail.confirm.root, el('span', null, view.tail.confirm.text), el('button', view.tail.confirm.yes, view.texts.reset), el('button', view.tail.confirm.no, view.texts.cancel)),
          el('button', view.tail.done, view.texts.done),
        ),
    ),
    view.help && el('span', view.help, view.helpText),
  ].filter((n): n is HTMLElement => !!n);
};

/** Measure buttons 100px wide in a row, 10px between groups; More 60px; the strip `stripWidth`. */
let stripWidth = 1000;
/** A wrapping group breaks after this many buttons. */
let perLine = Infinity;
const rect = (left: number, width: number, top = 0) =>
  ({ width, height: 30, left, top, right: left + width, bottom: top + 30, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
beforeEach(() => {
  stripWidth = 1000;
  perLine = Infinity;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const key = this.getAttribute('data-bb-measure');
    if (key === 'more') return rect(0, 60);
    if (key) {
      const all = [...document.querySelectorAll('[data-bb-measure]')].filter((m) => m.getAttribute('data-bb-measure') !== 'more');
      const index = all.indexOf(this);
      return rect(index * 100 + Number(key.split(':')[0]) * 10, 100);
    }
    if (this.parentElement?.classList.contains('button-bar-buttons')) {
      const index = [...this.parentElement.children].indexOf(this);
      return rect((index % perLine) * 40, 40, perLine === Infinity ? 0 : Math.floor(index / perLine) * 30);
    }
    return this.classList.contains('button-bar-strip') ? rect(0, stripWidth) : rect(0, 0);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const mount = (o: Partial<ButtonBarInputs> = {}) => {
  const h = hostCore(buttonBarCore, inputs(o), { markup, label: 'Editor', models: ['mode'] });
  h.attach();
  /** Render, let the observers run, render what they changed. */
  const settle = async () => {
    h.render();
    await tick();
    h.render();
    await tick();
  };
  const q = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector);
  const click = async (target: Element | null) => {
    expect(target).not.toBeNull();
    target!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
  };
  const key = async (target: Element | null, k: string) => {
    target!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    await settle();
  };
  const resize = async (width: number) => {
    stripWidth = width;
    window.dispatchEvent(new Event('resize'));
    await settle();
  };
  return { ...h, settle, q, click, key, resize };
};

const strip = (h: { host: HTMLElement }) => [...h.host.querySelectorAll('.button-bar-strip [data-bb-action="command"]')].map((b) => b.textContent);

describe('button bar: a wrapping group over several lines (#484)', () => {
  const corners = (h: { host: HTMLElement }) =>
    [...h.host.querySelectorAll('.button-bar-strip [data-bb-group="0"] .btn')].map((b) => [...b.classList].filter((c) => c.startsWith('button-bar-corner-')).map((c) => c.slice(-2)).join(' '));
  const five = [{ label: 'All', buttons: COMMANDS.map((command) => ({ command: command.id })) }];

  it('rounds the four outer corners only, wherever the lines break', async () => {
    perLine = 2;
    const h = mount({ wrap: true, groups: five });
    await h.settle();
    expect(h.q('.button-bar-strip .button-bar-buttons')!.classList.contains('button-bar-lines')).toBe(true);
    // Lines of 2, 2 and 1: the last button starts the last line and ends it.
    expect(corners(h)).toEqual(['ss', 'se', '', '', 'es ee']);
    h.dispose();
  });

  it('follows a resize, and leaves one line to Bootstrap', async () => {
    perLine = 3;
    const h = mount({ wrap: true, groups: five });
    await h.settle();
    expect(corners(h)).toEqual(['ss', '', 'se', 'es', 'ee']);
    perLine = Infinity;
    await h.resize(900);
    expect(corners(h)).toEqual(['', '', '', '', '']);
    expect(h.q('.button-bar-lines')).toBeNull();
    h.dispose();
  });

  it('breaks a vertical bar into columns, so the first column ends at the bottom', async () => {
    const h = mount({ wrap: true, orientation: 'vertical', groups: five });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const index = [...(this.parentElement?.children ?? [])].indexOf(this);
      return this.classList.contains('btn') ? rect(Math.floor(index / 2) * 40, 40, (index % 2) * 30) : rect(0, 0);
    });
    await h.settle();
    expect(corners(h)).toEqual(['ss', 'es', '', '', 'se ee']);
    h.dispose();
  });
});

describe('button bar: stacked groups (#484)', () => {
  it('wraps without More, each group on its own line, with a rule between them', async () => {
    const h = mount({ stack: true });
    stripWidth = 70;
    await h.settle();
    expect(h.host.classList.contains('button-bar-wrap')).toBe(true);
    expect(h.host.classList.contains('button-bar-stack')).toBe(true);
    expect(h.q('[data-bb-action="more"]')).toBeNull();
    expect(h.q('.button-bar-measure-wrapper')).toBeNull();
    const groups = [...h.host.querySelectorAll('.button-bar-strip > .button-bar-group')];
    expect(groups.map((group) => group.querySelectorAll('.button-bar-separator').length)).toEqual(groups.map((_, i) => (i === 0 ? 0 : 1)));
    h.dispose();
  });

  it('marks the corners of its groups like a wrapping bar', async () => {
    perLine = 2;
    const h = mount({ stack: true });
    await h.settle();
    expect(h.q('.button-bar-lines')).not.toBeNull();
    h.dispose();
  });

  it('is there before hydration, and only wraps a vertical bar, whose groups are stacked already', () => {
    const server = (o: Partial<ButtonBarInputs>) => String(hostCore(buttonBarCore, inputs({ stack: true, ...o }), { hydrated: false, label: 'Editor' }).props().view.root['class']);
    expect(server({})).toContain('button-bar-stack');
    expect(server({ orientation: 'vertical' })).toContain('button-bar-wrap');
    expect(server({ orientation: 'vertical' })).not.toContain('button-bar-stack');
  });
});

describe('button bar: tooltips (#484)', () => {
  const commands: ButtonBarCommand[] = [{ id: 'save', label: 'Save', icon: 'S', title: 'Save the drawing (Ctrl+S)' }, { id: 'open', label: 'Open', icon: 'O' }];
  const only = [{ label: 'File', buttons: [{ command: 'save' }, { command: 'open' }] }];
  const tips = (h: { host: HTMLElement }) => [...h.host.querySelectorAll('.button-bar-strip .btn')].map((b) => b.getAttribute('title'));

  it('shows the title a command gives, else the label when only the icon shows', async () => {
    const icons = mount({ commands, groups: only, display: 'icon' });
    await icons.settle();
    expect(tips(icons)).toEqual(['Save the drawing (Ctrl+S)', 'Open']);
    // The name stays the label.
    expect(icons.q('.button-bar-strip .btn')!.getAttribute('aria-label')).toBe('Save');
    icons.dispose();
    const both = mount({ commands, groups: only });
    await both.settle();
    expect(tips(both)).toEqual(['Save the drawing (Ctrl+S)', null]);
    both.dispose();
  });

  it('keeps the title on the entry in More', async () => {
    const h = mount({ commands, groups: only });
    await h.settle();
    await h.resize(70);
    await h.click(h.q('[data-bb-action="more"]'));
    expect([...document.querySelectorAll('#mp-test-panel [data-bb-action="command"]')].map((entry) => entry.getAttribute('title'))).toEqual(['Save the drawing (Ctrl+S)', null]);
    h.dispose();
  });
});

describe('button bar: server render (Q16, Q20)', () => {
  it('renders every button on one row, disabled, with no toolbar role and no tab stops', () => {
    const h = hostCore(buttonBarCore, inputs(), { hydrated: false, label: 'Editor' });
    const { view } = h.props();
    expect(view.root['role']).toBeNull();
    expect(view.root['class']).not.toContain('button-bar-wrap');
    expect(hostCore(buttonBarCore, inputs({ wrap: true }), { hydrated: false, label: 'Editor' }).props().view.root['class']).toContain('button-bar-wrap');
    expect(view.measure).toBeNull();
    expect(view.more).toBeNull();
    const buttons = view.groups.flatMap((g) => g.buttons);
    expect(buttons).toHaveLength(5);
    expect(buttons.every((b) => b.root['disabled'] === true && b.root['tabindex'] === undefined)).toBe(true);
  });
});

describe('button bar: use mode', () => {
  it('is a named toolbar of named groups, with one tab stop', () => {
    const h = mount();
    expect(h.host.getAttribute('role')).toBe('toolbar');
    expect(h.host.getAttribute('aria-label')).toBe('Editor');
    const named = [...h.host.querySelectorAll('.button-bar-strip [role="group"]')].map((g) => g.getAttribute('aria-label'));
    expect(named).toEqual(['Format', 'File']);
    const stops = [...h.host.querySelectorAll('.button-bar-strip [tabindex="0"]')];
    expect(stops.map((s) => s.textContent)).toEqual(['BBold']);
    h.dispose();
  });

  it('marks toggles pressed and keeps a disabled command focusable (Q7)', () => {
    const h = mount();
    const [bold, italic, underline] = [...h.host.querySelectorAll<HTMLButtonElement>('.button-bar-strip button')];
    expect(bold.getAttribute('aria-pressed')).toBe('false');
    expect(italic.getAttribute('aria-pressed')).toBe('true');
    expect(italic.classList.contains('active')).toBe(true);
    expect(underline.hasAttribute('aria-pressed')).toBe(false);
    expect(underline.getAttribute('aria-disabled')).toBe('true');
    expect(underline.disabled).toBe(false);
    h.dispose();
  });

  it('reports a press, and none on a disabled command', async () => {
    const h = mount();
    await h.click(h.q('[data-bb-group="0"][data-bb-button="0"]'));
    await h.click(h.q('[data-bb-group="0"][data-bb-button="2"]'));
    expect(h.events('buttonClick').map((e) => e.command.id)).toEqual(['bold']);
    expect(h.events('buttonClick')[0].group).toBe(h.inputs().groups[0]);
    h.dispose();
  });

  it('moves the roving stop with the arrow keys, Home and End', () => {
    const h = mount();
    // No render between the keys: the test host rebuilds every node, a front keeps them.
    const press = (k: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    h.q('[data-bb-stop="b:0:0"]')!.focus();
    press('ArrowRight');
    expect(document.activeElement?.textContent).toBe('IItalic');
    press('End');
    expect(document.activeElement?.textContent).toBe('Open');
    press('Home');
    press('ArrowLeft');
    expect(document.activeElement?.textContent).toBe('BBold');
    press('End');
    expect(h.state().active).toBe('b:1:1');
    h.render();
    expect(h.q('[data-bb-stop="b:1:1"]')?.getAttribute('tabindex')).toBe('0');
    expect(h.q('[data-bb-stop="b:0:0"]')?.getAttribute('tabindex')).toBe('-1');
    h.dispose();
  });

  it('moves what does not fit into More, by priority from the end, whole groups first (S5, Q5)', async () => {
    const h = mount();
    await h.settle();
    expect(h.state().overflow).toEqual([]);
    await h.resize(350);
    expect(h.state().overflow).toEqual(['0:2', '1:0', '1:1']);
    expect(strip(h)).toEqual(['BBold', 'IItalic']);
    // The emptied group takes its separator and its name with it.
    expect([...h.host.querySelectorAll('.button-bar-strip [role="group"]')].map((g) => g.getAttribute('aria-label'))).toEqual(['Format']);
    expect(h.q('[data-bb-action="more"]')?.getAttribute('aria-expanded')).toBe('false');
    await h.resize(1000);
    expect(h.state().overflow).toEqual([]);
    expect(h.q('[data-bb-action="more"]')).toBeNull();
    h.dispose();
  });

  it('opens More as a menu of the overflow, grouped, with toggles as checkbox items that keep it open (Q6)', async () => {
    const h = mount({ groups: [{ label: 'Format', buttons: [{ command: 'bold', priority: 1 }, { command: 'italic' }] }, { label: 'File', buttons: [{ command: 'save' }] }] });
    await h.resize(250);
    expect(h.state().overflow).toEqual(['0:1', '1:0']);
    await h.click(h.q('[data-bb-action="more"]'));
    const menu = h.q('#mp-test-panel [role="menu"]')!;
    expect(h.q('[data-bb-action="more"]')?.getAttribute('aria-expanded')).toBe('true');
    expect(h.q('[data-bb-action="more"]')?.getAttribute('aria-controls')).toBe(menu.id);
    expect([...menu.children].map((c) => [c.getAttribute('role'), c.textContent])).toEqual([
      ['presentation', 'Format'],
      ['menuitemcheckbox', 'Italic'],
      ['separator', ''],
      ['presentation', 'File'],
      ['menuitem', 'Save'],
    ]);
    expect(menu.querySelector('[role="menuitemcheckbox"]')?.getAttribute('aria-checked')).toBe('true');
    await h.click(menu.querySelector('[role="menuitemcheckbox"]'));
    expect(h.events('buttonClick').map((e) => e.command.id)).toEqual(['italic']);
    expect(h.state().phase).toBe('shown');
    await h.click(h.q('#mp-test-panel [role="menuitem"]'));
    expect(h.events('buttonClick').map((e) => e.command.id)).toEqual(['italic', 'save']);
    expect(h.state().phase).toBe('closed');
    h.dispose();
  });

  it('hands the tab stop on when its button is gone', () => {
    const h = mount();
    h.api!.setState({ active: 'b:0:9' });
    const { view } = h.props();
    expect(view.groups[0].buttons[0].root['tabindex']).toBe('0');
    h.dispose();
  });
});

describe('button bar: customize mode (D7)', () => {
  const customize = async () => {
    const h = mount();
    h.setInputs({ mode: 'customize' });
    await h.settle();
    return h;
  };

  it('wraps, overflows nothing, and gives each group its menu and "Add command"', async () => {
    const h = await customize();
    expect(h.host.getAttribute('data-mode')).toBe('customize');
    expect(h.q('.button-bar-measure-wrapper')).toBeNull();
    expect([...h.host.querySelectorAll('[data-bb-action="group-menu"]')].map((b) => b.textContent)).toEqual(['Format', 'File']);
    expect([...h.host.querySelectorAll('[data-bb-action="add-command"]')].map((b) => b.getAttribute('aria-label'))).toEqual(['Add a command to Format', 'Add a command to File']);
    const bold = h.q('[data-bb-action="button-menu"]')!;
    expect(bold.getAttribute('aria-haspopup')).toBe('menu');
    expect(bold.hasAttribute('aria-pressed')).toBe(false);
    expect(h.q(`#${bold.getAttribute('aria-describedby')}`)?.textContent).toMatch(/arrow/i);
    h.dispose();
  });

  it('keeps focus in the bar when "Move to…" sends a button to a bar that is not displayed', async () => {
    const tab = document.body.appendChild(el('div'));
    tab.hidden = true;
    // What a bar in a background tab registers: a list of buttons under the same key.
    const bar = tab.appendChild(el('div', { class: 'button-bar', 'aria-label': 'Review' }));
    const box = bar.appendChild(el('div', { 'data-sortable': true }));
    const hidden = new SortableList(box, { list: () => ({ label: 'Notes', buttons: [] }), item: () => undefined, connect: () => 'editor:buttons', label: () => 'Notes', move: () => undefined });
    const h = await customize();
    h.setInputs({ connect: 'editor' });
    await h.settle();
    await h.click(h.q('[data-bb-action="button-menu"][data-bb-group="0"][data-bb-button="0"]'));
    const entry = [...document.querySelectorAll('[data-bb-action="move-to"]')].find((item) => item.textContent?.includes('Notes'));
    await h.click(entry ?? null);
    const [change] = h.events('customizeChange') as ButtonBarChange[];
    expect(change).toMatchObject({ type: 'move', kind: 'button', item: { command: 'bold' } });
    h.setInputs({ groups: applyButtonBarChange(h.inputs().groups, change) });
    await h.settle();
    expect((document.activeElement as HTMLElement).textContent).toContain('Italic');
    hidden.destroy();
    h.dispose();
  });

  it('writes the mode back on Done', async () => {
    const h = await customize();
    await h.click(h.q('[data-bb-action="done"]'));
    expect(h.changes('mode')).toEqual(['use']);
    // "Done" is gone, so focus stays in the bar, on its tab stop.
    expect(document.activeElement?.getAttribute('data-bb-action')).toBe('command');
    expect(document.activeElement?.getAttribute('tabindex')).toBe('0');
    h.dispose();
  });

  it('moves focus to the next button after a removal, also when the group is drawn anew', async () => {
    const h = await customize();
    await h.click(h.q('[data-bb-action="button-menu"][data-bb-group="0"][data-bb-button="0"]'));
    await h.click(h.q('#mp-test-panel [data-bb-action="remove-button"]'));
    h.setInputs({ groups: applyButtonBarChange(h.inputs().groups, h.events('customizeChange')[0] as ButtonBarChange) });
    await h.settle();
    expect(document.activeElement?.textContent).toContain('Italic');
    h.dispose();
  });

  it('leaves the focus where the user went when an editor is left by a click', async () => {
    const h = await customize();
    const elsewhere = document.body.appendChild(el('button', null, 'Elsewhere'));
    await h.click(h.q('[data-bb-action="group-menu"][data-bb-group="0"]'));
    await h.click(h.q('#mp-test-panel [data-bb-action="rename-group"]'));
    h.q<HTMLInputElement>('[data-bb-action="rename"]')!.value = 'Text';
    elsewhere.focus();
    await h.settle();
    expect(h.events('customizeChange')).toEqual([{ type: 'group-rename', item: h.inputs().groups[0], label: 'Text' }]);
    expect(document.activeElement).toBe(elsewhere);
    h.dispose();
  });

  it('renames a group from its menu, and refuses an empty name', async () => {
    const h = await customize();
    await h.click(h.q('[data-bb-action="group-menu"][data-bb-group="0"]'));
    await h.click(h.q('#mp-test-panel [data-bb-action="rename-group"]'));
    const input = () => h.q<HTMLInputElement>('[data-bb-action="rename"]')!;
    expect(input().getAttribute('aria-label')).toBe('Group name');
    input().value = '  ';
    await h.key(input(), 'Enter');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(h.q(`#${input().getAttribute('aria-errormessage')}`)?.textContent).toBeTruthy();
    input().value = 'Text';
    await h.key(input(), 'Enter');
    expect(h.events('customizeChange')).toEqual([{ type: 'group-rename', item: h.inputs().groups[0], label: 'Text' }]);
    expect(h.q('[data-bb-action="rename"]')).toBeNull();
    h.dispose();
  });

  it('confirms removing a group that has buttons', async () => {
    const h = await customize();
    const groupsBefore = h.inputs().groups;
    await h.click(h.q('[data-bb-action="group-menu"][data-bb-group="1"]'));
    await h.click(h.q('#mp-test-panel [data-bb-action="remove-group"]'));
    expect(h.events('customizeChange')).toEqual([]);
    expect(h.q('.button-bar-confirm')?.textContent).toContain('File');
    await h.click(h.q('[data-bb-action="confirm-remove"]'));
    expect(h.events('customizeChange')).toEqual([{ type: 'group-remove', item: groupsBefore[1], from: { list: groupsBefore, index: 1 } }]);
    h.dispose();
  });

  it('asks before a reset, with the focus on Cancel (Q19)', async () => {
    const h = await customize();
    // The harness renders new nodes every time, as a front does for a changed group: focus has to follow.
    const focused = () => document.activeElement?.getAttribute('data-bb-action');
    await h.click(h.q('[data-bb-action="reset"]'));
    expect(h.events('customizeChange')).toEqual([]);
    expect(h.q('[data-bb-action="reset"]')).toBeNull();
    expect(h.q('.button-bar-confirm')?.textContent).toContain('Reset this toolbar?');
    expect(focused()).toBe('cancel-reset');
    await h.click(h.q('[data-bb-action="cancel-reset"]'));
    expect(h.events('customizeChange')).toEqual([]);
    expect(h.q('.button-bar-confirm')).toBeNull();
    expect(focused()).toBe('reset');
    await h.click(h.q('[data-bb-action="reset"]'));
    await h.click(h.q('[data-bb-action="confirm-reset"]'));
    expect(h.events('customizeChange')).toEqual([{ type: 'reset' }]);
    expect(focused()).toBe('reset');
    h.dispose();
  });

  it('resets at once when nothing changed (Q19)', async () => {
    const h = await customize();
    h.setInputs({ changed: false });
    await h.settle();
    await h.click(h.q('[data-bb-action="reset"]'));
    expect(h.events('customizeChange')).toEqual([{ type: 'reset' }]);
    expect(h.q('.button-bar-confirm')).toBeNull();
    h.dispose();
  });

  it('removes a placement from its menu', async () => {
    const h = await customize();
    const format = h.inputs().groups[0];
    await h.click(h.q('[data-bb-action="button-menu"][data-bb-group="0"][data-bb-button="1"]'));
    await h.click(h.q('#mp-test-panel [data-bb-action="remove-button"]'));
    expect(h.events('customizeChange')).toEqual([{ type: 'button-remove', item: format.buttons[1], from: { list: format, index: 1 } }]);
    h.dispose();
  });

  it('adds a command from the filtered catalog', async () => {
    const h = await customize();
    const file = h.inputs().groups[1];
    await h.click(h.q('[data-bb-action="add-command"][data-bb-group="1"]'));
    const input = () => h.q<HTMLInputElement>('#mp-test-panel [role="combobox"]')!;
    expect(input().getAttribute('aria-controls')).toBe(h.q('#mp-test-panel [role="listbox"]')?.id);
    input().value = 'ital';
    input().dispatchEvent(new Event('input', { bubbles: true }));
    await h.settle();
    const options = [...document.querySelectorAll('#mp-test-panel [role="option"]')];
    expect(options.map((o) => o.textContent)).toEqual(['Italic']);
    expect(input().getAttribute('aria-activedescendant')).toBe(options[0].id);
    await h.key(input(), 'Enter');
    expect(h.events('customizeChange')).toEqual([{ type: 'button-add', command: 'italic', to: { list: file, index: 2 } }]);
    h.dispose();
  });

  it('adds a group at the end', async () => {
    const h = await customize();
    const before = h.inputs().groups;
    await h.click(h.q('[data-bb-action="add-group"]'));
    const input = h.q<HTMLInputElement>('[data-bb-action="add-group-name"]')!;
    input.value = 'View';
    await h.key(input, 'Enter');
    expect(h.events('customizeChange')).toEqual([{ type: 'group-add', label: 'View', to: { list: before, index: 2 } }]);
    h.dispose();
  });

  /* ----- Delete and Backspace (#485) ----- */

  const placed = (h: { q: (selector: string) => HTMLElement | null }, g: number, b: number) => h.q(`[data-bb-action="button-menu"][data-bb-group="${g}"][data-bb-button="${b}"]`)!;

  it.each(['Delete', 'Backspace'])('removes the focused button with %s, as "Remove" in its menu does', async (key) => {
    const h = await customize();
    const format = h.inputs().groups[0];
    placed(h, 0, 1).focus();
    await h.key(placed(h, 0, 1), key);
    expect(h.events('customizeChange')).toEqual([{ type: 'button-remove', item: format.buttons[1], from: { list: format, index: 1 } }]);
    h.dispose();
  });

  it('moves focus to the next button after Delete, and to the previous one after the last', async () => {
    const h = await customize();
    const remove = async (g: number, b: number) => {
      const count = h.events('customizeChange').length;
      placed(h, g, b).focus();
      await h.key(placed(h, g, b), 'Delete');
      expect(h.events('customizeChange')).toHaveLength(count + 1);
      h.setInputs({ groups: applyButtonBarChange(h.inputs().groups, h.events('customizeChange')[count] as ButtonBarChange) });
      await h.settle();
      return document.activeElement?.textContent;
    };
    expect(await remove(0, 0)).toContain('Italic');
    expect(await remove(0, 1)).toContain('Italic');
    h.dispose();
  });

  it('removes one button for one press, however long the key is held', async () => {
    const h = await customize();
    const press = (repeat: boolean) => {
      placed(h, 0, 0).focus();
      placed(h, 0, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', repeat, bubbles: true, cancelable: true }));
    };
    press(false);
    press(true);
    press(true);
    await h.settle();
    expect(h.events('customizeChange')).toHaveLength(1);
    h.dispose();
  });

  it('leaves a button alone when Delete is pressed while the keyboard is moving it, or with a modifier', async () => {
    const h = await customize();
    const button = h.q('[data-bb-action="button-menu"][data-bb-group="0"][data-bb-button="0"]')!;
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', shiftKey: true, bubbles: true, cancelable: true }));
    button.setAttribute('data-sortable-dragging', 'keyboard');
    await h.key(button, 'Delete');
    expect(h.events('customizeChange')).toEqual([]);
    button.removeAttribute('data-sortable-dragging');
    h.dispose();
  });

  it('asks before Delete on a group\'s name removes a group with buttons, with focus on Cancel', async () => {
    const h = await customize();
    const name = h.q('[data-bb-action="group-menu"][data-bb-group="0"]')!;
    name.focus();
    await h.key(name, 'Delete');
    expect(h.q('.button-bar-confirm')).not.toBeNull();
    expect(document.activeElement?.getAttribute('data-bb-action')).toBe('cancel-remove');
    expect(h.events('customizeChange')).toEqual([]);
    h.dispose();
  });

  it('removes an empty group at once with Delete on its name', async () => {
    const h = await customize();
    const before: ButtonBarGroup[] = [...groups(), { label: 'Empty', buttons: [] }];
    h.setInputs({ groups: before });
    await h.settle();
    const name = h.q('[data-bb-action="group-menu"][data-bb-group="2"]')!;
    name.focus();
    await h.key(name, 'Delete');
    expect(h.events('customizeChange')).toEqual([{ type: 'group-remove', item: before[2], from: { list: before, index: 2 } }]);
    h.dispose();
  });
});

describe('filterCommands', () => {
  it('matches every word against the label and the category', () => {
    expect(filterCommands(COMMANDS, 'file').map((c) => c.id)).toEqual(['save', 'open']);
    expect(filterCommands(COMMANDS, 'format ita').map((c) => c.id)).toEqual(['italic']);
    expect(filterCommands(COMMANDS, '  ').map((c) => c.id)).toHaveLength(5);
    // A note says where a command stands, so a search for "draw" would list everything in Draw (#485 Q11).
    expect(filterCommands([{ id: 'copy', label: 'Copy', note: 'In Draw' }], 'draw')).toEqual([]);
  });
});

import { el, hostCore } from '../../_conformance/host-core';
import { keep, markup, menuEl } from '../../_conformance/flowchart-dom';
import { flowchartCore, type FlowchartInputs } from './flowchart.core';
import { flowchartMinimapCore, flowchartOutlineCore, flowchartPaletteCore } from './flowchart-parts.core';
import { FlowEditor } from './editor';
import type { FlowChart } from './types';

const chart: FlowChart = {
  version: 1,
  blocks: [
    { id: 'a', kind: 'decision', x: 0, y: 0, width: 180, height: 100, text: 'Pin 3 high?' },
    { id: 'b', kind: 'process', x: 0, y: 200, width: 160, height: 60, text: 'Set pin 5' },
  ],
  connections: [{ id: 'c1', from: { block: 'a', port: 'yes' }, to: { block: 'b', port: 'in' }, label: 'yes' }],
};
const inputs = (more: Partial<FlowchartInputs> = {}): FlowchartInputs => ({ chart, editor: null, kinds: null, layout: null, viewOnly: false, messages: {}, wheel: 'focus', controls: true, ...more });

const settle = () => new Promise((done) => setTimeout(done, 0));
const hosted = (more: Partial<FlowchartInputs> = {}, options = {}) => hostCore(flowchartCore, inputs(more), { markup, models: ['chart'], ...options });

afterEach(() => document.body.replaceChildren());

describe('flowchart: roles, names and states', () => {
  it('server-renders the whole chart, readable and not operable', () => {
    const { view } = hosted().props();
    expect(view.blocks.map((b) => [b.bag['role'], b.bag['aria-label'], b.bag['tabindex']])).toEqual([
      ['group', 'Decision, Pin 3 high?, yes to Set pin 5', -1],
      ['group', 'Process, Set pin 5', -1],
    ]);
    expect(view.surface).toMatchObject({ role: 'group', 'aria-label': 'Flowchart' });
    expect(view.groups.flatMap((g) => g.buttons).every((b) => b.bag['disabled'] === true && !!b.bag['aria-label'])).toBe(true);
    expect(view.svg['aria-hidden']).toBe('true');
  });

  it('is one tab stop once it is live, named by the consumer', () => {
    const h = hosted({}, { label: 'Blink' });
    h.attach();
    const { view } = h.props();
    expect(view.surface).toMatchObject({ role: 'application', 'aria-label': 'Blink' });
    expect(view.blocks.map((b) => b.bag['tabindex'])).toEqual([0, -1]);
    h.setInputs({ chart: { version: 1, blocks: [], connections: [] } });
    expect(h.props().view.surface['tabindex']).toBe(0);
  });

  it('arrow keys move the focus and the selection, and say so in the name', async () => {
    const h = hosted();
    h.attach();
    h.host.querySelector<HTMLElement>('[data-flow-id="a"]')!.focus();
    const press = (key: string, more = {}) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }));
    press('ArrowDown');
    expect(h.state().snapshot.focus).toBe('b');
    expect(h.props().view.blocks[1].bag['aria-label']).toBe('Process, Set pin 5, selected');
    press('ArrowRight', { altKey: true });
    expect(h.changes('chart').at(-1)!.blocks[1].x).toBe(10);
    expect(h.events('chartEdit').map((x) => x.name)).toEqual(['move']);
    press('z', { ctrlKey: true });
    expect(h.changes('chart').at(-1)!.blocks[1].x).toBe(0);
    press('Escape');
    expect(h.state().snapshot.selection.blocks).toEqual([]);
    h.dispose();
  });

  it('opens a menu by key, with the focus in it, and gives the focus back', async () => {
    const h = hosted();
    h.attach();
    h.host.querySelector<HTMLElement>('[data-flow-id="a"]')!.focus();
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }));
    expect(h.props().view.menu!.bag).toMatchObject({ role: 'menu', 'aria-label': 'Pin 3 high?' });
    h.render();
    await settle();
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(h.state().menu).toBeNull();
    h.render();
    await settle();
    expect(document.activeElement?.getAttribute('data-flow-id')).toBe('a');
    h.dispose();
  });

  it('edits a text in place: Enter keeps it, Escape does not', async () => {
    const h = hosted();
    h.attach();
    const typed = async (key: string, value: string) => {
      h.state().editor.edit('block', 'b');
      h.render();
      await settle();
      const field = document.activeElement as HTMLTextAreaElement;
      expect(field.getAttribute('aria-label')).toBe('Edit the text');
      field.value = value;
      field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      return h.state().editor.chart.blocks[1].text;
    };
    expect(await typed('Escape', 'No')).toBe('Set pin 5');
    expect(await typed('Enter', 'Yes')).toBe('Yes');
    h.dispose();
  });

  it('puts marks on the blocks and in the description of the one with the focus, without a render', () => {
    const h = hosted();
    h.attach();
    const a = h.host.querySelector<HTMLElement>('[data-flow-id="a"]')!;
    a.focus();
    const { editor } = h.state();
    editor.mark({ active: ['a'], errors: { b: 'No pin', c1: 'Cut' } });
    expect(a.hasAttribute('data-active')).toBe(true);
    expect(h.host.querySelector('[data-flow-id="b"]')!.getAttribute('title')).toBe('No pin');
    expect(h.host.querySelector('.flow-mark-text')!.textContent).toBe('active');
    editor.mark({ active: [], errors: {} });
    expect(h.host.querySelector('[data-active], [data-error]')).toBeNull();
    h.dispose();
  });

  it('is shown and not changed when it is view-only', () => {
    const h = hosted({ viewOnly: true });
    h.attach();
    h.host.querySelector<HTMLElement>('[data-flow-id="a"]')!.focus();
    ['Delete', 'c', '+'].forEach((key) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
    expect(h.state().editor.chart).toBe(chart);
    expect(h.props().view.groups.flatMap((g) => g.buttons.map((b) => b.key))).toEqual(['zoom-out', 'zoom-in', 'fit']);
    h.dispose();
  });

  it('takes another editor from the app, and lets go of the first', () => {
    const [one, two] = [new FlowEditor({ chart }), new FlowEditor()];
    const h = hosted({ chart: null, editor: one });
    h.attach();
    h.setInputs({ editor: two });
    one.select({ blocks: ['a'] });
    expect(h.events('selectChange')).toEqual([]);
    expect(h.props().view.empty).not.toBeNull();
    expect(h.changes('chart')).toEqual([]);
    h.dispose();
  });
});

describe('flowchart companions', () => {
  it('the palette is a toolbar with one tab stop; Enter adds a kind, a press chooses it', () => {
    const editor = new FlowEditor({ chart });
    const h = hostCore(flowchartPaletteCore, { editor }, { markup: ({ view }) => view.kinds.map((k) => el('button', k.bag, k.label)) });
    h.attach();
    expect(h.props().view.root).toMatchObject({ role: 'toolbar', 'aria-label': 'Blocks to add' });
    const button = h.host.querySelector<HTMLElement>('[data-flow-kind="process"]')!;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(editor.chart.blocks).toHaveLength(3);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(h.props().view.kinds.find((k) => k.key === 'process')!.bag['aria-pressed']).toBe('true');
    expect(h.props().view.kinds.filter((k) => k.bag['tabindex'] === 0)).toHaveLength(1);
    h.dispose();
  });

  it('the minimap is hidden from assistive technology: the outline does its work', () => {
    const h = hostCore(flowchartMinimapCore, { editor: new FlowEditor({ chart }) });
    expect(h.props().view.root['aria-hidden']).toBe('true');
    expect(h.props().view.blocks).toHaveLength(2);
    h.dispose();
  });

  it('the outline lists each block with where it leads, renames, searches and deletes', async () => {
    const editor = new FlowEditor({ chart });
    const h = hostCore(flowchartOutlineCore, { editor }, {
      markup: ({ view }, host) => keep(host, [
        el('input', view.search),
        ...view.items.map((i) => el('div', i.li, i.go ? el('button', i.go, i.text) : Object.assign(el('input', i.rename), { value: i.text }), i.more && el('button', i.more), ...i.exits.map((x) => el('button', x.bag, x.text)))),
        ...(view.menu ? [menuEl(view.menu)] : []),
      ]),
    });
    h.attach();
    expect(h.props().view.items.map((i) => [i.text, i.exits.map((x) => x.text)])).toEqual([['Pin 3 high?', ['yes → Set pin 5']], ['Set pin 5', []]]);
    const go = () => h.host.querySelector<HTMLElement>('[data-flow-item-id="b"] [data-flow-go]')!;
    go().focus();
    go().dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true }));
    h.render();
    await settle();
    const field = document.activeElement as HTMLInputElement;
    expect(field.hasAttribute('data-flow-rename')).toBe(true);
    field.value = 'Blink';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(editor.chart.blocks[1].text).toBe('Blink');
    h.render();
    await settle();
    expect(document.activeElement).toBe(go());
    const search = h.host.querySelector<HTMLInputElement>('.flow-search')!;
    search.value = 'high';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(h.props().view.items.map((i) => i.text)).toEqual(['Pin 3 high?']);
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    h.render();
    go().dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    expect(editor.chart.blocks.map((b) => b.id)).toEqual(['a']);
    h.dispose();
  });

  it('the outline connects without pointing: the targets are in its menu', async () => {
    const editor = new FlowEditor({ chart });
    const h = hostCore(flowchartOutlineCore, { editor }, { markup: ({ view }, host) => keep(host, [...view.items.map((i) => el('div', i.li, i.go && el('button', i.go, i.text), i.more && el('button', i.more))), ...(view.menu ? [menuEl(view.menu)] : [])]) });
    h.attach();
    h.host.querySelector<HTMLElement>('[data-flow-item-id="b"] [data-flow-more]')!.click();
    const choose = async (text: string) => {
      h.render();
      await settle();
      [...h.host.querySelectorAll<HTMLElement>('[data-flow-item]')].find((i) => i.textContent === text)!.click();
    };
    await choose('Connect');
    await choose('Pin 3 high?');
    expect(editor.chart.connections.at(-1)).toMatchObject({ from: { block: 'b', port: 'out' }, to: { block: 'a', port: 'in' } });
    h.dispose();
  });

  it('the outline does everything by key and by its menus', async () => {
    const editor = new FlowEditor({ chart });
    const h = hostCore(flowchartOutlineCore, { editor }, {
      markup: ({ view }, host) => keep(host, [
        ...view.items.map((i) => el('div', i.li, i.go ? el('button', i.go, i.text) : Object.assign(el('input', i.rename), { value: i.text }), i.more && el('button', i.more), ...i.exits.map((x) => el('button', x.bag, x.text)))),
        view.add && el('button', view.add, view.addText),
        ...(view.menu ? [menuEl(view.menu)] : []),
      ].filter((n) => !!n)),
    });
    h.attach();
    const part = (id: string, name = 'go') => h.host.querySelector<HTMLElement>(`[data-flow-item-id="${id}"] [data-flow-${name}]`)!;
    const key = (id: string, name: string, init: KeyboardEventInit = {}) => part(id).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
    const show = async () => { h.render(); await settle(); };
    const choose = async (label: string) => { await show(); [...h.host.querySelectorAll<HTMLElement>('[data-flow-item]')].find((i) => i.textContent === label)!.click(); await show(); };
    const m = editor.messages;

    // An exit goes to its target, with the focus.
    part('a', 'exit').click();
    await show();
    expect([editor.snapshot.focus, document.activeElement]).toEqual(['b', part('b')]);
    // Alt with an arrow changes the order, and the focus stays on the item.
    key('b', 'ArrowUp', { altKey: true });
    await show();
    expect([editor.chart.blocks.map((b) => b.id), document.activeElement]).toEqual([['b', 'a'], part('b')]);
    // "Edit text" in the menu types in the list.
    key('b', 'F10', { shiftKey: true });
    await choose(m.editText);
    const field = document.activeElement as HTMLInputElement;
    expect(field.hasAttribute('data-flow-rename')).toBe(true);
    field.value = 'On';
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(editor.chart.blocks[0].text).toBe('On');
    await show();
    // A size, by numbers.
    part('b', 'more').click();
    await choose(m.size);
    const width = h.host.querySelector<HTMLInputElement>('[data-flow-size="width"]')!;
    width.value = '300';
    width.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(editor.chart.blocks[0].width).toBe(300);
    await show();
    // The clipboard, also when the browser refuses it.
    let held = '';
    const clipboard = { writeText: vi.fn(async (t: string) => { held = t; }), readText: vi.fn(async () => held) };
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard }));
    part('b', 'more').click();
    await choose(m.copy);
    expect(held).toContain('On');
    clipboard.writeText.mockRejectedValueOnce(new Error('no'));
    part('b', 'more').click();
    await choose(m.copy);
    expect(editor.snapshot.notice).toBe(m.copyByKey);
    part('b', 'more').click();
    await choose(m.cut);
    expect(editor.chart.blocks.map((b) => b.id)).toEqual(['a']);
    vi.unstubAllGlobals();
    // A group has its own menu, and "Add a block" the kinds.
    const g = editor.group('Both', ['a'])!;
    await show();
    part(g, 'more').click();
    await choose(m.editText);
    const label = document.activeElement as HTMLInputElement;
    label.value = 'One';
    label.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(editor.chart.groups![0].label).toBe('One');
    await show();
    h.host.querySelector<HTMLElement>('[data-flow-outline-add]')!.click();
    await choose('Process');
    expect(editor.chart.blocks).toHaveLength(2);
    h.dispose();
  });
});

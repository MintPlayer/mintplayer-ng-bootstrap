import { layeredLayout } from '@mintplayer/ui-core/flowchart-layout';
import { View } from '@mintplayer/ui-core/pan-zoom';
import { keep, markup } from '../../_conformance/flowchart-dom';
import { el, hostCore } from '../../_conformance/host-core';
import { FlowEditor, type FlowEditorOptions } from './editor';
import { flowchartCore, type FlowchartInputs } from './flowchart.core';
import { flowchartMinimapCore, flowchartPaletteCore } from './flowchart-parts.core';
import type { FlowChart } from './types';

/**
 * What the pointer does. jsdom has no layout, so the surface gets a size of 800 × 600 at 0, 0, and the view is put at 100 %
 * without an offset: client px are chart px.
 */
const block = (id: string, x: number, y: number, more = {}) => ({ id, kind: 'process', x, y, width: 160, height: 60, text: id.toUpperCase(), ...more });
const line = (id: string, from: string, to: string, port = 'out') => ({ id, from: { block: from, port }, to: { block: to, port: 'in' } });
const chart: FlowChart = {
  version: 1,
  blocks: [block('a', 100, 0), block('b', 100, 160), block('c', 100, 320), block('d', 400, 160, { kind: 'decision', width: 180, height: 100 })],
  connections: [line('c1', 'a', 'b'), line('c2', 'b', 'c')],
};

const proto = HTMLElement.prototype;
const stubs: Record<string, PropertyDescriptor> = {
  clientWidth: { configurable: true, get: () => 800 },
  clientHeight: { configurable: true, get: () => 600 },
  setPointerCapture: { configurable: true, value: () => undefined },
  getBoundingClientRect: { configurable: true, value: () => new DOMRect(0, 0, 800, 600) },
};
const before = Object.keys(stubs).map((name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const);
beforeAll(() => {
  globalThis.DOMRect ??= class { constructor(public x: number, public y: number, public width: number, public height: number) {} get left() { return this.x; } get top() { return this.y; } get right() { return this.x + this.width; } get bottom() { return this.y + this.height; } } as never;
  Object.defineProperties(proto, stubs);
});
afterAll(() => before.forEach(([name, old]) => (old ? Object.defineProperty(proto, name, old) : Reflect.deleteProperty(proto, name))));
/** An unfinished drag listens for Escape on the document, so a chart must not outlive its test. */
let opened: (() => void)[] = [];
afterEach(() => {
  opened.forEach((close) => close());
  opened = [];
  vi.useRealTimers();
  document.body.replaceChildren();
});

function open(options: FlowEditorOptions = {}, more: Partial<FlowchartInputs> = {}) {
  const editor = new FlowEditor({ chart, ...options });
  const h = hostCore(flowchartCore, { chart: null, editor, kinds: null, layout: null, viewOnly: false, messages: {}, wheel: 'focus', controls: true, ...more }, { markup });
  h.attach();
  opened.push(() => h.detach());
  editor.setView(new View(0, 0, 1));
  h.render();
  const surface = h.host.querySelector<HTMLElement>('.flow-surface')!;
  const send = (type: string, x: number, y: number, init: PointerEventInit = {}, target: Element = surface) => {
    const event = new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  };
  const drag = (x: number, y: number, dx: number, dy: number, init: PointerEventInit = {}, target?: Element) => {
    send('pointerdown', x, y, init, target);
    send('pointermove', x + dx, y + dy, init);
    send('pointerup', x + dx, y + dy, init);
    h.render();
  };
  const tap = (x: number, y: number, init: PointerEventInit = {}) => {
    send('pointerdown', x, y, init);
    send('pointerup', x, y, init);
    h.render();
  };
  const at = (id: string) => { const b = editor.chart.blocks.find((i) => i.id === id)!; return [b.x, b.y]; };
  const query = (selector: string) => h.host.querySelector<HTMLElement>(selector);
  const press = (name: string) => { query(`[data-flow-command="${name}"]`)!.click(); h.render(); };
  const item = (text: string) => { [...h.host.querySelectorAll<HTMLElement>('[data-flow-item]')].find((i) => i.textContent === text)!.click(); h.render(); };
  return { ...h, h, editor, surface, send, drag, tap, at, query, press, item };
}
const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
const touch = { pointerType: 'touch' };

describe('flowchart: dragging', () => {
  it('moves a block in steps of the grid, as one undo step', () => {
    const s = open();
    s.drag(120, 20, 33, 47);
    expect(s.at('a')).toEqual([130, 50]);
    s.editor.undo();
    expect(s.editor.chart).toEqual(chart);
  });

  it('shows the drag in the DOM, and only there; Escape puts it back', async () => {
    const s = open();
    const a = s.query('[data-flow-id="a"]')!;
    const path = () => s.query('[data-flow-line="c1"] .flow-path')!.getAttribute('d');
    const d = path();
    s.send('pointerdown', 120, 20);
    s.send('pointermove', 320, 20);
    await frame();
    expect(a.style.transform).toContain('300px');
    expect(path()).not.toBe(d);
    expect(s.at('a')).toEqual([100, 0]);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(a.style.transform).toContain('100px');
    expect(path()).toBe(d);
    s.send('pointerup', 320, 20);
    expect(s.editor.chart).toEqual(chart);
  });

  it('puts the drag back when it is cancelled, refused, or its component goes', async () => {
    const s = open({ canChange: () => 'Not now.' });
    const a = s.query('[data-flow-id="a"]')!;
    const begin = async () => { s.send('pointerdown', 120, 20); s.send('pointermove', 320, 20); await frame(); };
    await begin();
    s.send('pointerup', 320, 20);
    expect([a.style.transform.includes('100px'), s.editor.snapshot.notice]).toEqual([true, 'Not now.']);
    for (const name of ['pointercancel', 'lostpointercapture']) {
      await begin();
      expect(a.style.transform).toContain('300px');
      s.send(name, 320, 20);
      expect(a.style.transform).toContain('100px');
    }
    await begin();
    s.detach();
    expect(a.style.transform).toContain('100px');
  });

  it('moves everything that is selected, and a group by its heading', () => {
    const s = open();
    s.editor.select({ blocks: ['a', 'd'] });
    s.drag(120, 20, 0, 40);
    expect([s.at('a'), s.at('d')]).toEqual([[100, 40], [400, 200]]);
    s.editor.undo();
    s.editor.group('Both', ['b', 'c']);
    s.render();
    s.drag(90, 130, 200, 0, {}, s.query('.flow-frame-head')!);
    expect([s.at('a'), s.at('b'), s.at('c')]).toEqual([[100, 0], [300, 160], [300, 320]]);
  });

  it('drops a loose block into a connection', async () => {
    const s = open();
    s.editor.add('process', { x: 480, y: 400 });
    s.render();
    const id = s.editor.chart.blocks.at(-1)!.id;
    const [x, y] = s.at(id);
    s.send('pointerdown', x + 20, y + 20);
    s.send('pointermove', 120, 100);
    await frame();
    expect(s.query('[data-onto]')).not.toBeNull();
    s.send('pointerup', 120, 100);
    expect(s.query('[data-onto]')).toBeNull();
    expect(s.editor.chart.connections.filter((c) => c.from.block === id || c.to.block === id)).toHaveLength(2);
  });

  it('resizes by a corner, from the opposite one, and with Shift in proportion', () => {
    const s = open();
    const size = (id: string) => { const b = s.editor.chart.blocks.find((i) => i.id === id)!; return [b.x, b.y, b.width, b.height]; };
    s.editor.select({ blocks: ['a'] });
    s.render();
    s.drag(260, 60, 40, 20, {}, s.query('[data-flow-grip="se"]')!);
    expect(size('a')).toEqual([100, 0, 200, 80]);
    s.drag(100, 0, 100, 20, {}, s.query('[data-flow-grip="nw"]')!);
    expect(size('a')).toEqual([200, 20, 100, 60]);
    s.drag(300, 80, 100, 0, { shiftKey: true }, s.query('[data-flow-grip="se"]')!);
    expect(size('a')).toEqual([200, 20, 200, 120]);
  });

  it('bends a line, moves the bend, and moves an end to another block', () => {
    const s = open();
    s.drag(180, 110, 60, 0);
    expect(s.editor.chart.connections[0].waypoints).toEqual([{ x: 240, y: 110 }]);
    s.drag(240, 110, 40, 0, {}, s.query('[data-flow-grip="bend:0"]')!);
    expect(s.editor.chart.connections[0].waypoints).toEqual([{ x: 280, y: 110 }]);
    s.editor.select({ connections: ['c2'] });
    s.render();
    s.drag(180, 320, 310, -110, {}, s.query('[data-flow-grip="to"]')!);
    expect(s.editor.chart.connections[1].to).toEqual({ block: 'd', port: 'in' });
  });

  it('draws a connection from a port, either way round', async () => {
    const s = open();
    s.send('pointerdown', 490, 260);
    s.send('pointermove', 200, 340);
    await frame();
    expect([s.query('.flow-draft')!.getAttribute('d'), s.query('.flow-target')!.getAttribute('d')].every(Boolean)).toBe(true);
    s.send('pointerup', 200, 340);
    expect(s.editor.chart.connections.at(-1)).toMatchObject({ from: { block: 'd', port: 'yes' }, to: { block: 'c' }, label: 'yes' });
    expect(s.query('.flow-draft')!.getAttribute('d')).toBe('');
    // Backwards, from the entry of D: to C, whose exit is free, and to B, whose exit is taken.
    s.drag(490, 160, -310, 210);
    expect(s.editor.chart.connections.at(-1)).toMatchObject({ from: { block: 'c', port: 'out' }, to: { block: 'd', port: 'in' } });
    s.drag(490, 160, -310, 60);
    expect(s.editor.snapshot.notice).toBe(s.editor.messages.refused.limit);
  });

  it('asks which block to add when a connection ends on nothing', () => {
    const s = open();
    s.drag(490, 260, 150, 200);
    expect(s.state().menu!.title).toBe(s.editor.messages.add);
    s.item('Process');
    expect(s.editor.chart.connections.at(-1)!.from).toEqual({ block: 'd', port: 'yes' });
    expect(s.editor.chart.blocks).toHaveLength(5);
  });

  it('selects with a rubber band, adds to the selection, and ignores it after Escape', async () => {
    const s = open();
    s.drag(50, 150, 250, 250, { shiftKey: true });
    expect(s.editor.snapshot.selection).toEqual({ blocks: ['b', 'c'], connections: ['c2'] });
    s.press('several');
    s.drag(390, 150, 200, 120);
    expect([...s.editor.snapshot.selection.blocks].sort()).toEqual(['b', 'c', 'd']);
    s.send('pointerdown', 20, 20);
    s.send('pointermove', 90, 90);
    await frame();
    expect(s.query('.flow-rubber')!.getAttribute('d')).toContain('M 20 20');
  });

  it('pans on the background and with the middle button', () => {
    const s = open();
    s.drag(700, 500, -50, 20);
    expect(s.editor.snapshot.view).toMatchObject({ x: -50, y: 20 });
    s.drag(120, 60, 50, -20, { button: 1 });
    expect(s.editor.snapshot.view).toMatchObject({ x: 0, y: 0 });
    expect(s.editor.chart).toEqual(chart);
  });

  it('only pans when the chart is read-only', () => {
    const s = open({ readonly: true });
    s.drag(120, 20, 40, 0);
    expect([s.editor.snapshot.view.x, s.editor.chart]).toEqual([40, chart]);
  });
});

describe('flowchart: by taps', () => {
  it('selects a block, adds to it with Ctrl, a line, and nothing', () => {
    const s = open();
    s.tap(120, 20);
    s.tap(120, 180, { ctrlKey: true });
    expect(s.editor.snapshot.selection.blocks).toEqual(['a', 'b']);
    s.tap(180, 110);
    expect(s.editor.snapshot.selection).toEqual({ blocks: [], connections: ['c1'] });
    expect(s.events('selectChange')).toHaveLength(3);
    s.tap(700, 500);
    expect(s.editor.snapshot.selection.connections).toEqual([]);
  });

  it('connects: a tap on the port of a selected block, and one on the target', () => {
    const s = open();
    s.tap(490, 260);
    expect(s.editor.snapshot.selection.blocks).toEqual(['d']);
    s.tap(490, 260);
    expect(s.editor.snapshot.mode.type).toBe('connect');
    s.tap(120, 340);
    expect(s.editor.chart.connections.at(-1)).toMatchObject({ from: { block: 'd', port: 'yes' }, to: { block: 'c', port: 'in' } });
    s.editor.setMode({ type: 'connect', from: { block: 'd', port: 'no' }, target: null });
    s.tap(700, 500);
    expect(s.editor.snapshot.mode.type).toBe('idle');
  });

  it('places a kind, on nothing or in a line; moves; and adds a bend', () => {
    const s = open();
    s.editor.setMode({ type: 'place', kind: 'document' });
    s.tap(600, 450);
    expect(s.editor.chart.blocks.at(-1)!.kind).toBe('document');
    s.editor.setMode({ type: 'place', kind: 'data' });
    s.tap(180, 110);
    expect(s.editor.chart.connections).toHaveLength(3);
    s.editor.undo();
    s.editor.setMode({ type: 'move', ids: ['d'] });
    s.tap(600, 100);
    expect(s.at('d')).toEqual([510, 50]);
    s.editor.setMode({ type: 'bend', connection: 'c2' });
    s.tap(300, 270);
    expect(s.editor.chart.connections.find((c) => c.id === 'c2')!.waypoints).toEqual([{ x: 300, y: 270 }]);
  });

  it('a finger pans over a block that is not selected, and drags one that is', () => {
    const s = open();
    s.drag(120, 20, 40, 0, touch);
    expect([s.at('a'), s.editor.snapshot.view.x]).toEqual([[100, 0], 40]);
    s.tap(160, 20, touch);
    s.drag(160, 20, 40, 0, touch);
    expect(s.at('a')).toEqual([140, 0]);
  });

  it('a pinch zooms round the fingers and ends the drag', () => {
    const s = open();
    s.send('pointerdown', 300, 300, touch);
    s.send('pointerdown', 400, 300, { ...touch, pointerId: 2 });
    s.send('pointermove', 500, 300, { ...touch, pointerId: 2 });
    s.send('pointerup', 500, 300, { ...touch, pointerId: 2 });
    s.send('pointerup', 300, 300, touch);
    s.detach();
    expect(s.editor.snapshot.view.zoom).toBe(2);
    expect(s.editor.chart).toEqual(chart);
  });

  it('a long press opens the menu, and the release leaves it open', () => {
    vi.useFakeTimers();
    const s = open();
    s.send('pointerdown', 120, 20, touch);
    vi.advanceTimersByTime(500);
    expect(s.state().menu!.title).toBe('A');
    const end = new Event('touchend', { bubbles: true, cancelable: true });
    s.surface.dispatchEvent(end);
    expect(end.defaultPrevented).toBe(true);
    s.send('contextmenu', 120, 20, { button: 2 });
    expect(s.state().menu!.title).toBe('A');
  });
});

describe('flowchart: wheel, menus and buttons', () => {
  const wheel = (s: ReturnType<typeof open>, init: WheelEventInit) => {
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: 0, clientY: 0, ...init });
    s.surface.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('a plain wheel is the page\'s until the chart has the focus; with Ctrl it zooms', () => {
    vi.useFakeTimers();
    const s = open();
    expect(wheel(s, { deltaY: 50 })).toBe(false);
    s.query('[data-flow-id="a"]')!.focus();
    expect(wheel(s, { deltaY: 50 })).toBe(true);
    wheel(s, { deltaY: 30, shiftKey: true });
    vi.advanceTimersByTime(200);
    expect(s.editor.snapshot.view).toMatchObject({ x: -30, y: -50, zoom: 1 });
    expect(wheel(s, { deltaY: -100, ctrlKey: true })).toBe(true);
    vi.advanceTimersByTime(200);
    expect(s.editor.snapshot.view.zoom).toBeGreaterThan(1);
  });

  it('opens a menu for what is under the mouse', () => {
    const s = open();
    s.editor.group('Both', ['b', 'c']);
    s.render();
    const title = (x: number, y: number, target?: Element) => { s.send('contextmenu', x, y, { button: 2 }, target); return s.state().menu!.title; };
    expect(title(120, 20)).toBe('A');
    expect(title(180, 90)).toContain('A');
    expect(s.editor.snapshot.selection.connections).toEqual(['c1']);
    expect(title(90, 130, s.query('.flow-frame-head')!)).toContain('Both');
    expect(title(700, 500)).toBe(s.editor.messages.more);
    expect(s.editor.snapshot.selection).toEqual({ blocks: [], connections: [] });
  });

  it('sets a size by numbers, from the menu', () => {
    const s = open();
    s.send('contextmenu', 120, 20, { button: 2 });
    s.render();
    s.item(s.state().menu!.items.find((i) => i.id === 'size')!.label);
    const field = s.query('[data-flow-size="width"]') as HTMLInputElement;
    field.value = '240';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(s.editor.chart.blocks[0].width).toBe(240);
  });

  it('goes through a menu by key', async () => {
    const s = open();
    s.send('contextmenu', 120, 20, { button: 2 });
    s.render();
    await frame();
    const key = (name: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    const items = [...s.host.querySelectorAll('[data-flow-item]')];
    expect(document.activeElement).toBe(items[0]);
    key('End');
    expect(document.activeElement).toBe(items.at(-1));
    key('ArrowDown');
    expect(document.activeElement).toBe(items[0]);
    key('d');
    expect(document.activeElement!.textContent!.toLowerCase().startsWith('d')).toBe(true);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(s.state().menu).toBeNull();
  });

  it('double click types the text of what is there, and unfolds', () => {
    const s = open();
    const double = (x: number, y: number, target: Element = s.surface) => { target.dispatchEvent(new MouseEvent('dblclick', { clientX: x, clientY: y, bubbles: true })); const e = s.editor.snapshot.editing; s.editor.stopEditing(); return e; };
    expect(double(120, 20)).toEqual({ of: 'block', id: 'a' });
    expect(double(180, 110)).toEqual({ of: 'connection', id: 'c1' });
    const g = s.editor.group('Both', ['b', 'c'])!;
    s.render();
    expect(double(90, 130, s.query('.flow-frame-head')!)).toEqual({ of: 'group', id: g });
    s.query('[data-flow-fold]')!.click();
    expect(s.editor.chart.groups![0].folded).toBe(true);
    const { rect } = s.editor.node(g)!;
    double(rect.x + 30, rect.y + 20);
    expect(s.editor.chart.groups![0].folded).toBeFalsy();
  });

  it('the toolbar does what its buttons say', () => {
    const s = open({ layout: layeredLayout });
    s.press('zoom-in');
    expect(s.editor.snapshot.view.zoom).toBeCloseTo(1.25);
    s.press('zoom-out');
    s.press('fit');
    s.press('arrange');
    expect(s.editor.snapshot.canUndo).toBe(true);
    s.press('arrange');
    expect(s.editor.snapshot.notice).toBe(s.editor.messages.arranged);
    s.press('undo');
    expect(s.editor.chart).toEqual(chart);
    s.press('redo');
    s.press('undo');
    s.editor.select({ blocks: ['a'] });
    s.render();
    // Reflow stays, also with a selection (owner, 2026-12-30).
    expect(s.query('[data-flow-command="arrange"]')).not.toBeNull();
    s.press('text');
    expect(s.editor.snapshot.editing).toEqual({ of: 'block', id: 'a' });
    s.editor.stopEditing();
    s.render();
    // Its exit is taken: nothing can be added after it.
    expect(s.query('[data-flow-command="next"]')).toBeNull();
    s.editor.select({ blocks: ['c'] });
    s.render();
    s.press('next');
    expect(s.state().menu!.title).toBe(s.editor.messages.add);
    s.editor.select({ blocks: ['a'] });
    s.render();
    s.press('more');
    expect(s.state().menu!.title).toBe('A');
    s.press('remove');
    expect(s.editor.chart.blocks.map((b) => b.id)).toEqual(['b', 'c', 'd']);
  });

  it('goes into a sub-chart and back by its path', () => {
    const s = open();
    s.editor.open('a');
    s.render();
    s.query('[data-flow-level="0"]')!.click();
    expect(s.editor.snapshot.path).toEqual([]);
  });

  it('copies, cuts and pastes with the page\'s own events', () => {
    const s = open();
    s.editor.select({ blocks: ['a', 'b'] });
    let held = '';
    const clip = (type: string) => {
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clipboardData: { setData: (_: string, t: string) => { held = t; }, getData: () => held } });
      s.query('[data-flow-id="a"]')?.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(clip('copy')).toBe(true);
    clip('paste');
    expect(s.editor.chart.blocks).toHaveLength(6);
    s.editor.select({ blocks: ['b'] });
    clip('cut');
    expect(s.editor.chart.blocks.some((b) => b.id === 'b')).toBe(false);
  });

  it('copies and pastes from the menu, and says which keys to use when the browser refuses', async () => {
    const s = open();
    let held = '';
    const clipboard = { writeText: vi.fn(async (t: string) => { held = t; }), readText: vi.fn(async () => held) };
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard }));
    const choose = async (id: string) => {
      // Paste is in the menu of the background.
      const [x, y] = id === 'paste' ? [700, 500] : [120, 20];
      s.send('contextmenu', x, y, { button: 2 });
      s.render();
      s.item(s.state().menu!.items.find((i) => i.id === id)!.label);
      await frame();
    };
    await choose('copy');
    await choose('paste');
    expect(s.editor.chart.blocks).toHaveLength(5);
    clipboard.writeText.mockRejectedValueOnce(new Error('no'));
    await choose('copy');
    expect(s.editor.snapshot.notice).toBe(s.editor.messages.copyByKey);
    clipboard.readText.mockRejectedValueOnce(new Error('no'));
    await choose('paste');
    expect(s.editor.snapshot.notice).toBe(s.editor.messages.pasteByKey);
    vi.unstubAllGlobals();
  });

  it('keys: along the connections, add, pan, zoom, group, a bend', () => {
    const s = open();
    s.query('[data-flow-id="a"]')!.focus();
    const key = (name: string, init: KeyboardEventInit = {}) => { (s.query(`[data-flow-id="${s.editor.snapshot.focus}"]`) ?? s.surface).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })); s.render(); };
    key('n');
    key('n');
    expect(s.editor.snapshot.focus).toBe('c');
    key('p');
    expect(s.editor.snapshot.focus).toBe('b');
    key('Home');
    key('End', { shiftKey: true });
    expect([...s.editor.snapshot.selection.blocks].sort()).toEqual(['a', 'd']);
    key('g', { ctrlKey: true });
    expect(s.editor.chart.groups).toHaveLength(1);
    key('z', { ctrlKey: true });
    key('a', { ctrlKey: true });
    expect(s.editor.snapshot.selection.blocks).toHaveLength(4);
    key('d', { ctrlKey: true });
    expect(s.editor.chart.blocks).toHaveLength(8);
    key('z', { ctrlKey: true });
    s.editor.setView(new View(0, 0, 1));
    key('ArrowRight', { ctrlKey: true });
    expect(s.editor.snapshot.view.x).toBe(-60);
    key('+', { ctrlKey: true });
    expect(s.editor.snapshot.view.zoom).toBeCloseTo(1.25);
    s.editor.select({ connections: ['c1'] });
    key('ArrowRight', { altKey: true });
    expect(s.editor.chart.connections[0].waypoints).toHaveLength(1);
    s.editor.select({});
    key('+');
    expect(s.state().menu).not.toBeNull();
  });
});

describe('flowchart: by key alone', () => {
  const keyed = (options: FlowEditorOptions = {}) => {
    const s = open(options);
    const key = (name: string, init: KeyboardEventInit = {}, target?: Element) => {
      const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
      (target ?? s.query(`.flow-block[data-flow-id="${s.editor.snapshot.focus}"]`) ?? s.surface).dispatchEvent(event);
      s.render();
      return event.defaultPrevented;
    };
    const on = (id: string) => { s.editor.select({}); s.editor.focusOn(id); s.render(); };
    return { ...s, key, on };
  };

  it('connects: C, an arrow to the target, Enter; Escape stops', () => {
    const s = keyed({ chart: { version: 1, blocks: chart.blocks, connections: [] } });
    s.on('a');
    s.key('c');
    s.editor.setMode({ type: 'connect', from: { block: 'a', port: 'out' }, target: null });
    s.key('ArrowDown');
    const target = s.editor.snapshot.mode.type === 'connect' ? s.editor.snapshot.mode.target! : null;
    expect(target).not.toBeNull();
    s.key('ArrowDown');
    s.key('ArrowUp');
    expect(s.key('x')).toBe(false);
    s.key('Enter');
    expect(s.editor.chart.connections).toMatchObject([{ from: { block: 'a', port: 'out' }, to: target }]);
    s.editor.setMode({ type: 'connect', from: { block: 'b', port: 'out' }, target: null });
    s.key('Escape');
    expect([s.editor.snapshot.mode.type, s.editor.chart.connections.length]).toEqual(['idle', 1]);
  });

  it('connects backwards from an entry', () => {
    const s = keyed({ chart: { version: 1, blocks: chart.blocks, connections: [] } });
    s.editor.setMode({ type: 'connect', from: { block: 'c', port: 'in' }, target: null });
    s.key('ArrowDown');
    s.key('Enter');
    expect(s.editor.chart.connections[0].to).toEqual({ block: 'c', port: 'in' });
    expect(s.editor.snapshot.mode.type).toBe('idle');
  });

  it('places a kind and a bend with Enter, and moves with arrows', () => {
    const s = keyed();
    s.editor.setMode({ type: 'place', kind: 'document' });
    s.key('Enter');
    expect(s.editor.chart.blocks.at(-1)!.kind).toBe('document');
    s.editor.setMode({ type: 'bend', connection: 'c1' });
    s.key('Enter');
    expect(s.editor.chart.connections[0].waypoints).toHaveLength(1);
    s.on('d');
    s.editor.setMode({ type: 'move', ids: ['d'] });
    s.key('ArrowRight');
    s.key('ArrowDown', { shiftKey: true });
    s.key('Enter');
    expect([s.at('d'), s.editor.snapshot.mode.type]).toEqual([[410, 210], 'idle']);
  });

  it('types a text: Enter keeps it, Escape does not', async () => {
    const s = keyed();
    const type = async (text: string, end: string) => {
      s.render();
      const field = s.query('.flow-editing') as HTMLTextAreaElement;
      await frame();
      expect(document.activeElement).toBe(field);
      field.value = text;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      s.key(end, {}, field);
    };
    s.on('a');
    s.key('Enter');
    await type('Start', 'Enter');
    expect(s.editor.chart.blocks[0].text).toBe('Start');
    s.key('F2');
    await type('Other', 'Escape');
    expect(s.editor.chart.blocks[0].text).toBe('Start');
    s.editor.select({ connections: ['c1'] });
    s.key('Enter');
    await type('then', 'Enter');
    expect(s.editor.chart.connections[0].label).toBe('then');
    const g = s.editor.group('Both', ['b', 'c'])!;
    s.editor.edit('group', g);
    await type('Pair', 'Enter');
    expect(s.editor.chart.groups![0].label).toBe('Pair');
  });

  it('selects, deletes, opens menus, and leaves the other keys to the page', () => {
    const s = keyed();
    s.on('b');
    s.key(' ');
    expect(s.editor.snapshot.selection.blocks).toEqual(['b']);
    expect(s.key('Escape')).toBe(true);
    expect(s.key('Escape')).toBe(false);
    expect([s.key('x'), s.key('F10'), s.key('q', { ctrlKey: true }), s.key('q', { altKey: true })]).toEqual([false, false, false, false]);
    s.key('F10', { shiftKey: true });
    expect(s.state().menu!.title).toBe('B');
    s.h.api!.setState({ menu: null });
    s.key('ContextMenu');
    expect(s.state().menu!.title).toBe('B');
    s.h.api!.setState({ menu: null });
    s.on('b');
    s.key('Delete');
    expect(s.editor.chart.blocks.map((b) => b.id)).toEqual(['a', 'c', 'd']);
    s.key('z', { ctrlKey: true });
    s.key('y', { ctrlKey: true });
    expect(s.editor.chart.blocks).toHaveLength(3);
    s.key('z', { ctrlKey: true });
    s.key('z', { ctrlKey: true, shiftKey: true });
    expect(s.editor.chart.blocks).toHaveLength(3);
    s.key('-', { ctrlKey: true });
    expect(s.editor.snapshot.view.zoom).toBeLessThan(1);
    s.key('0', { ctrlKey: true });
    expect(s.key('Insert')).toBe(true);
    expect(s.state().menu!.title).toBe(s.editor.messages.add);
  });

  it('asks which way to go where the chart branches', () => {
    const s = keyed({ chart: { ...chart, connections: [line('y', 'd', 'a', 'yes'), line('n', 'd', 'c', 'no')] } });
    s.on('d');
    s.key('n');
    expect(s.state().menu!.items).toHaveLength(2);
    s.item(s.state().menu!.items[1].label);
    expect(s.editor.snapshot.focus).toBe('c');
  });

  it('a read-only chart opens its sub-charts, and changes nothing', () => {
    const s = keyed({ readonly: true, chart: { ...chart, blocks: [block('a', 100, 0, { chart }), ...chart.blocks.slice(1)] } });
    s.on('b');
    expect([s.key('Enter'), s.key('c'), s.key('+'), s.key('Delete'), s.key('ArrowDown', { altKey: true })]).toEqual([false, false, false, false, false]);
    s.on('a');
    s.key('Enter');
    expect(s.editor.snapshot.path).toEqual(['a']);
  });

  it('the toolbar is one tab stop with arrows', () => {
    const s = keyed();
    const [first, second] = s.host.querySelectorAll<HTMLElement>('.flow-toolbar button');
    first.focus();
    s.key('ArrowRight', {}, first);
    expect(document.activeElement).toBe(second);
  });

  it('"+" beside a block adds after it, and the toolbar connects', () => {
    const s = keyed();
    s.editor.select({ blocks: ['c'] });
    s.render();
    s.query('[data-flow-add]')!.click();
    s.render();
    s.item('Process');
    expect(s.editor.chart.connections.at(-1)!.from.block).toBe('c');
    // The new block's text is being typed.
    s.editor.stopEditing();
    s.editor.select({ blocks: ['d'] });
    s.render();
    s.press('connect');
    expect(s.state().menu!.title).toBe(s.editor.messages.connect);
    s.editor.setMode({ type: 'connect', from: { block: 'd', port: 'yes' }, target: null });
    s.h.api!.setState({ menu: null });
    s.render();
    s.press('cancel');
    expect(s.editor.snapshot.mode.type).toBe('idle');
  });
});

describe('flowchart: the palette and the minimap', () => {
  it('a kind that is dragged lands under the pointer, with a ghost on the way; Escape drops nothing', () => {
    const s = open();
    const p = hostCore(flowchartPaletteCore, { editor: s.editor }, { id: 'palette', markup: ({ view }, host) => keep(host, view.kinds.map((k) => el('button', k.bag, k.label))) });
    p.attach();
    const button = p.host.querySelector<HTMLElement>('[data-flow-kind="document"]')!;
    const go = (type: string, x: number, y: number) => s.send(type, x, y, {}, button);
    go('pointerdown', 5, 5);
    go('pointermove', 600, 450);
    expect(s.query('.flow-ghost')!.getAttribute('d')).not.toBe('');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect([s.query('.flow-ghost')!.getAttribute('d'), s.editor.chart.blocks.length]).toEqual(['', 4]);
    go('pointerdown', 5, 5);
    go('pointermove', 600, 450);
    go('pointerup', 600, 450);
    button.click();
    expect([s.editor.chart.blocks.length, s.editor.chart.blocks.at(-1)!.kind, s.editor.snapshot.mode.type]).toEqual([5, 'document', 'idle']);
    go('pointerdown', 5, 5);
    go('pointermove', 180, 110);
    go('pointerup', 180, 110);
    expect(s.editor.chart.connections).toHaveLength(3);
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(document.activeElement).not.toBe(button);
    s.editor.setMode({ type: 'place', kind: 'document' });
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(s.editor.snapshot.mode.type).toBe('idle');
    p.dispose();
  });

  it('a press in the minimap brings that place to the middle', () => {
    const s = open();
    const NS = 'http://www.w3.org/2000/svg';
    const m = hostCore(flowchartMinimapCore, { editor: s.editor }, { id: 'map', markup: () => {
      const svg = Object.assign(document.createElementNS(NS, 'svg'), { getScreenCTM: () => ({ inverse: () => ({}) }) });
      svg.setAttribute('class', 'flow-map');
      const w = document.createElementNS(NS, 'rect');
      w.setAttribute('class', 'flow-map-window');
      svg.append(w);
      return svg;
    } });
    m.attach();
    vi.stubGlobal('DOMPoint', class { constructor(public x: number, public y: number) {} matrixTransform() { return this; } });
    s.send('pointerdown', 500, 400, {}, m.host);
    expect(s.editor.snapshot.view).toMatchObject({ x: -100, y: -100 });
    s.send('pointermove', 400, 300, {}, m.host);
    s.send('pointerup', 400, 300, {}, m.host);
    s.send('pointermove', 0, 0, {}, m.host);
    expect(s.editor.snapshot.view).toMatchObject({ x: 0, y: 0 });
    s.editor.showView(new View(-20, 0, 1));
    expect(m.host.querySelector('.flow-map-window')!.getAttribute('x')).toBe('20');
    vi.unstubAllGlobals();
    m.dispose();
  });
});

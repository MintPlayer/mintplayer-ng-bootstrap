import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectedSortableLists, SortableList, type SortableListOptions } from './sortable-list';
import type { SortableMove } from './types';

/**
 * #483 D2/D3, M1: the engine in jsdom. jsdom has no layout and no elementFromPoint, so the pointer
 * cases stub both; the keyboard cases need neither.
 */

interface Fixture {
  container: HTMLUListElement;
  items: string[];
  moves: SortableMove[];
  list: SortableList;
}

const made: SortableList[] = [];

function mount(items: string[], options: Partial<SortableListOptions> & { label?: () => string } = {}, parent: HTMLElement = document.body): Fixture {
  const container = document.createElement('ul');
  container.setAttribute('data-sortable', '');
  container.setAttribute('aria-label', options.label?.() ?? 'List');
  items.forEach((name) => {
    const li = document.createElement('li');
    li.setAttribute('data-sortable-item', '');
    const button = document.createElement('button');
    button.setAttribute('data-sortable-handle', '');
    button.textContent = name;
    li.append(button);
    container.append(li);
  });
  parent.append(container);
  const moves: SortableMove[] = [];
  const list = new SortableList(container, {
    list: () => items,
    item: (_element, index) => items[index],
    move: (move) => moves.push(move),
    ...options,
  });
  made.push(list);
  return { container, items, moves, list };
}

const button = (f: Fixture, index: number) => f.container.querySelectorAll<HTMLButtonElement>(':scope > li > button')[index];

function press(target: HTMLElement, key: string, mods: KeyboardEventInit = {}): KeyboardEvent {
  target.focus();
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mods });
  target.dispatchEvent(event);
  return event;
}

/** What the page announcer says once its timers ran. */
function spoken(): string {
  vi.advanceTimersByTime(150);
  return document.querySelector('[data-mp-page-announcer="polite"]')?.textContent ?? '';
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  made.splice(0).map((list) => list.destroy());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('SortableList: Alt chords', () => {
  it('moves an item one place with Alt+Arrow and reports the final index', () => {
    const f = mount(['a', 'b', 'c']);
    const event = press(button(f, 0), 'ArrowDown', { altKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(f.moves).toEqual([{ item: 'a', from: { list: f.items, index: 0 }, to: { list: f.items, index: 1 } }]);
    expect(spoken()).toBe('a moved to position 2 of 3 in List.');
  });

  it('goes to the ends with Alt+Home and Alt+End', () => {
    const f = mount(['a', 'b', 'c']);
    press(button(f, 0), 'End', { altKey: true });
    press(button(f, 2), 'Home', { altKey: true });
    expect(f.moves.map((m) => [m.item, m.to.index])).toEqual([['a', 2], ['c', 0]]);
  });

  it('keeps the key from the browser at an end, and says where the item is (Q17)', () => {
    const f = mount(['a', 'b']);
    const event = press(button(f, 0), 'ArrowUp', { altKey: true });
    expect(f.moves).toEqual([]);
    expect(event.defaultPrevented).toBe(true);
    expect(spoken()).toBe('a, position 1 of 2 in List.');
  });

  it('leaves the keys of a disabled list, and chords off its axis, to the browser', () => {
    const off = mount(['a', 'b'], { disabled: () => true });
    expect(press(button(off, 0), 'ArrowDown', { altKey: true }).defaultPrevented).toBe(false);
    const vertical = mount(['a', 'b'], { orientation: () => 'vertical' });
    expect(press(button(vertical, 0), 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);
  });

  it('moves to the end of the previous connected list and the start of the next, in document order', () => {
    const first = mount(['a', 'b'], { connect: () => 'k', label: () => 'First' });
    const second = mount(['c'], { connect: () => 'k', label: () => 'Second' });
    expect(connectedSortableLists('k')).toEqual([first.list, second.list]);
    press(button(first, 1), 'PageDown', { altKey: true });
    expect(second.moves).toEqual([{ item: 'b', from: { list: first.items, index: 1 }, to: { list: second.items, index: 0 } }]);
    expect(first.moves).toEqual([]);
    press(button(second, 0), 'PageUp', { altKey: true });
    expect(first.moves).toEqual([{ item: 'c', from: { list: second.items, index: 0 }, to: { list: first.items, index: 2 } }]);
    expect(spoken()).toBe('c moved to position 3 of 3 in First.');
  });

  it('gives focus to the moved item when the re-render replaces the whole list', async () => {
    const before = mount(['x'], { connect: () => 'k' });
    const old = mount(['a', 'b'], { connect: () => 'k' });
    press(button(old, 0), 'ArrowDown', { altKey: true });
    // A consumer whose list is a new object draws a new list: the old one goes, with the focus.
    old.list.destroy();
    old.container.remove();
    const fresh = mount(['b', 'a'], { connect: () => 'k' });
    expect(connectedSortableLists('k')).toEqual([before.list, fresh.list]);
    await vi.advanceTimersByTimeAsync(50);
    expect(document.activeElement).toBe(button(fresh, 1));
  });

  it('waits for every replaced list before it looks for the moved item, with a list after the target', async () => {
    const source = mount(['a', 'b'], { connect: () => 'k' });
    const target = mount(['c'], { connect: () => 'k' });
    const other = mount(['d', 'e'], { connect: () => 'k' });
    press(button(source, 1), 'PageDown', { altKey: true });
    expect(target.moves).toHaveLength(1);
    // Both lists of the move are new objects, and their engines attach one after the other (#485).
    [source, target].map((f) => (f.list.destroy(), f.container.remove()));
    await vi.advanceTimersByTimeAsync(50);
    expect(document.activeElement).toBe(document.body);
    const front = document.createElement('div');
    document.body.prepend(front);
    mount(['a'], { connect: () => 'k' }, front);
    await vi.advanceTimersByTimeAsync(50);
    expect(other.container.contains(document.activeElement)).toBe(false);
    const fresh = mount(['b', 'c'], { connect: () => 'k' }, front);
    await vi.advanceTimersByTimeAsync(50);
    expect(document.activeElement).toBe(button(fresh, 0));
  });

  it('gives focus to the moved item, not to one in the list it carries along (#509)', async () => {
    const source = mount(['a', 'b'], { connect: () => 'k' });
    const carried = mount(['x', 'y'], { connect: () => 'k', disabled: () => true }, source.container.children[0] as HTMLElement);
    const target = mount(['c'], { connect: () => 'k' });
    press(button(source, 0), 'PageDown', { altKey: true });
    expect(target.moves.map((m) => m.item)).toEqual(['a']);
    [carried, source, target].map((f) => (f.list.destroy(), f.container.remove()));
    mount(['b'], { connect: () => 'k' });
    const fresh = mount(['a', 'c'], { connect: () => 'k' });
    mount(['x', 'y'], { connect: () => 'k' }, fresh.container.children[0] as HTMLElement);
    await vi.advanceTimersByTimeAsync(50);
    expect(document.activeElement).toBe(button(fresh, 0));
  });

  it('skips a connected list that is not displayed, such as one in a background tab', () => {
    const first = mount(['a', 'b'], { connect: () => 'k' });
    const tab = document.body.appendChild(document.createElement('div'));
    tab.hidden = true;
    const hidden = mount(['x'], { connect: () => 'k' }, tab);
    const last = mount(['c'], { connect: () => 'k' });
    // "Move to…" still lists it: only the keys skip it.
    expect(connectedSortableLists('k')).toEqual([first.list, hidden.list, last.list]);

    press(button(first, 1), 'PageDown', { altKey: true });
    expect(last.moves).toEqual([{ item: 'b', from: { list: first.items, index: 1 }, to: { list: last.items, index: 0 } }]);

    // Picked up, an arrow past the end skips it too.
    press(button(first, 1), ' ');
    press(button(first, 1), 'ArrowDown');
    press(button(first, 1), 'Enter');
    expect(last.moves).toHaveLength(2);
    expect(hidden.moves).toEqual([]);
  });

  it('says where the item is when the only other list is not displayed', () => {
    const first = mount(['a', 'b'], { connect: () => 'k' });
    const tab = document.body.appendChild(document.createElement('div'));
    tab.hidden = true;
    const hidden = mount(['x'], { connect: () => 'k' }, tab);
    expect(press(button(first, 1), 'PageDown', { altKey: true }).defaultPrevented).toBe(true);
    expect(hidden.moves).toEqual([]);
    expect(spoken()).toMatch(/^b, position 2 of 2/);
    expect(document.activeElement).toBe(button(first, 1));
  });

  it('keeps an unconnected list to itself', () => {
    const first = mount(['a']);
    const second = mount(['b']);
    press(button(first, 0), 'PageDown', { altKey: true });
    expect(first.moves).toEqual([]);
    expect(second.moves).toEqual([]);
  });

  it('lets an inner list handle its own items, and the outer list its own', () => {
    const outer = mount(['g1', 'g2'], { connect: () => 'groups' });
    const inner = mount(['x', 'y'], { connect: () => 'buttons' }, outer.container.children[0] as HTMLElement);
    press(button(inner, 0), 'ArrowDown', { altKey: true });
    expect(inner.moves.map((m) => m.item)).toEqual(['x']);
    expect(outer.moves).toEqual([]);
    press(button(outer, 0), 'ArrowDown', { altKey: true });
    expect(outer.moves.map((m) => m.item)).toEqual(['g1']);
  });
});

describe('SortableList: refusing a place', () => {
  it('asks the target list canDrop and announces a refusal', () => {
    const f = mount(['a', 'b'], { canDrop: () => false });
    press(button(f, 0), 'ArrowDown', { altKey: true });
    expect(f.moves).toEqual([]);
    expect(spoken()).toBe('a cannot be moved there.');
  });

  it('keeps the item busy while confirmDrop is pending, and puts it back on false', async () => {
    let answer: (ok: boolean) => void = () => undefined;
    const f = mount(['a', 'b'], { confirmDrop: () => new Promise<boolean>((resolve) => (answer = resolve)) });
    press(button(f, 0), 'ArrowDown', { altKey: true });
    const item = f.container.children[0];
    expect(item.getAttribute('aria-busy')).toBe('true');
    // A busy item cannot move again or be picked up; the key is still the list's, and gets an answer.
    expect(press(button(f, 0), 'ArrowDown', { altKey: true }).defaultPrevented).toBe(true);
    expect(spoken()).toBe('a, position 1 of 2 in List.');
    press(button(f, 0), ' ');
    expect(item.hasAttribute('data-sortable-dragging')).toBe(false);
    answer(false);
    await vi.runAllTimersAsync();
    expect(item.hasAttribute('aria-busy')).toBe(false);
    expect(f.moves).toEqual([]);
  });

  it('reports the move once confirmDrop resolves true, and at once for a synchronous true', async () => {
    const sync = mount(['a', 'b'], { confirmDrop: () => true });
    press(button(sync, 0), 'ArrowDown', { altKey: true });
    expect(sync.moves).toHaveLength(1);
    const later = mount(['c', 'd'], { confirmDrop: () => Promise.resolve(true) });
    press(button(later, 0), 'ArrowDown', { altKey: true });
    expect(later.moves).toHaveLength(0);
    await vi.runAllTimersAsync();
    expect(later.moves).toHaveLength(1);
  });
});

describe('SortableList: pick-up mode', () => {
  it('picks up with Space on a handle, moves the target with the arrows and reports only the drop', () => {
    const f = mount(['a', 'b', 'c']);
    press(button(f, 0), ' ');
    expect(f.container.children[0].getAttribute('data-sortable-dragging')).toBe('keyboard');
    expect(spoken()).toContain('a, picked up, position 1 of 3 in List.');
    press(button(f, 0), 'ArrowDown');
    expect(spoken()).toBe('a, position 2 of 3 in List.');
    press(button(f, 0), 'ArrowDown');
    expect(f.moves).toEqual([]);
    press(button(f, 0), 'Enter');
    expect(f.moves.map((m) => m.to.index)).toEqual([2]);
    expect(f.container.children[0].hasAttribute('data-sortable-dragging')).toBe(false);
  });

  it('puts the item back on Escape and says so', () => {
    const f = mount(['a', 'b']);
    press(button(f, 0), ' ');
    press(button(f, 0), 'ArrowDown');
    press(button(f, 0), 'Escape');
    expect(f.moves).toEqual([]);
    expect(spoken()).toBe('a: move cancelled, back at position 1 of 2 in List.');
  });

  it('crosses into the next connected list past the end', () => {
    const first = mount(['a', 'b'], { connect: () => 'p' });
    const second = mount(['c'], { connect: () => 'p', label: () => 'Second' });
    press(button(first, 1), ' ');
    press(button(first, 1), 'ArrowDown');
    expect(spoken()).toBe('b, position 1 of 2 in Second.');
    press(button(first, 1), 'Enter');
    expect(second.moves.map((m) => [m.item, m.to.index])).toEqual([['b', 0]]);
  });

  it('drops the pick-up when focus leaves the item', () => {
    const f = mount(['a', 'b']);
    press(button(f, 0), ' ');
    button(f, 1).focus();
    expect(f.container.children[0].hasAttribute('data-sortable-dragging')).toBe(false);
  });
});

describe('SortableList: pointer', () => {
  const pointer = (type: string, target: EventTarget, x: number, y: number, init: PointerEventInit = {}) =>
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, ...init }));

  /** Rows 20px high, stacked from y=0; elementFromPoint answers with the list. */
  function layout(f: Fixture): void {
    [...f.container.children].forEach((li, i) => {
      li.getBoundingClientRect = () => ({ left: 0, top: i * 20, right: 100, bottom: i * 20 + 20, width: 100, height: 20, x: 0, y: i * 20, toJSON: () => null });
    });
    f.container.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 60, width: 100, height: 60, x: 0, y: 0, toJSON: () => null });
    document.elementFromPoint = () => f.container;
  }

  it('drags after 4px, shows the preview, and reports the drop', () => {
    const f = mount(['a', 'b', 'c']);
    layout(f);
    const first = f.container.children[0] as HTMLElement;
    pointer('pointerdown', first, 10, 10);
    pointer('pointermove', document, 11, 11);
    expect(first.hasAttribute('data-sortable-dragging')).toBe(false);
    pointer('pointermove', document, 10, 55);
    expect(first.getAttribute('data-sortable-dragging')).toBe('pointer');
    expect(document.querySelector('.sortable-preview .sortable-indicator')).not.toBeNull();
    pointer('pointerup', document, 10, 55);
    // Without the dragged item the others are at 20-40 and 40-60: y=55 is past both middles.
    expect(f.moves).toEqual([{ item: 'a', from: { list: f.items, index: 0 }, to: { list: f.items, index: 2 } }]);
    expect(document.querySelector('.sortable-preview')).toBeNull();
  });

  it('reports nothing for a drop where the item started', () => {
    const f = mount(['a', 'b']);
    layout(f);
    pointer('pointerdown', f.container.children[0], 10, 10);
    pointer('pointermove', document, 10, 30);
    pointer('pointermove', document, 10, 5);
    pointer('pointerup', document, 10, 5);
    expect(f.moves).toEqual([]);
  });

  it('cancels on pointercancel and on Escape, removing the preview', () => {
    const f = mount(['a', 'b']);
    layout(f);
    const first = f.container.children[0] as HTMLElement;
    pointer('pointerdown', first, 10, 10);
    pointer('pointermove', document, 10, 50);
    pointer('pointercancel', document, 10, 50);
    expect(first.hasAttribute('data-sortable-dragging')).toBe(false);
    pointer('pointerdown', first, 10, 10);
    pointer('pointermove', document, 10, 50);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    pointer('pointerup', document, 10, 50);
    expect(f.moves).toEqual([]);
    expect(document.querySelector('.sortable-preview')).toBeNull();
  });

  it('turns a touch press into a drag only after the 600 ms hold', () => {
    const f = mount(['a', 'b']);
    layout(f);
    const first = f.container.children[0] as HTMLElement;
    pointer('pointerdown', first, 10, 10, { pointerType: 'touch' });
    vi.advanceTimersByTime(599);
    expect(first.hasAttribute('data-sortable-dragging')).toBe(false);
    vi.advanceTimersByTime(2);
    expect(first.getAttribute('data-sortable-dragging')).toBe('pointer');
    pointer('pointerup', document, 10, 10, { pointerType: 'touch' });
  });

  it('never starts a drag from a text field inside an item', () => {
    const f = mount(['a', 'b']);
    layout(f);
    const input = document.createElement('input');
    f.container.children[0].append(input);
    pointer('pointerdown', input, 10, 10);
    pointer('pointermove', document, 10, 50);
    expect(f.container.children[0].hasAttribute('data-sortable-dragging')).toBe(false);
  });

  /* ----- holding a drag over something that opens (#485) ----- */

  /** A drag from the list, now over a hold target outside it; `held` collects what the target is told. */
  function dragOverTarget() {
    const f = mount(['a', 'b']);
    layout(f);
    const target = document.createElement('button');
    target.setAttribute('data-mp-drag-hold', '');
    document.body.append(target);
    const held: EventTarget[] = [];
    target.addEventListener('mp-drag-hold', (event) => held.push(event.target as EventTarget));
    pointer('pointerdown', f.container.children[0], 10, 10);
    pointer('pointermove', document, 10, 30);
    document.elementFromPoint = () => target;
    pointer('pointermove', document, 300, 10);
    return { f, target, held };
  }

  it('tells a hold target once when a drag rests on it for half a second', () => {
    const { target, held } = dragOverTarget();
    vi.advanceTimersByTime(499);
    expect(held).toEqual([]);
    // A trembling hand stays on the same target, so the clock runs on.
    pointer('pointermove', document, 301, 11);
    vi.advanceTimersByTime(2);
    expect(held).toEqual([target]);
    vi.advanceTimersByTime(2000);
    expect(held).toHaveLength(1);
    pointer('pointerup', document, 301, 11);
  });

  it('brings the focus along from a pane that went to the background and is parked after the drop', async () => {
    const pane = document.body.appendChild(document.createElement('div'));
    const source = mount(['a', 'b'], { connect: () => 'k' }, pane);
    const target = mount(['c'], { connect: () => 'k' });
    const other = mount(['d', 'e'], { connect: () => 'k' });
    [source, target, other].map(layout);
    button(source, 0).focus();
    pointer('pointerdown', source.container.children[0], 10, 10);
    pointer('pointermove', document, 10, 30);
    pane.hidden = true;
    const tab = document.body.appendChild(document.createElement('button'));
    tab.focus();
    document.elementFromPoint = () => target.container;
    pointer('pointermove', document, 10, 35);
    pointer('pointerup', document, 10, 35);
    expect(target.moves).toMatchObject([{ item: 'a', to: { index: 1 } }]);
    // The dock parks the hidden pane at the end of the page, and the target's list is a new object.
    document.body.append(pane);
    target.list.destroy();
    source.container.children[0].remove();
    const place = document.createElement('div');
    target.container.replaceWith(place);
    const fresh = mount(['c', 'a'], { connect: () => 'k' }, place);
    await vi.advanceTimersByTimeAsync(50);
    expect(document.activeElement).toBe(button(fresh, 1));
  });

  it('tells a hold target nothing when the drag moves on, ends or is cancelled first', () => {
    const moved = dragOverTarget();
    document.elementFromPoint = () => moved.f.container;
    pointer('pointermove', document, 10, 30);
    vi.advanceTimersByTime(1000);
    pointer('pointerup', document, 10, 30);
    expect(moved.held).toEqual([]);

    const dropped = dragOverTarget();
    pointer('pointerup', document, 300, 10);
    vi.advanceTimersByTime(1000);
    expect(dropped.held).toEqual([]);

    const cancelled = dragOverTarget();
    pointer('pointercancel', document, 300, 10);
    vi.advanceTimersByTime(1000);
    expect(cancelled.held).toEqual([]);
  });

  it("drags along the item's name, or the node the list gives for it", () => {
    const ghost = () => document.querySelector<HTMLElement>('.sortable-ghost')!;
    const drag = (f: Fixture) => {
      layout(f);
      document.elementFromPoint = () => f.container;
      pointer('pointerdown', f.container.children[0], 10, 10);
      pointer('pointermove', document, 10, 30);
    };
    drag(mount(['a', 'b']));
    expect(ghost().textContent).toBe('a');
    expect(ghost().hasAttribute('data-filled')).toBe(false);
    pointer('pointerup', document, 10, 30);

    drag(mount(['a', 'b'], { ghost: () => null }));
    expect(ghost().textContent).toBe('a');
    pointer('pointerup', document, 10, 30);

    const node = document.createElement('i');
    drag(mount(['a', 'b'], { ghost: () => node }));
    expect([...ghost().childNodes]).toEqual([node]);
    expect(ghost().hasAttribute('data-filled')).toBe(true);
    pointer('pointerup', document, 10, 30);
  });
});

describe('SortableList: registry', () => {
  it('leaves the registry when destroyed or reconnected elsewhere', () => {
    let key = 'r1';
    const f = mount(['a'], { connect: () => key });
    expect(connectedSortableLists('r1')).toEqual([f.list]);
    key = 'r2';
    f.list.refresh();
    expect(connectedSortableLists('r1')).toEqual([]);
    expect(connectedSortableLists('r2')).toEqual([f.list]);
    f.list.destroy();
    expect(connectedSortableLists('r2')).toEqual([]);
  });
});

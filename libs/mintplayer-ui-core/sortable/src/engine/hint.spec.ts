import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachSortableHint } from './hint';

/**
 * #483 Q18: the visible keyboard hint. jsdom has no popover and no focus modality, so `showPopover`
 * and `:focus-visible` are stood in for: `keyboard` says how focus arrived.
 */

let keyboard = true;
const open = new Set<Element>();
const disposers: (() => void)[] = [];
const proto = HTMLElement.prototype as unknown as Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers();
  keyboard = true;
  proto['showPopover'] = function (this: Element) {
    open.add(this);
  };
  proto['hidePopover'] = function (this: Element) {
    open.delete(this);
  };
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
    return selector === ':focus-visible' ? keyboard : matches.call(this, selector);
  });
});
afterEach(() => {
  disposers.splice(0).map((dispose) => dispose());
  delete proto['showPopover'];
  delete proto['hidePopover'];
  open.clear();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: Element, text = '') => {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
};

const mount = () => {
  const host = make('div', document.body);
  const first = make('button', host, 'first');
  const second = make('button', host, 'second');
  const other = make('button', host, 'not an item');
  const field = make('input', host);
  const help = make('span', host, 'Alt with an arrow key moves it.');
  const outside = make('button', document.body, 'outside');
  const dispose = attachSortableHint(host, { node: () => help, applies: (target) => target !== other });
  disposers.push(dispose);
  return { host, first, second, other, field, help, outside, dispose };
};

const press = (target: Element, key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};

describe('attachSortableHint', () => {
  it('opens when keyboard focus enters, stays while it moves inside, and closes when it leaves', () => {
    const h = mount();
    h.first.focus();
    expect(open.has(h.help)).toBe(true);
    h.second.focus();
    expect(open.has(h.help)).toBe(true);
    h.outside.focus();
    expect(open.has(h.help)).toBe(false);
  });

  it('never opens for a mouse or a finger, and a press closes it', () => {
    const h = mount();
    keyboard = false;
    h.first.focus();
    expect(open.size).toBe(0);
    keyboard = true;
    h.second.focus();
    expect(open.has(h.help)).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(open.size).toBe(0);
  });

  it('closes on Escape without passing the key on, and stays closed until focus comes back in', () => {
    const h = mount();
    h.first.focus();
    const heard = vi.fn();
    document.body.addEventListener('keydown', heard);
    expect(press(h.first, 'Escape').defaultPrevented).toBe(true);
    expect(heard).not.toHaveBeenCalled();
    expect(open.size).toBe(0);
    h.second.focus();
    expect(open.size).toBe(0);
    // Closed, the next Escape is someone else's (a dialog around the list).
    expect(press(h.second, 'Escape').defaultPrevented).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
    document.body.removeEventListener('keydown', heard);
    h.outside.focus();
    h.first.focus();
    expect(open.has(h.help)).toBe(true);
  });

  it('leaves an Escape the list already handled alone', () => {
    const h = mount();
    h.first.addEventListener('keydown', (event) => event.preventDefault());
    h.first.focus();
    press(h.first, 'Escape');
    expect(open.has(h.help)).toBe(true);
  });

  it('hides where the instructions do not hold: another control, a text field', () => {
    const h = mount();
    h.first.focus();
    h.other.focus();
    expect(open.size).toBe(0);
    h.first.focus();
    expect(open.has(h.help)).toBe(true);
    h.field.focus();
    expect(open.size).toBe(0);
  });

  it('does not flicker while a re-render drops the focus for a moment', () => {
    const h = mount();
    h.first.focus();
    h.first.blur();
    vi.advanceTimersByTime(100);
    expect(open.has(h.help)).toBe(true);
    h.second.focus();
    vi.advanceTimersByTime(1000);
    expect(open.has(h.help)).toBe(true);
    h.second.blur();
    vi.advanceTimersByTime(1000);
    expect(open.size).toBe(0);
  });

  it('shows one hint at a time, and none after its disposer', () => {
    const a = mount();
    const b = mount();
    a.first.focus();
    b.first.focus();
    expect([...open]).toEqual([b.help]);
    b.dispose();
    expect(open.size).toBe(0);
  });
});

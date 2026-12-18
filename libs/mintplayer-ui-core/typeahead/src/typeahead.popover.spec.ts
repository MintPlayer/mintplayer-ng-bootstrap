import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubPopovers } from '../../overlay/src/testing/popovers';
import { el, hostCore, patchBag } from '../../_conformance/host-core';
import { typeaheadCore, type TypeaheadInputs, type TypeaheadView } from './typeahead.core';

/**
 * The suggestions as a popover (#512): in the top layer, under the input, where no ancestor can cut them off. `render()`
 * patches the markup in place, as a front does, and only when a test asks: every front renders after the state write.
 */
const INPUTS: TypeaheadInputs = {
  provider: async (term: string) => Array.from({ length: 3 }, (_, i) => `${term}${i}`),
  debounceMs: 0,
  minLength: 1,
  disabled: false,
  itemText: null,
  itemKey: null,
  name: null,
  inputLabel: 'Search',
  loadingLabel: null,
  noResultsLabel: null,
  resultsLabel: null,
  errorText: null,
  value: '',
};

describe('the suggestions (#512)', () => {
  let open: () => Element[];
  let inputTop: number;
  let rows: number;

  const options = (view: TypeaheadView) => view.options.map((o) => el('li', o.bag, o.text));
  const mount = () => {
    const hosted = hostCore(typeaheadCore, INPUTS, {
      models: ['value'],
      markup: ({ view }, host) => {
        const list = host.querySelector<HTMLElement>('[role=listbox]');
        if (!list) return [el('input', view.input), el('ul', view.listbox, ...options(view))];
        patchBag(host.querySelector('input')!, view.input);
        list.replaceChildren(...options(view));
        patchBag(list, view.listbox);
        return undefined;
      },
    });
    hosted.attach();
    return hosted;
  };
  let ta: ReturnType<typeof mount>;
  const input = () => ta.host.querySelector('input') as HTMLInputElement;
  const list = () => ta.host.querySelector('[role=listbox]') as HTMLElement;
  const settled = () => new Promise((resolve) => setTimeout(resolve));
  const type = async (text: string) => {
    input().focus();
    input().value = text;
    input().dispatchEvent(new Event('input', { bubbles: true }));
    await settled();
  };

  beforeEach(() => {
    inputTop = 100;
    rows = 30;
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') !== 'listbox') return new DOMRect(50, inputTop, 320, 38);
      const room = parseFloat(this.style.getPropertyValue('--mp-anchored-room')) || Infinity;
      return this.hidden ? new DOMRect() : new DOMRect(0, 0, 320, Math.min(this.children.length * rows, room));
    });
    open = stubPopovers();
    ta = mount();
  });
  afterEach(() => {
    ta.dispose();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('opens in the top layer once the front shows it, under the input and as wide', async () => {
    expect(list().getAttribute('popover')).toBe('manual');
    await type('a');
    expect(ta.state().open).toBe(true);
    // The state is ahead of the render: nothing to place yet.
    expect(open()).toEqual([]);
    ta.render();
    await settled();
    expect(open()).toEqual([list()]);
    const at = (name: string) => list().style.getPropertyValue(`--mp-anchored-${name}`);
    expect([at('left'), at('top'), at('width'), at('room')]).toEqual(['50px', '140px', '320px', '452px']);
    expect(ta.state().side).toBe('below');
    // The focus and the ARIA stay on the input.
    expect(document.activeElement).toBe(input());
  });

  it('opens above an input near the bottom, and says so', async () => {
    inputTop = 520;
    await type('a');
    ta.render();
    await settled();
    expect(list().style.getPropertyValue('--mp-anchored-top')).toBe(`${520 - 2 - 3 * rows}px`);
    expect(ta.state().side).toBe('above');
  });

  it('is placed again in the render that brings more rows, not a frame later', async () => {
    inputTop = 400;
    await type('a');
    ta.render();
    await settled();
    expect(ta.state().side).toBe('below');
    rows = 80;
    const frames = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    ta.render();
    await settled();
    expect(ta.state().side).toBe('above');
    frames.mockRestore();
  });

  it('leaves the top layer with the render that hides it', async () => {
    await type('a');
    ta.render();
    await settled();
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(ta.state().open).toBe(false);
    ta.render();
    await settled();
    expect(open()).toEqual([]);
  });

  it('closes when the browser closed it: it moved in the document', async () => {
    const other = document.body.appendChild(document.createElement('section'));
    await type('a');
    ta.render();
    await settled();
    other.append(ta.host);
    window.dispatchEvent(new Event('scroll'));
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    expect(ta.state().open).toBe(false);
  });

  it('opens as it did where the browser has no popovers', async () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(90);
    inputTop = 520;
    await type('a');
    ta.render();
    await settled();
    expect(ta.state()).toMatchObject({ open: true, side: 'above' });
  });

  it('takes the popover along when the attach goes', async () => {
    await type('a');
    ta.render();
    await settled();
    ta.detach();
    expect(open()).toEqual([]);
    expect(ta.state().open).toBe(false);
  });
});

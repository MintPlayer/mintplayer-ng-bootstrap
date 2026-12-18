import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubPopovers } from '../../overlay/src/testing/popovers';
import { el, hostCore, patchBag } from '../../_conformance/host-core';
import { priorityNavCore, type PriorityNavInputs, type PriorityNavView } from './priority-nav.core';

/**
 * The More panel as a popover (#512): in the top layer, beside the nav, where no ancestor can cut it off. The markup is
 * the template's; `render()` patches it in place, as a front does, and only when a test asks: every front renders later
 * than the state write.
 */
const INPUTS: PriorityNavInputs = {
  items: ['home', 'docs', 'blog'].map((key, i) => ({ key, label: key, href: `/${key}`, priority: i })),
  moreLabel: 'More',
  collapseAt: null,
  overflowFrom: 'end',
  hideEmptyMore: true,
  label: 'Navigation',
};
const ITEM = 100;
const MORE = 60;

describe('the More panel (#512)', () => {
  let open: () => Element[];
  let stripWidth: number;
  let nav: ReturnType<typeof mount>;

  const build = (view: PriorityNavView) => [
    el(
      'div',
      view.strip,
      ...view.rows.map((row) => el('span', row.inline, el('a', { href: row.href }), el('button', { type: 'button' }))),
      el('span', view.moreSlot, el('button', view.more)),
    ),
    ...(view.measure ? [el('div', view.measure, el('div', {}, ...view.rows.map((row) => el('span', row.measure))))] : []),
    el('div', view.overflow, ...view.rows.map((row) => el('span', row.overflow, el('a', { href: row.href }), el('button', { type: 'button' })))),
  ];

  function mount(inputs: Partial<PriorityNavInputs> = {}) {
    const hosted = hostCore(priorityNavCore, { ...INPUTS, ...inputs }, {
      id: 'pn',
      markup: ({ view }, host) => {
        Object.entries(view.root).forEach(([name, value]) => (value === null ? host.removeAttribute(name) : host.setAttribute(name, String(value))));
        if (!host.querySelector('.priority-nav-measure-wrapper')) return build(view);
        // A front's diff: the nodes stay, their attributes follow the view.
        const { strip, overflow } = parts(host);
        view.rows.forEach((row, i) => (patchBag(strip.children[i], row.inline), patchBag(overflow.children[i], row.overflow)));
        patchBag(overflow, view.overflow);
        patchBag(more(host), view.more);
        return undefined;
      },
    });
    hosted.attach();
    // Measured now instead of in the first frame, and rendered.
    window.dispatchEvent(new Event('resize'));
    hosted.render();
    return hosted;
  }
  const parts = (host: Element) => ({
    strip: host.querySelector('.priority-nav-strip') as HTMLElement,
    overflow: host.querySelector('.priority-nav-overflow') as HTMLElement,
  });
  const more = (host: Element) => host.querySelector('button.priority-nav-more-toggle') as HTMLButtonElement;
  const panel = () => parts(nav.host).overflow;
  const settled = () => new Promise((resolve) => setTimeout(resolve, 30));
  const resize = async (width: number) => {
    stripWidth = width;
    window.dispatchEvent(new Event('resize'));
    await settled();
  };

  beforeEach(() => {
    stripWidth = 2 * ITEM + MORE;
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => stripWidth);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute('data-priority-measure')) return new DOMRect(0, 0, ITEM, 40);
      if (this.hasAttribute('data-priority-more')) return new DOMRect(0, 0, MORE, 40);
      if (this.hasAttribute('data-priority-overflow')) return new DOMRect(0, 0, 160, 80);
      return new DOMRect(300, 100, stripWidth, 40);
    });
    open = stubPopovers();
    nav = mount();
  });
  afterEach(() => {
    nav.dispose();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('opens in the top layer, under the end of the nav, and closes again', () => {
    expect(panel().getAttribute('popover')).toBe('manual');
    more(nav.host).click();
    expect(open()).toEqual([panel()]);
    expect(nav.state().open).toBe(true);
    expect(panel().style.getPropertyValue('--mp-anchored-left')).toBe(`${300 + stripWidth - 160}px`);
    expect(panel().style.getPropertyValue('--mp-anchored-top')).toBe('142px');
    expect(panel().style.getPropertyValue('--mp-anchored-room')).toBe('450px');
    more(nav.host).click();
    expect(open()).toEqual([]);
    expect(nav.state().open).toBe(false);
  });

  it('opens from the start of the nav when every item is in it', async () => {
    await resize(MORE);
    nav.render();
    expect(nav.state().overflowing).toHaveLength(3);
    more(nav.host).click();
    expect(panel().style.getPropertyValue('--mp-anchored-left')).toBe('300px');
  });

  it('opens as it did where the browser has no popovers', () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
    more(nav.host).click();
    nav.render();
    expect(nav.state().open).toBe(true);
    expect(panel().classList.contains('priority-nav-overflow-open')).toBe(true);
  });

  it('closes when the last item leaves it, and the focus goes with that item into the strip (D8)', async () => {
    more(nav.host).click();
    nav.render();
    const item = panel().children[2];
    item.querySelector('button')!.focus();
    await resize(3 * ITEM);
    expect(nav.state()).toMatchObject({ open: false, overflowing: [] });
    expect(open()).toEqual([]);
    // Not before the strip shows the item: a front renders later, and a hidden element takes no focus.
    expect(parts(nav.host).strip.contains(document.activeElement)).toBe(false);
    nav.render();
    await settled();
    expect(document.activeElement).toBe(parts(nav.host).strip.children[2].querySelector('button'));
  });

  it('keeps the focus with an item that leaves while others stay', async () => {
    await resize(ITEM + MORE);
    nav.render();
    expect(nav.state().overflowing).toEqual(['docs', 'blog']);
    more(nav.host).click();
    nav.render();
    panel().children[1].querySelector('a')!.focus();
    await resize(2 * ITEM + MORE);
    nav.render();
    await settled();
    expect(nav.state().open).toBe(true);
    expect(document.activeElement).toBe(parts(nav.host).strip.children[1].querySelector('a'));
  });

  it('closes when the browser closed it: the nav moved in the document (D9)', async () => {
    const other = document.body.appendChild(document.createElement('section'));
    more(nav.host).click();
    nav.render();
    other.append(nav.host);
    window.dispatchEvent(new Event('scroll'));
    await settled();
    expect(nav.state().open).toBe(false);
  });

  it('takes its open state and its popover along when the attach goes (#498)', () => {
    more(nav.host).click();
    nav.render();
    nav.detach();
    expect(nav.state().open).toBe(false);
    expect(open()).toEqual([]);
    nav.attach(false);
    more(nav.host).click();
    expect(nav.state().open).toBe(true);
    expect(open()).toEqual([panel()]);
  });
});

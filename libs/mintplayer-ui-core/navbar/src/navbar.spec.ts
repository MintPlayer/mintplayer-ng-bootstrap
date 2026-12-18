import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attachNavbar,
  closeNavbarDropdowns,
  connectNavbar,
  connectNavbarItem,
  connectNavbarNav,
  navbarTheme,
  setNavbarExpanded,
  type NavbarBag,
} from './navbar';
import { connectDropdownDisclosure, connectDropdownItem } from '@mintplayer/ui-core/dropdown';
import { stubPopovers } from '../../overlay/src/testing/popovers';

/**
 * Apply a bag the way the fronts do: null/false drops, true is an empty
 * attribute, and the compiler stamps the group's scope on every element (S15).
 */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, bag: NavbarBag = {}, ...children: (Node | string)[]) {
  const node = document.createElement(tag);
  const stamped: NavbarBag = { 'data-mps': 'navbar', ...bag };
  Object.entries(stamped)
    .filter(([, value]) => value !== null && value !== false)
    .map(([name, value]) => node.setAttribute(name, value === true ? '' : String(value)));
  node.append(...children);
  return node;
}

function link(text: string, href: string | null = `#${text}`) {
  const a = document.createElement('a');
  if (href !== null) a.href = href;
  a.textContent = text;
  return a;
}

/** A dropdown in the bar is a bs-dropdown-menu in navigation mode: the dropdown group's markup and scope. */
const DROPDOWN = { 'data-mps': 'dropdown' };

function dropdown(depth: number, label: string, ...items: Node[]) {
  const view = connectDropdownDisclosure({ depth, hydrated: true });
  return el('details', { ...view.details, ...DROPDOWN }, el('summary', { ...view.summary, ...DROPDOWN }, label), el('div', { ...view.panel, ...DROPDOWN }, ...items));
}

const menuItem = (...children: Node[]) => el('div', { ...connectDropdownItem({ active: false, disabled: false, value: undefined }, 'navigation'), ...DROPDOWN }, ...children);

function mount(breakpoint: 'md' | 'xs' = 'md') {
  const view = connectNavbar({ id: 'n', hydrated: true, breakpoint });
  const sub = dropdown(1, 'More', menuItem(link('deep')));
  const top = dropdown(0, 'Menu', menuItem(link('a')), menuItem(link('b')), sub);
  const root = el(
    'nav',
    view.root,
    el('input', view.toggle),
    el('label', view.toggler),
    el('div', view.collapse, el('div', view.inner, el('div', connectNavbarNav(), el('div', connectNavbarItem(), link('home')), top))),
  );
  document.body.append(root);
  return { root, top, sub, toggle: root.querySelector<HTMLInputElement>('.navbar-toggle')! };
}

const press = (target: Element, key: string) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
const summary = (details: HTMLElement) => details.querySelector<HTMLElement>(':scope > summary')!;
const anchor = (root: HTMLElement, text: string) => [...root.querySelectorAll('a')].find((a) => a.textContent === text)!;

afterEach(() => document.body.replaceChildren());

describe('connectNavbar', () => {
  it('wires the checkbox, toggler and collapse from the root id', () => {
    const view = connectNavbar({ id: 'n', hydrated: false });
    expect(view.toggle).toMatchObject({ id: 'n-toggle', type: 'checkbox', 'aria-controls': 'n-collapse', 'aria-label': 'Toggle navigation' });
    expect(view.toggler).toMatchObject({ for: 'n-toggle', 'aria-hidden': 'true' });
    expect(view.collapse['id']).toBe('n-collapse');
    expect(view.root).toMatchObject({ 'data-breakpoint': 'md', 'aria-label': 'Main navigation' });
    // S15: the compiler stamps the scope; a bag-carried one would double it.
    expect(view.root).not.toHaveProperty('data-mps');
  });

  it('keeps the native checkbox role until hydrated, then presents a button with live aria-expanded', () => {
    const server = connectNavbar({ id: 'n', hydrated: false, expanded: true });
    expect(server.toggle['role']).toBeNull();
    expect(server.toggle['aria-expanded']).toBeNull();
    expect(server.toggle['checked']).toBe(true);
    const client = connectNavbar({ id: 'n', hydrated: true, expanded: false });
    expect(client.toggle).toMatchObject({ role: 'button', 'aria-expanded': 'false', checked: null });
  });

  it('builds the Bootstrap classes from breakpoint, colour and positioning', () => {
    expect(connectNavbar({ id: 'n', hydrated: false, breakpoint: 'lg', color: 'primary', positioning: 'fixed' }).root['class']).toBe(
      'navbar navbar-expand-lg bg-primary fixed-top',
    );
    expect(connectNavbar({ id: 'n', hydrated: false, breakpoint: 'xs' }).root['class']).toBe('navbar navbar-expand');
  });

  it('localizes both names', () => {
    const view = connectNavbar({ id: 'n', hydrated: false, labels: { nav: 'Hoofdmenu', toggle: 'Menu tonen' } });
    expect(view.root['aria-label']).toBe('Hoofdmenu');
    expect(view.toggle['aria-label']).toBe('Menu tonen');
  });
});

describe('navbarTheme', () => {
  it('gives solid colours light text and leaves adaptive ones to the page', () => {
    expect(navbarTheme('primary')).toBe('dark');
    expect(navbarTheme('light')).toBe('light');
    expect(navbarTheme('body-tertiary')).toBeNull();
    expect(navbarTheme(null)).toBeNull();
  });
});

describe('connectDropdownDisclosure and items', () => {
  it('names the dropdowns of one depth alike, and never gives the panel or summary a role', () => {
    const top = connectDropdownDisclosure({ depth: 0, active: true });
    const sub = connectDropdownDisclosure({ depth: 1 });
    expect(top.details).toMatchObject({ class: 'nav-item dropdown', name: 'mp-navbar-0' });
    expect(top.summary['class']).toBe('nav-link dropdown-toggle active');
    expect(sub.details).toMatchObject({ class: 'dropdown dropdown-submenu', name: 'mp-navbar-1' });
    expect(sub.summary['class']).toBe('dropdown-item dropdown-toggle');
    expect(top.summary['role']).toBeUndefined();
    expect(top.panel['role']).toBeNull();
  });

  // No popover in server HTML: an unshown popover can be display:none, and without
  // script the submenu must open inline below its trigger.
  it('makes a hydrated panel a manual popover, at every depth (#512)', () => {
    expect(connectDropdownDisclosure({ depth: 1 }).panel['popover']).toBeNull();
    expect(connectDropdownDisclosure({ depth: 1, hydrated: true }).panel['popover']).toBe('manual');
    expect(connectDropdownDisclosure({ depth: 0 }).panel['popover']).toBeNull();
    expect(connectDropdownDisclosure({ depth: 0, hydrated: true }).panel['popover']).toBe('manual');
  });

  it('marks the current page and disabled items', () => {
    expect(connectNavbarItem({ active: true })).toMatchObject({ class: 'nav-item active', 'aria-current': 'page' });
    expect(connectNavbarItem({ disabled: true })).toMatchObject({ class: 'nav-item disabled', 'aria-disabled': 'true' });
    expect(connectDropdownItem({ active: true, disabled: true, value: undefined }, 'navigation')).toMatchObject({
      class: 'dropdown-item active disabled',
      'aria-current': 'true',
      'aria-disabled': 'true',
    });
    // In a menu the menu writes the ARIA, on whichever node is the menuitem.
    expect(connectDropdownItem({ active: true, disabled: true, value: undefined })).toEqual({ class: 'dropdown-item active disabled' });
    expect(connectNavbarNav('end')['class']).toBe('navbar-nav nav-end');
  });
});

describe('attachNavbar', () => {
  it('reports checkbox changes, and Enter toggles the checkbox', () => {
    const { root, toggle } = mount();
    const onExpandedChange = vi.fn();
    const dispose = attachNavbar(root, { onExpandedChange });
    toggle.click();
    expect(onExpandedChange).toHaveBeenLastCalledWith(true);
    press(toggle, 'Enter');
    expect(toggle.checked).toBe(false);
    expect(onExpandedChange).toHaveBeenLastCalledWith(false);
    press(toggle, 'a');
    expect(onExpandedChange).toHaveBeenCalledTimes(2);
    dispose();
  });

  it('a navigation closes every dropdown and the collapse, a summary does not', () => {
    const { root, top, sub, toggle } = mount();
    const onExpandedChange = vi.fn();
    attachNavbar(root, { onExpandedChange });
    setNavbarExpanded(root, true);
    (top as HTMLDetailsElement).open = true;
    (sub as HTMLDetailsElement).open = true;
    summary(sub).click();
    expect(toggle.checked).toBe(true);
    anchor(root, 'deep').addEventListener('click', (e) => e.preventDefault());
    anchor(root, 'deep').click();
    expect((top as HTMLDetailsElement).open).toBe(false);
    expect((sub as HTMLDetailsElement).open).toBe(false);
    expect(toggle.checked).toBe(false);
    expect(onExpandedChange).toHaveBeenCalledWith(false);
  });

  it('ArrowDown on a trigger opens it and focuses the first link', () => {
    const { root, top } = mount();
    attachNavbar(root);
    summary(top).focus();
    press(summary(top), 'ArrowDown');
    expect((top as HTMLDetailsElement).open).toBe(true);
    expect(document.activeElement).toBe(anchor(root, 'a'));
  });

  it('arrows rove the panel, as a shortcut over the native tab order', () => {
    const { root, top } = mount();
    attachNavbar(root);
    (top as HTMLDetailsElement).open = true;
    anchor(root, 'a').focus();
    press(anchor(root, 'a'), 'ArrowDown');
    expect(document.activeElement).toBe(anchor(root, 'b'));
    press(anchor(root, 'b'), 'End');
    expect(document.activeElement).toBe(summary(top.querySelector('.dropdown-submenu')!));
    expect(anchor(root, 'a').hasAttribute('tabindex')).toBe(false);
  });

  it('ArrowRight enters a submenu, ArrowLeft leaves it', () => {
    const { root, sub } = mount();
    attachNavbar(root);
    press(summary(sub), 'ArrowRight');
    expect((sub as HTMLDetailsElement).open).toBe(true);
    expect(document.activeElement).toBe(anchor(root, 'deep'));
    press(anchor(root, 'deep'), 'ArrowLeft');
    expect((sub as HTMLDetailsElement).open).toBe(false);
    expect(document.activeElement).toBe(summary(sub));
  });

  it('Escape closes only the innermost open dropdown and returns focus to its trigger', () => {
    const { root, top, sub } = mount();
    attachNavbar(root);
    (top as HTMLDetailsElement).open = true;
    (sub as HTMLDetailsElement).open = true;
    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    press(anchor(root, 'deep'), 'Escape');
    expect((sub as HTMLDetailsElement).open).toBe(false);
    expect((top as HTMLDetailsElement).open).toBe(true);
    expect(document.activeElement).toBe(summary(sub));
    expect(outer).not.toHaveBeenCalled();
    // Nothing open: Escape continues to the page (a dialog around the bar).
    (top as HTMLDetailsElement).open = false;
    press(anchor(root, 'home'), 'Escape');
    expect(outer).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', outer);
  });

  it('closes on a press outside, but not on one inside the open dropdown', () => {
    const { root, top } = mount();
    attachNavbar(root);
    (top as HTMLDetailsElement).open = true;
    anchor(root, 'a').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect((top as HTMLDetailsElement).open).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect((top as HTMLDetailsElement).open).toBe(false);
  });

  it('a mouse press on a trigger toggles at press time and swallows its click', () => {
    const { root, top, sub } = mount();
    attachNavbar(root);
    const mousedown = (target: Element) =>
      target.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: 'mouse', button: 0 }));

    mousedown(summary(top));
    expect((top as HTMLDetailsElement).open).toBe(true);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    summary(top).dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true); // the native toggle would undo the press

    // A submenu trigger keeps its ancestors open.
    mousedown(summary(sub));
    expect((sub as HTMLDetailsElement).open).toBe(true);
    expect((top as HTMLDetailsElement).open).toBe(true);

    // A drifted press: the click lands elsewhere and is not swallowed.
    mousedown(summary(top));
    expect((top as HTMLDetailsElement).open).toBe(false);
    const drifted = new MouseEvent('click', { bubbles: true, cancelable: true });
    anchor(root, 'home').dispatchEvent(drifted);
    expect(drifted.defaultPrevented).toBe(false);
  });

  it('stops listening once disposed', () => {
    const { root, top, toggle } = mount();
    const onExpandedChange = vi.fn();
    attachNavbar(root, { onExpandedChange })();
    (top as HTMLDetailsElement).open = true;
    toggle.click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(onExpandedChange).not.toHaveBeenCalled();
    expect((top as HTMLDetailsElement).open).toBe(true);
    closeNavbarDropdowns(root);
    expect((top as HTMLDetailsElement).open).toBe(false);
  });
});

/**
 * A wide bar's dropdown in the top layer (#512), where no ancestor can cut it off. `xs` is wide at any width (jsdom has no
 * matchMedia, so any other breakpoint is narrow). The browser fires `toggle` in a later task; the tests fire it.
 */
describe('a dropdown of a wide bar (#512)', () => {
  let open: () => Element[];
  let dispose: () => void;
  let bar: ReturnType<typeof mount>;
  let summaryTop = 10;

  const panelOf = (details: HTMLElement) => details.querySelector<HTMLElement>(':scope > .dropdown-menu')!;
  const set = (details: HTMLDetailsElement, value: boolean) => {
    details.open = value;
    details.dispatchEvent(new Event('toggle'));
  };
  const start = (breakpoint: 'md' | 'xs') => {
    bar = mount(breakpoint);
    dispose = attachNavbar(bar.root);
  };
  const settled = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

  beforeEach(() => {
    summaryTop = 10;
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.localName === 'summary') return new DOMRect(200, summaryTop, 80, 40);
      const room = parseFloat(this.style.getPropertyValue('--mp-anchored-room')) || Infinity;
      return new DOMRect(0, 0, 160, Math.min(300, room));
    });
    open = stubPopovers();
  });
  afterEach(() => {
    dispose();
    vi.restoreAllMocks();
  });

  it('opens in the top layer below its trigger, capped at the room, and leaves it again', () => {
    start('xs');
    const panel = panelOf(bar.top);
    set(bar.top, true);
    expect(open()).toEqual([panel]);
    const at = (name: string) => panel.style.getPropertyValue(`--mp-anchored-${name}`);
    expect([at('left'), at('top'), at('room')]).toEqual(['200px', '50px', '542px']);
    set(bar.top, false);
    expect(open()).toEqual([]);
  });

  it('opens above its trigger in a bar at the bottom', () => {
    start('xs');
    summaryTop = 540;
    set(bar.top, true);
    expect(panelOf(bar.top).style.getPropertyValue('--mp-anchored-top')).toBe('240px');
  });

  it('opens its submenu above it in the top layer, and closes both together', () => {
    start('xs');
    set(bar.top, true);
    set(bar.sub, true);
    expect(open()).toEqual([panelOf(bar.top), panelOf(bar.sub)]);
    set(bar.top, false);
    expect(bar.sub.open).toBe(false);
    bar.sub.dispatchEvent(new Event('toggle'));
    expect(open()).toEqual([]);
  });

  it('stays inline in a collapsed bar', () => {
    start('md');
    set(bar.top, true);
    set(bar.sub, true);
    expect(open()).toEqual([]);
  });

  it('shows one that was open before the front was live, once its panel is a popover', async () => {
    bar = mount('xs');
    panelOf(bar.top).removeAttribute('popover');
    bar.top.open = true;
    dispose = attachNavbar(bar.root);
    expect(open()).toEqual([]);
    panelOf(bar.top).setAttribute('popover', 'manual');
    await settled();
    expect(open()).toEqual([panelOf(bar.top)]);
  });

  it('closes when the bar moves in the document, which closes its popovers', async () => {
    start('xs');
    set(bar.top, true);
    // Past the toggle event jsdom fires itself, which would show the panel again.
    await settled();
    document.body.appendChild(document.createElement('section')).append(bar.root);
    window.dispatchEvent(new Event('scroll'));
    await settled();
    expect(bar.top.open).toBe(false);
  });

  it('closes what it showed when it stops', () => {
    start('xs');
    set(bar.top, true);
    dispose();
    expect(open()).toEqual([]);
    expect(bar.top.open).toBe(false);
  });

  it('is capped in place where the browser has no popovers', () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
    delete (HTMLElement.prototype as Partial<HTMLElement>).togglePopover;
    start('xs');
    set(bar.top, true);
    expect(panelOf(bar.top).style.getPropertyValue('--mp-dropdown-max-height')).toBe('592px');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { html } from 'lit';
import './generated';
import type { MpDockManager } from './generated';
import type { DockLayout, DockPaneOptions } from '@mintplayer/ui-core/dock';

/**
 * Roles, names and states of the #474 additions on the generated Lit front:
 * the tool look (caption, ×, tabs below, a region for a lone pane), toolbars in
 * trays and their keyboard move mode, tool windows and `chrome: 'none'`.
 */
const PANES: Record<string, DockPaneOptions> = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  draw: { title: 'Draw', kind: 'tool' },
  modify: { title: 'Modify', kind: 'tool' },
  organise: { title: 'Organise', kind: 'tool' },
  standard: { title: 'Standard', kind: 'toolbar' },
  status: { title: 'Status bar', kind: 'toolbar', movable: false },
};

const LAYOUT: DockLayout = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 3, 1],
    children: [
      { kind: 'stack', panes: ['draw'] },
      { kind: 'stack', panes: ['drawing'] },
      { kind: 'stack', panes: ['modify', 'organise'], activePane: 'modify' },
    ],
  },
  toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
};

let dock: MpDockManager;

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function settle(): Promise<void> {
  await dock.updateComplete;
  await frame();
  await dock.updateComplete;
  await Promise.all([...dock.querySelectorAll('[data-mp-owned]')].map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
  await frame();
  await dock.updateComplete;
}

async function mount(layout: DockLayout = structuredClone(LAYOUT)): Promise<MpDockManager> {
  dock = document.createElement('mp-dock-manager') as MpDockManager;
  dock.layout = layout;
  dock.panes = PANES;
  dock.paneRenderer = ({ pane }) => html`<span data-content=${pane}>${pane}</span>`;
  document.body.appendChild(dock);
  await settle();
  return dock;
}

afterEach(() => {
  dock?.remove();
  document.body.innerHTML = '';
});

const stackOf = (pane: string) => dock.querySelector<HTMLElement>(`.dock-stack[data-active-pane="${pane}"]`)!;
const announcement = () => dock.querySelector('[role="status"]')!.textContent ?? '';
const key = (el: Element, name: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
const traySideOf = (pane: string) => dock.querySelector<HTMLElement>(`.dock-toolbar[data-pane="${pane}"]`)?.closest<HTMLElement>('.dock-tray')?.dataset['side'];

describe('the tool look (#474 D8)', () => {
  it('gives a lone tool pane a caption with a move button and a ×, and a region body without tabs', async () => {
    await mount();
    const stack = stackOf('draw');
    const title = stack.querySelector<HTMLButtonElement>('.dock-caption__title')!;
    expect(title.textContent!.trim()).toBe('Draw');
    expect(title.getAttribute('aria-label')).toBe('Move pane: Draw');
    expect(title.disabled).toBe(false);
    const close = stack.querySelector<HTMLButtonElement>('.dock-caption__close')!;
    expect(close.getAttribute('aria-label')).toBe('Close Draw');
    expect(stack.querySelector('[role="tablist"]')).toBeNull();
    const body = stack.querySelector<HTMLElement>('.dock-stack__pane')!;
    expect(body.getAttribute('role')).toBe('region');
    expect(body.getAttribute('aria-label')).toBe('Draw');
  });

  it('keeps a tablist for two tool panes, the caption naming the active one', async () => {
    await mount();
    const stack = stackOf('modify');
    expect(stack.querySelector('.dock-caption__title')!.textContent!.trim()).toBe('Modify');
    // The tablist owns its tabs by id (#487): a tab's × may not be inside it.
    const owned = stack.querySelector('[role="tablist"]')!.getAttribute('aria-owns')!.split(' ');
    const tabs = owned.map((id) => stack.querySelector<HTMLElement>(`[role="tab"][id="${id}"]`)!);
    expect(tabs.map((t) => t.textContent!.trim())).toEqual(['Modify', 'Organise']);
    const body = stack.querySelector<HTMLElement>('.dock-stack__pane')!;
    expect(body.getAttribute('role')).toBe('tabpanel');
    expect(body.getAttribute('aria-labelledby')).toBe(tabs[0].id);
  });

  it('closes the active tool pane with its × and announces it', async () => {
    await mount();
    stackOf('modify').querySelector<HTMLButtonElement>('.dock-caption__close')!.click();
    await settle();
    expect(dock.querySelector('.dock-tab[data-pane="modify"]')).toBeNull();
    expect(stackOf('organise').querySelector('.dock-caption__title')!.textContent!.trim()).toBe('Organise');
    expect(announcement()).toContain('Closed Modify.');
  });

  it('arms move mode from the caption with Enter', async () => {
    await mount();
    key(stackOf('draw').querySelector('.dock-caption__title')!, 'Enter');
    await settle();
    expect(announcement()).toMatch(/Move mode for pane Draw/);
  });

  it("renders chrome: 'none' with no caption, no tabs and no ×, as a named region", async () => {
    await mount();
    const stack = stackOf('drawing');
    expect(stack.classList.contains('dock-stack--bare')).toBe(true);
    expect(stack.querySelector('.dock-caption, [role="tablist"], button')).toBeNull();
    const body = stack.querySelector<HTMLElement>('.dock-stack__pane')!;
    expect(body.getAttribute('role')).toBe('region');
    expect(body.getAttribute('aria-label')).toBe('Drawing');
  });
});

describe('close buttons on document tabs (#487)', () => {
  const DOCS: Record<string, DockPaneOptions> = { one: { title: 'One' }, two: { title: 'Two' }, home: { title: 'Home', closable: false } };
  const mountDocs = async () => {
    await mount({ root: { kind: 'stack', panes: ['one', 'two', 'home'], activePane: 'two' } });
    dock.panes = DOCS;
    await settle();
  };
  const closeButtons = () => [...dock.querySelectorAll<HTMLButtonElement>('.dock-stack__strip button[aria-label^="Close "]')];

  it('gives each closable document a named ×, and none to one that may not close', async () => {
    await mountDocs();
    expect(closeButtons().map((b) => b.getAttribute('aria-label'))).toEqual(['Close One', 'Close Two']);
  });

  it('keeps the × out of the tablist, whose tabs stay its own', async () => {
    await mountDocs();
    expect(closeButtons()).toHaveLength(2);
    const tablist = dock.querySelector('[role="tablist"]')!;
    const owned = (tablist.getAttribute('aria-owns') ?? '').split(/\s+/);
    const tabs = [...dock.querySelectorAll('[role="tab"]')];
    expect(tabs).toHaveLength(3);
    expect(tabs.every((t) => tablist.contains(t) || owned.includes(t.id))).toBe(true);
    // A tablist may only hold tabs (axe aria-required-children), and a button holds no button.
    expect(closeButtons().some((b) => tablist.contains(b) || !!b.closest('[role="tab"]'))).toBe(false);
  });

  it('puts only the active tab and its × in the tab order', async () => {
    await mountDocs();
    expect(closeButtons().map((b) => b.tabIndex)).toEqual([-1, 0]);
  });
});

describe('a tool window (#474 D8)', () => {
  const FLOATING: DockLayout = {
    root: { kind: 'stack', panes: ['drawing'] },
    floating: [{ bounds: { left: 10, top: 10 }, root: { kind: 'stack', panes: ['draw'] } }],
  };

  it('is a dialog named by its title, whose title is the move button; one caption only', async () => {
    await mount(structuredClone(FLOATING));
    const window = dock.querySelector<HTMLElement>('.dock-floating')!;
    expect(window.getAttribute('role')).toBe('dialog');
    expect(window.getAttribute('aria-label')).toBe('Draw');
    expect(window.hasAttribute('aria-labelledby')).toBe(false);
    expect(window.getAttribute('data-kind')).toBe('tool');
    const title = window.querySelector<HTMLButtonElement>('button.dock-floating__title')!;
    expect(title.getAttribute('aria-label')).toBe('Move pane: Draw');
    expect(window.querySelector('.dock-floating__close')!.getAttribute('aria-label')).toBe('Close Draw');
    expect(window.querySelector('.dock-caption')).toBeNull();
  });

  it('marks an axis without a size as auto, with no pixel custom property', async () => {
    await mount(structuredClone(FLOATING));
    const window = dock.querySelector<HTMLElement>('.dock-floating')!;
    expect(window.getAttribute('data-auto-width')).toBe('true');
    expect(window.getAttribute('data-auto-height')).toBe('true');
    expect(window.style.getPropertyValue('--dock-width')).toBe('');
    expect(window.style.getPropertyValue('--dock-height')).toBe('');
  });
});

describe('toolbars in trays (#474 D10, D11)', () => {
  const thumbOf = (pane: string) => dock.querySelector<HTMLButtonElement>(`.dock-toolbar__thumb[data-pane="${pane}"]`)!;

  it('renders each toolbar as a named group with a labelled thumb', async () => {
    await mount();
    const toolbar = dock.querySelector<HTMLElement>('.dock-tray--top .dock-toolbar[data-pane="standard"]')!;
    expect(toolbar.getAttribute('role')).toBe('group');
    expect(toolbar.getAttribute('aria-label')).toBe('Standard');
    expect(toolbar.getAttribute('data-orientation')).toBe('horizontal');
    expect(thumbOf('standard').getAttribute('aria-label')).toBe('Move toolbar: Standard');
    expect(thumbOf('standard').disabled).toBe(false);
    expect(toolbar.querySelector('[data-content="standard"]')).not.toBeNull();
  });

  it('disables the thumb of a toolbar that cannot move', async () => {
    await mount();
    expect(thumbOf('status').disabled).toBe(true);
  });

  it('marks empty trays', async () => {
    await mount();
    expect(dock.querySelector('.dock-tray--left')!.getAttribute('data-empty')).toBe('true');
    expect(dock.querySelector('.dock-tray--top')!.hasAttribute('data-empty')).toBe(false);
  });

  it('moves a toolbar between trays from the keyboard, and Escape puts it back', async () => {
    await mount();
    thumbOf('standard').focus();
    key(thumbOf('standard'), 'Enter');
    await settle();
    expect(announcement()).toMatch(/Move mode for toolbar Standard/);

    key(thumbOf('standard'), 'l');
    await settle();
    expect(traySideOf('standard')).toBe('left');
    expect(dock.querySelector('.dock-toolbar[data-pane="standard"]')!.getAttribute('data-orientation')).toBe('vertical');

    key(thumbOf('standard'), 'b');
    await settle();
    expect(traySideOf('standard')).toBe('bottom');
    key(thumbOf('standard'), 'ArrowLeft');
    await settle();
    expect(announcement()).toBe('Toolbar Standard: bottom tray, row 1, position 1 of 2.');

    key(thumbOf('standard'), 'Escape');
    await settle();
    expect(traySideOf('standard')).toBe('top');
    expect(announcement()).toBe('Move cancelled.');
  });

  it('floats a toolbar with F into a toolbar window', async () => {
    await mount();
    thumbOf('standard').focus();
    key(thumbOf('standard'), 'm');
    key(thumbOf('standard'), 'f');
    await settle();
    const window = dock.querySelector<HTMLElement>('.dock-floating[data-kind="toolbar"]')!;
    expect(window).not.toBeNull();
    expect(window.querySelector('.dock-floating__title')!.textContent!.trim()).toBe('Standard');
    expect(window.querySelector('.dock-toolbar[data-pane="standard"]')).not.toBeNull();
    expect(dock.querySelector('.dock-tray--top')!.getAttribute('data-empty')).toBe('true');
  });

  it('moves a docked pane along an outer edge with Shift+L in move mode', async () => {
    await mount();
    const title = stackOf('modify').querySelector('.dock-caption__title')!;
    key(title, 'm');
    await settle();
    key(title, 'L', { shiftKey: true });
    await settle();
    expect(announcement()).toBe('Pane Modify docked along the left edge.');
  });
});

describe('auto-hide (#494 §5.4)', () => {
  const pinOf = (pane: string) => dock.querySelector<HTMLButtonElement>(`.dock-caption__pin[data-pane="${pane}"]`);
  const stripTab = (pane: string) => dock.querySelector<HTMLButtonElement>(`.dock-strip__tab[data-pane="${pane}"]`)!;

  it('names each pin button for what a press does, with no pressed state; a document has none', async () => {
    await mount();
    expect(pinOf('draw')!.getAttribute('aria-label')).toBe('Auto-hide Draw');
    expect(pinOf('modify')!.getAttribute('aria-label')).toBe('Auto-hide Modify');
    expect(pinOf('draw')!.hasAttribute('aria-pressed')).toBe(false);
    expect(stackOf('drawing').querySelector('.dock-caption__pin')).toBeNull();
  });

  it('renders a strip as a named toolbar of disclosure buttons, in reading order around the tree', async () => {
    await mount();
    pinOf('draw')!.click();
    await settle();
    pinOf('modify')!.click();
    await settle();
    expect(announcement()).toBe('Modify auto-hidden, right.');
    const strips = [...dock.querySelectorAll<HTMLElement>('.dock-strip')];
    expect(strips.map((strip) => [strip.getAttribute('role'), strip.getAttribute('aria-label'), strip.getAttribute('aria-orientation')])).toEqual([
      ['toolbar', 'Auto-hidden panes, left', 'vertical'],
      ['toolbar', 'Auto-hidden panes, right', 'vertical'],
    ]);
    // The left strip comes before the tree in the tab order, the right one after it.
    const order = [...dock.querySelectorAll('.dock-strip, .dock-stack[data-active-pane="drawing"]')].map((el) => el.className.split(' ')[0]);
    expect(order).toEqual(['dock-strip', 'dock-stack', 'dock-strip']);
    const tabs = [...dock.querySelectorAll<HTMLButtonElement>('.dock-strip__tab')];
    expect(tabs.map((tab) => [tab.tagName, tab.textContent!.trim(), tab.getAttribute('aria-expanded'), tab.hasAttribute('aria-controls')])).toEqual([
      ['BUTTON', 'Draw', 'false', false],
      ['BUTTON', 'Modify', 'false', false],
      ['BUTTON', 'Organise', 'false', false],
    ]);
    // One Tab stop per strip.
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, 0, -1]);
  });

  it('opens a slide-out that is a region named by its title, controlled by the expanded tab', async () => {
    await mount();
    pinOf('modify')!.click();
    await settle();
    stripTab('organise').click();
    await settle();
    const slideOut = dock.querySelector<HTMLElement>('.dock-slideout')!;
    expect(slideOut.getAttribute('role')).toBe('region');
    expect(document.getElementById(slideOut.getAttribute('aria-labelledby')!)!.textContent!.trim()).toBe('Organise');
    expect(stripTab('organise').getAttribute('aria-expanded')).toBe('true');
    expect(stripTab('organise').getAttribute('aria-controls')).toBe(slideOut.id);
    expect(stripTab('modify').getAttribute('aria-expanded')).toBe('false');
    expect([stripTab('modify').tabIndex, stripTab('organise').tabIndex]).toEqual([-1, 0]);
    expect(slideOut.querySelector('.dock-slideout__pin')!.getAttribute('aria-label')).toBe('Pin Organise');
    expect(slideOut.querySelector('.dock-slideout__close')!.getAttribute('aria-label')).toBe('Close Organise');
    const resizer = slideOut.querySelector<HTMLElement>('.dock-slideout__resizer')!;
    expect([resizer.getAttribute('role'), resizer.getAttribute('aria-label'), resizer.getAttribute('aria-orientation'), resizer.tabIndex]).toEqual([
      'separator',
      'Resize Organise',
      'vertical',
      0,
    ]);
    // Its value is the share in percent, within the range the resizer keeps it in, and it names what it resizes.
    expect(resizer.getAttribute('aria-controls')).toBe(slideOut.id);
    expect([resizer.getAttribute('aria-valuemin'), resizer.getAttribute('aria-valuemax')]).toEqual(['5', '95']);
    const now = Number(resizer.getAttribute('aria-valuenow'));
    expect(now).toBeGreaterThanOrEqual(5);
    expect(now).toBeLessThanOrEqual(95);
    expect(resizer.getAttribute('aria-valuetext')).toBe(`${now}%`);
    // The state follows a key press in the same render: a right-hand slide-out grows with ArrowLeft.
    resizer.focus();
    resizer.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    await settle();
    const grown = dock.querySelector<HTMLElement>('.dock-slideout__resizer')!;
    expect(grown.getAttribute('aria-valuenow')).toBe(String(now + 2));
    expect(grown.getAttribute('aria-valuetext')).toBe(`${now + 2}%`);
    // Not a dialog: nothing is modal, and the page around it stays in the tree.
    expect(slideOut.hasAttribute('aria-modal')).toBe(false);
  });

  it('takes the state back when it slides back: collapsed, controlling nothing', async () => {
    await mount();
    pinOf('modify')!.click();
    await settle();
    stripTab('organise').click();
    await settle();
    dock.querySelector<HTMLElement>('.dock-slideout')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await settle();
    expect(dock.querySelector('.dock-slideout')).toBeNull();
    expect(stripTab('organise').getAttribute('aria-expanded')).toBe('false');
    expect(stripTab('organise').hasAttribute('aria-controls')).toBe(false);
    expect(document.activeElement).toBe(stripTab('organise'));
  });

  it('announces a pin', async () => {
    await mount();
    pinOf('draw')!.click();
    await settle();
    stripTab('draw').click();
    await settle();
    dock.querySelector<HTMLButtonElement>('.dock-slideout__pin')!.click();
    await settle();
    expect(announcement()).toBe('Draw pinned.');
  });
});

describe('maximise and restore (#507 §5.6)', () => {
  /** The app asks for the button on Draw and on a document; Modify has none, and keeps the gestures. */
  const WITH_BUTTONS: Record<string, DockPaneOptions> = {
    ...PANES,
    draw: { ...PANES['draw'], maximizeButton: true },
    notes: { title: 'Notes', maximizeButton: true },
    readme: { title: 'Readme' },
  };
  const TREE: DockLayout = {
    root: {
      kind: 'split',
      direction: 'horizontal',
      children: [
        { kind: 'stack', panes: ['draw'] },
        { kind: 'stack', panes: ['notes', 'readme'], activePane: 'notes' },
        { kind: 'stack', panes: ['modify'] },
      ],
    },
    floating: [{ bounds: { left: 10, top: 10, width: 200, height: 150 }, root: { kind: 'stack', panes: ['organise'] } }],
    toolbars: { top: [{ panes: ['standard'] }] },
  };
  const mountTree = async (layout: DockLayout = structuredClone(TREE)) => {
    await mount(layout);
    dock.panes = WITH_BUTTONS;
    await settle();
  };
  const buttonOf = (scope: Element) => scope.querySelector<HTMLButtonElement>('.dock-maximize');

  it('names the button for what a press does, with no pressed state, where the app asks for it', async () => {
    await mountTree();
    const button = buttonOf(stackOf('draw').querySelector('.dock-caption')!)!;
    expect(button.getAttribute('aria-label')).toBe('Maximize Draw');
    expect(button.hasAttribute('aria-pressed')).toBe(false);
    expect(button.disabled).toBe(false);
    // A document's button sits at the strip's end, outside the tablist.
    const strip = buttonOf(stackOf('notes'))!;
    expect(strip.classList).toContain('dock-stack__maximize');
    expect(strip.closest('[role="tablist"]')).toBeNull();
    expect(strip.getAttribute('aria-label')).toBe('Maximize Notes');
    expect(buttonOf(stackOf('modify'))).toBeNull();
    button.click();
    await settle();
    expect(buttonOf(stackOf('draw').querySelector('.dock-caption')!)!.getAttribute('aria-label')).toBe('Restore Draw');
    expect(announcement()).toBe('Draw maximized.');
  });

  it('marks the docked area and the maximised stack, which the sheet keys on to hide the rest', async () => {
    await mountTree();
    buttonOf(stackOf('notes'))!.click();
    await settle();
    expect(dock.querySelector('.dock-docked')!.getAttribute('data-maximized')).toBe('true');
    expect(stackOf('notes').getAttribute('data-maximized')).toBe('true');
    expect(stackOf('draw').hasAttribute('data-maximized')).toBe(false);
  });

  it('takes what a maximised window covers out of both trees with inert, never the window itself', async () => {
    await mountTree();
    const window = dock.querySelector<HTMLElement>('.dock-floating')!;
    window.querySelector<HTMLElement>('.dock-floating__chrome')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await settle();
    expect(window.getAttribute('data-maximized')).toBe('true');
    expect(window.hasAttribute('inert')).toBe(false);
    expect(dock.querySelector('.dock-docked')!.hasAttribute('inert')).toBe(true);
    expect(dock.querySelector('.dock-tray[data-side="top"]')!.closest('[inert]')).toBeNull();
  });

  it('renders the pane menu as a named menu of menu items with one tab stop, and returns focus on Escape', async () => {
    await mountTree();
    const tab = dock.querySelector<HTMLElement>('.dock-tab[data-pane="readme"]')!;
    tab.focus();
    key(tab, 'F10', { shiftKey: true });
    await settle();
    const menu = dock.querySelector<HTMLElement>('.dock-menu')!;
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.getAttribute('aria-label')).toBe('Readme');
    const items = [...menu.querySelectorAll<HTMLElement>('.dock-menu__item')];
    expect(items.every((item) => item.getAttribute('role') === 'menuitem')).toBe(true);
    expect(items.map((item) => item.tabIndex)).toEqual([0, ...items.slice(1).map(() => -1)]);
    expect(document.activeElement).toBe(items[0]);
    key(items[0], 'End');
    await settle();
    expect(document.activeElement).toBe(items.at(-1));
    key(items.at(-1)!, 'Escape');
    await settle();
    expect(dock.querySelector('.dock-menu')).toBeNull();
    expect(document.activeElement).toBe(tab);
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { html } from 'lit';
import { showDockPane } from './index';
import type { MpDockManager } from './generated';
import type { DockLayout, DockLayoutSnapshot, DockPaneOptions } from '@mintplayer/ui-core/dock';

/**
 * Maximise and restore (#507) on the generated Lit front: the gestures (double-click, Shift+Alt+Enter, the button,
 * the menu), what they write into the layout, and the attributes the sheet keys on. jsdom has no layout, so the boxes
 * (S1, S2) and the drag that restores a window are covered by the e2e.
 */
const PANES: Record<string, DockPaneOptions> = {
  editor: { title: 'Editor', maximizeButton: true },
  readme: { title: 'Readme' },
  locked: { title: 'Locked', maximizable: false },
  draw: { title: 'Draw', kind: 'tool', maximizeButton: true },
  modify: { title: 'Modify', kind: 'tool' },
  props: { title: 'Properties', kind: 'tool' },
  output: { title: 'Output', kind: 'tool' },
  bar: { title: 'Bar', kind: 'toolbar' },
};

const LAYOUT: DockLayout = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 3],
    children: [
      { kind: 'stack', panes: ['draw', 'modify'], activePane: 'draw' },
      { kind: 'stack', panes: ['editor', 'readme'], activePane: 'editor' },
    ],
  },
  floating: [
    { bounds: { left: 40, top: 40, width: 300, height: 200 }, root: { kind: 'stack', panes: ['props'] } },
    { bounds: { left: 80, top: 80, width: 300, height: 200 }, root: { kind: 'stack', panes: ['output'] } },
  ],
  toolbars: { top: [{ panes: ['bar'] }] },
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
  // On from the start: a pane the front has not rendered yet is only an error when a frame later it still is not.
  dock.debugLayoutIntegrity = true;
  dock.paneRenderer = ({ pane }) => html`<input class="content" data-content=${pane} />`;
  document.body.appendChild(dock);
  await settle();
  return dock;
}

afterEach(() => {
  dock?.remove();
  document.body.innerHTML = '';
});

function record<T>(type: string): T[] {
  const seen: T[] = [];
  dock.addEventListener(type, (e) => seen.push((e as CustomEvent<T>).detail));
  return seen;
}

const tab = (pane: string) => dock.querySelector<HTMLButtonElement>(`.dock-tab[data-pane="${pane}"]`)!;
const content = (pane: string) => dock.querySelector<HTMLInputElement>(`[data-content="${pane}"]`)!;
const stackOf = (pane: string) => dock.querySelector<HTMLElement>(`.dock-stack[data-active-pane="${pane}"]`)!;
const docked = () => dock.querySelector<HTMLElement>('.dock-docked')!;
const windowOf = (pane: string) => dock.querySelector<HTMLElement>(`.dock-floating [data-pane="${pane}"]`)!.closest<HTMLElement>('.dock-floating')!;
const menu = () => dock.querySelector<HTMLElement>('.dock-menu');
const menuItems = () => [...dock.querySelectorAll<HTMLButtonElement>('.dock-menu__item')];
const status = () => dock.querySelector('[role="status"]')!.textContent!.trim();
const dblclick = (el: Element) => el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
const shortcut = (el: Element) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, altKey: true, bubbles: true, cancelable: true }));
const key = (el: Element, name: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));

describe('maximise and restore a docked stack (#507)', () => {
  it('maximises on a double-click on a tab, and a second one gives back the same layout', async () => {
    await mount();
    const start = dock.captureLayout();
    const changes = record<DockLayoutSnapshot>('layoutchange');
    dblclick(tab('editor'));
    await settle();
    expect(changes.at(-1)!.maximized).toBe('editor');
    expect(docked().dataset['maximized']).toBe('true');
    expect(stackOf('editor').dataset['maximized']).toBe('true');
    expect(stackOf('draw').hasAttribute('data-maximized')).toBe(false);
    expect(status()).toBe('Editor maximized.');
    dblclick(tab('editor'));
    await settle();
    expect(changes.at(-1)!.maximized).toBeUndefined();
    expect(changes.at(-1)!.root).toEqual(start.root);
    expect(docked().hasAttribute('data-maximized')).toBe(false);
    expect(status()).toBe('Editor restored.');
  });

  it("maximises a tool stack on a double-click on its caption's title", async () => {
    await mount();
    dblclick(stackOf('draw').querySelector('.dock-caption__title')!);
    await settle();
    expect(stackOf('draw').dataset['maximized']).toBe('true');
    expect(dock.captureLayout().maximized).toBe('draw');
  });

  it('toggles with Shift+Alt+Enter from the content, unless the app takes the chord', async () => {
    await mount();
    shortcut(content('editor'));
    await settle();
    expect(stackOf('editor').dataset['maximized']).toBe('true');
    content('editor').addEventListener('keydown', (e) => e.preventDefault(), { once: true });
    shortcut(content('editor'));
    await settle();
    expect(stackOf('editor').dataset['maximized']).toBe('true');
    shortcut(content('editor'));
    await settle();
    expect(stackOf('editor').hasAttribute('data-maximized')).toBe(false);
  });

  it('refuses a stack with a pane that may not maximise, and a stack that is the whole tree', async () => {
    await mount({ root: { kind: 'split', direction: 'horizontal', children: [{ kind: 'stack', panes: ['editor', 'locked'] }, { kind: 'stack', panes: ['readme'] }] } });
    const changes = record<DockLayoutSnapshot>('layoutchange');
    dblclick(tab('editor'));
    shortcut(tab('editor'));
    await settle();
    expect(changes).toHaveLength(0);
    dock.layout = { root: { kind: 'stack', panes: ['editor', 'readme'] } };
    await settle();
    dblclick(tab('editor'));
    await settle();
    expect(changes).toHaveLength(0);
    expect(docked().hasAttribute('data-maximized')).toBe(false);
  });

  it('keeps the maximise when a tab of the stack closes, on a stack-mate (Q3)', async () => {
    await mount();
    dblclick(tab('readme'));
    await settle();
    tab('readme').focus();
    key(tab('readme'), 'Delete');
    await settle();
    expect(dock.captureLayout().maximized).toBe('editor');
    expect(stackOf('editor').dataset['maximized']).toBe('true');
  });

  it('restores first when move mode starts on the maximised stack, so every stack is a target', async () => {
    await mount();
    dblclick(tab('editor'));
    await settle();
    tab('readme').focus();
    key(tab('readme'), 'm');
    await settle();
    expect(dock.captureLayout().maximized).toBeUndefined();
    key(tab('readme'), 'ArrowRight');
    await settle();
    expect(status()).toContain('Draw');
    key(tab('readme'), 'Escape');
  });

  it('offers only the maximised stack of the docked ones to move mode from a window', async () => {
    await mount();
    dblclick(tab('editor'));
    await settle();
    const title = windowOf('props').querySelector<HTMLElement>('.dock-floating__title')!;
    title.focus();
    key(title, 'm');
    await settle();
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      key(title, 'ArrowRight');
      await settle();
      seen.push(status());
    }
    key(title, 'Escape');
    expect(seen.some((text) => text.includes('Editor'))).toBe(true);
    expect(seen.some((text) => text.includes('Draw'))).toBe(false);
  });

  it('keeps the maximise on a move into the middle of the maximised stack, and restores it on one beside it (Q7)', async () => {
    await mount();
    dblclick(tab('editor'));
    await settle();
    const titleOf = (pane: string) => windowOf(pane).querySelector<HTMLElement>('.dock-floating__title')!;
    titleOf('props').focus();
    key(titleOf('props'), 'm');
    key(titleOf('props'), 'ArrowRight');
    await settle();
    expect(status()).toContain('Center of Editor');
    key(titleOf('props'), 'Enter');
    await settle();
    expect(dock.captureLayout().maximized).toBe('editor');
    expect(stackOf('props').dataset['maximized']).toBe('true');

    titleOf('output').focus();
    key(titleOf('output'), 'm');
    key(titleOf('output'), 'ArrowRight');
    key(titleOf('output'), 'ArrowRight');
    await settle();
    expect(status()).toMatch(/^(Top|Right|Bottom|Left) of /);
    key(titleOf('output'), 'Enter');
    await settle();
    expect(dock.captureLayout().maximized).toBeUndefined();
    expect(docked().hasAttribute('data-maximized')).toBe(false);
  });

  it('restores first when move mode docks a pane along an outer edge (Shift+L)', async () => {
    await mount();
    dblclick(tab('editor'));
    await settle();
    const title = windowOf('props').querySelector<HTMLElement>('.dock-floating__title')!;
    title.focus();
    key(title, 'm');
    key(title, 'L', { shiftKey: true });
    await settle();
    const layout = dock.captureLayout();
    expect(layout.maximized).toBeUndefined();
    expect(JSON.stringify(layout.root)).toContain('"props"');
  });
});

describe('maximise and restore a floating window (#507)', () => {
  it('fills the docked area on a double-click on its caption: no resizers, and what it covers is inert', async () => {
    await mount();
    dblclick(windowOf('props').querySelector('.dock-floating__chrome')!);
    await settle();
    const props = windowOf('props');
    expect(props.dataset['maximized']).toBe('true');
    expect(props.querySelectorAll('.dock-floating__resizer')).toHaveLength(0);
    expect(props.hasAttribute('inert')).toBe(false);
    // It comes to the top: the docked area and the window below it are covered, the tray never.
    expect(docked().hasAttribute('inert')).toBe(true);
    expect(windowOf('output').hasAttribute('inert')).toBe(true);
    expect(dock.querySelector('.dock-tray')!.closest('[inert]')).toBeNull();
    expect(dock.captureLayout().floating[0]).toMatchObject({ maximized: true, bounds: { left: 40, top: 40, width: 300, height: 200 } });
  });

  it('restores on a second double-click, to the same bounds', async () => {
    await mount();
    const chrome = () => windowOf('props').querySelector('.dock-floating__chrome')!;
    dblclick(chrome());
    await settle();
    dblclick(chrome());
    await settle();
    const window = dock.captureLayout().floating[0];
    expect(window.maximized).toBeUndefined();
    expect(window.bounds).toEqual({ left: 40, top: 40, width: 300, height: 200 });
    expect(docked().hasAttribute('inert')).toBe(false);
    expect(windowOf('output').hasAttribute('inert')).toBe(false);
  });

  it('moves focus out of what it covers, into the window (D11)', async () => {
    await mount();
    content('editor').focus();
    dock.layout = { ...dock.captureLayout(), floating: dock.captureLayout().floating.map((w, i) => (i === 0 ? { ...w, maximized: true, zIndex: 50 } : w)) };
    await settle();
    expect(windowOf('props').contains(document.activeElement)).toBe(true);
  });

  it('restores the windows covering a docked pane the app shows (Q9)', async () => {
    await mount();
    dblclick(windowOf('props').querySelector('.dock-floating__chrome')!);
    await settle();
    dock.layout = showDockPane(dock.captureLayout(), 'readme', PANES);
    await settle();
    expect(dock.captureLayout().floating[0].maximized).toBeUndefined();
    expect(docked().hasAttribute('inert')).toBe(false);
  });
});

describe('the pane menu (#507 S5)', () => {
  it('opens on a right-click on a tab, with what the pane allows, and focuses its first item', async () => {
    await mount();
    tab('readme').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
    await settle();
    expect(menuItems().map((item) => item.textContent!.trim())).toEqual(['Maximize', 'Move', 'Float', 'Close']);
    expect(document.activeElement).toBe(menuItems()[0]);
  });

  it('opens on Shift+F10, closes on Escape and gives the focus back to the tab', async () => {
    await mount();
    tab('editor').focus();
    key(tab('editor'), 'F10', { shiftKey: true });
    await settle();
    expect(menu()).not.toBeNull();
    key(menuItems()[0], 'ArrowDown');
    expect(document.activeElement).toBe(menuItems()[1]);
    key(document.activeElement!, 'Escape');
    await settle();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(tab('editor'));
  });

  it('maximises and restores from its first item, whose words follow the state', async () => {
    await mount();
    tab('editor').focus();
    key(tab('editor'), 'ContextMenu');
    await settle();
    menuItems()[0].click();
    await settle();
    expect(stackOf('editor').dataset['maximized']).toBe('true');
    expect(document.activeElement).toBe(tab('editor'));
    key(tab('editor'), 'ContextMenu');
    await settle();
    expect(menuItems()[0].textContent!.trim()).toBe('Restore');
  });

  it('floats, auto-hides and closes a pane', async () => {
    await mount();
    const changes = record<DockLayoutSnapshot>('layoutchange');
    const run = async (pane: string, command: string) => {
      tab(pane).focus();
      key(tab(pane), 'F10', { shiftKey: true });
      await settle();
      dock.querySelector<HTMLButtonElement>(`.dock-menu__item[data-command="${command}"]`)!.click();
      await settle();
    };
    await run('readme', 'float');
    expect(changes.at(-1)!.floating.some((w) => w.root?.kind === 'stack' && w.root.panes.includes('readme'))).toBe(true);
    await run('modify', 'autoHide');
    expect(changes.at(-1)!.autoHidden?.some((group) => group.panes.includes('modify'))).toBe(true);
    await run('editor', 'close');
    expect(JSON.stringify(changes.at(-1)!.root)).not.toContain('"editor"');
  });

  it('has no Maximize for a pane that may not', async () => {
    await mount({ ...structuredClone(LAYOUT), root: { kind: 'split', direction: 'horizontal', children: [{ kind: 'stack', panes: ['locked'] }, { kind: 'stack', panes: ['editor'] }] } });
    tab('locked').focus();
    key(tab('locked'), 'F10', { shiftKey: true });
    await settle();
    expect(menuItems().map((item) => item.dataset['command'])).toEqual(['move', 'float', 'close']);
  });
});

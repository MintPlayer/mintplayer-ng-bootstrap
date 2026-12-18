import { afterEach, describe, expect, it, vi } from 'vitest';
import { html } from 'lit';
import { dockGoBack, dockGoForward, showDockPane } from './index';
import type { MpDockManager } from './generated';
import type {
  DockLayout,
  DockLayoutSnapshot,
  DockPaneActivatedEventDetail,
  DockPaneOptions,
  DockPanesClosedEventDetail,
  DockSplitNode,
} from '@mintplayer/ui-core/dock';

/**
 * The generated Lit front of the dock manager (#437 D10). The template renders
 * the layout tree; pane content is teleported into core-owned hosts, which the
 * core seats in the active stack's panel and parks otherwise. jsdom has no
 * layout, so geometry (splitter weights, intersections, drops) is covered by
 * the core specs and e2e; these specs cover structure, ARIA and commands.
 */
const LAYOUT: DockLayout = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 2],
    children: [
      { kind: 'stack', panes: ['explorer', 'search'], activePane: 'explorer' },
      { kind: 'stack', panes: ['editor'] },
    ],
  },
};

const PANES: Record<string, DockPaneOptions> = {
  explorer: { title: 'Explorer' },
  search: { title: 'Search' },
  editor: { title: 'Editor' },
  draw: { title: 'Draw', kind: 'tool' },
  modify: { title: 'Modify', kind: 'tool' },
  organise: { title: 'Organise', kind: 'tool' },
  bar: { title: 'Bar', kind: 'toolbar' },
};

let dock: MpDockManager;

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Two passes: the first client render, then the hydrated one (tabs enable once live). */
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
  dock.paneRenderer = ({ pane }) => html`<input class="content" data-content=${pane} />`;
  document.body.appendChild(dock);
  await settle();
  return dock;
}

afterEach(() => {
  dock?.remove();
  document.body.innerHTML = '';
});

const tab = (pane: string) => dock.querySelector<HTMLButtonElement>(`.dock-tab[data-pane="${pane}"]`)!;
const content = (pane: string) => dock.querySelector<HTMLInputElement>(`[data-content="${pane}"]`)!;
const panelOf = (pane: string) => content(pane).closest<HTMLElement>('[data-dock-pane-body]');
const floating = () => [...dock.querySelectorAll<HTMLElement>('.dock-floating')];

function record<T>(type: string): T[] {
  const seen: T[] = [];
  dock.addEventListener(type, (e) => seen.push((e as CustomEvent<T>).detail));
  return seen;
}

const key = (el: Element, name: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));

describe('mp-dock-manager', () => {
  it('renders a labelled region with one tablist per stack', async () => {
    await mount();
    const root = dock;
    expect(root.getAttribute('role')).toBe('region');
    expect(root.getAttribute('aria-label')).toBeTruthy();
    expect(dock.querySelectorAll('[role="tablist"]')).toHaveLength(2);
    expect(dock.querySelector('mp-splitter')).not.toBeNull();
    expect([...dock.querySelectorAll('.dock-tab[data-pane]')].map((t) => t.textContent!.trim())).toEqual(['Explorer', 'Search', 'Editor']);
  });

  it('marks the active tab and links it to its panel', async () => {
    await mount();
    expect(tab('explorer').getAttribute('aria-selected')).toBe('true');
    expect(tab('explorer').tabIndex).toBe(0);
    expect(tab('search').getAttribute('aria-selected')).toBe('false');
    expect(tab('search').tabIndex).toBe(-1);
    const panel = document.getElementById(tab('explorer').getAttribute('aria-controls')!)!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(tab('explorer').id);
  });

  it('seats active panes in their panel and parks the rest', async () => {
    await mount();
    expect(panelOf('explorer')?.dataset['dockPaneBody']).toBe('explorer');
    expect(panelOf('editor')?.dataset['dockPaneBody']).toBe('editor');
    expect(panelOf('search')).toBeNull();
    expect(content('search').closest('.dock-parking')).not.toBeNull();
  });

  it('activates a tab on click, keeping the pane content alive', async () => {
    await mount();
    const changes = record<DockLayoutSnapshot>('layoutchange');
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    const searchInput = content('search');
    searchInput.value = 'typed';
    tab('search').click();
    await settle();
    expect(tab('search').getAttribute('aria-selected')).toBe('true');
    expect(tab('explorer').getAttribute('aria-selected')).toBe('false');
    expect(activated.map((d) => d.pane)).toEqual(['search']);
    expect(changes).toHaveLength(1);
    expect(content('search')).toBe(searchInput);
    expect(content('search').value).toBe('typed');
    expect(panelOf('search')?.dataset['dockPaneBody']).toBe('search');
    expect(content('explorer').closest('.dock-parking')).not.toBeNull();
  });

  it('roves and activates with the arrow keys', async () => {
    await mount();
    tab('explorer').focus();
    key(tab('explorer'), 'ArrowRight');
    await settle();
    expect(tab('search').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('search'));
    key(tab('search'), 'ArrowRight');
    await settle();
    expect(tab('explorer').getAttribute('aria-selected')).toBe('true');
  });

  it('tears a pane off with M then F, and closes the floating window', async () => {
    await mount();
    const changes = record<DockLayoutSnapshot>('layoutchange');
    tab('search').focus();
    key(tab('search'), 'm');
    key(tab('search'), 'f');
    await settle();
    expect(changes.at(-1)!.floating).toHaveLength(1);
    expect(floating()).toHaveLength(1);
    const win = floating()[0];
    expect(win.getAttribute('role')).toBe('dialog');
    expect(win.querySelector('.dock-tab[data-pane="search"]')).not.toBeNull();
    expect(dock.layout?.floating).toHaveLength(1);
    win.querySelector<HTMLButtonElement>('.dock-floating__close')!.click();
    await settle();
    expect(floating()).toHaveLength(0);
    expect(changes.at(-1)!.floating).toHaveLength(0);
  });

  it('cancels move mode with Escape without changing the layout', async () => {
    await mount();
    const changes = record<DockLayoutSnapshot>('layoutchange');
    tab('search').focus();
    key(tab('search'), 'm');
    key(tab('search'), 'Escape');
    key(tab('search'), 'f');
    await settle();
    expect(changes).toHaveLength(0);
    expect(floating()).toHaveLength(0);
  });

  it('adopts a layout assigned from outside', async () => {
    await mount();
    dock.layout = { root: { kind: 'stack', panes: ['editor', 'explorer'], activePane: 'editor' } };
    await settle();
    expect(dock.querySelector('mp-splitter')).toBeNull();
    expect([...dock.querySelectorAll('.dock-tab[data-pane]')].map((t) => t.getAttribute('data-pane'))).toEqual(['editor', 'explorer']);
    expect(panelOf('editor')?.dataset['dockPaneBody']).toBe('editor');
    // A pane that leaves the layout keeps its content alive, parked out of sight.
    expect(content('search').closest('.dock-parking')).not.toBeNull();
  });

  it('captures a detached copy of the layout', async () => {
    await mount();
    const snapshot = dock.captureLayout();
    expect(snapshot.floating).toEqual([]);
    expect(snapshot.root).toMatchObject({ kind: 'split', direction: 'horizontal' });
    (snapshot.root as { direction: string }).direction = 'vertical';
    expect(dock.captureLayout().root).toMatchObject({ direction: 'horizontal' });
  });

  it('localizes its name through labels', async () => {
    await mount();
    dock.labels = { dock: 'Werkruimte' };
    await settle();
    expect(dock.getAttribute('aria-label')).toBe('Werkruimte');
  });
});

describe('a layout that changes only its weights (#474 gap 8)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** jsdom lays nothing out: give every splitter a width, so the dock can turn weights into pixels. */
  const stubSplitterWidth = (width: number) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('splitter') ? new DOMRect(0, 0, width, 400) : new DOMRect(0, 0, 0, 0);
    });
  const paneWidths = () =>
    [...dock.querySelectorAll<HTMLElement>('.splitter-pane')].map((pane) => Math.round(parseFloat(pane.style.width)));

  it('moves the dividers', async () => {
    stubSplitterWidth(900);
    await mount();
    expect(paneWidths()).toEqual([300, 600]);
    dock.layout = { root: { ...(structuredClone(LAYOUT).root as object), sizes: [2, 1] } as DockLayout['root'] };
    await settle();
    expect(paneWidths()).toEqual([600, 300]);
  });
});

describe('every docked pane resizes (#493)', () => {
  afterEach(() => vi.restoreAllMocks());

  const SIZED: Record<string, DockPaneOptions> = { ...PANES, draw: { title: 'Draw', kind: 'tool', size: 'auto' } };
  const beside = (sizes?: number[]): DockLayout => ({
    root: {
      kind: 'split',
      direction: 'horizontal',
      ...(sizes ? { sizes } : {}),
      children: [
        { kind: 'stack', panes: ['draw'] },
        { kind: 'stack', panes: ['editor'] },
      ],
    },
  });

  async function mountSized(layout: DockLayout): Promise<void> {
    dock = document.createElement('mp-dock-manager') as MpDockManager;
    dock.layout = layout;
    dock.panes = SIZED;
    dock.paneRenderer = ({ pane }) => html`<input class="content" data-content=${pane} />`;
    document.body.appendChild(dock);
    await settle();
  }

  it('locks nothing in a layout with weights: no panel keeps a size, no divider is inert', async () => {
    await mountSized(beside([1, 3]));
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(0);
    expect(dock.querySelectorAll('.splitter-divider[data-inert]')).toHaveLength(0);
    expect(dock.querySelector('.splitter-divider[tabindex="0"]')).not.toBeNull();
  });

  it('fits a sized pane once in a split with no weights, then keeps it as a weight', async () => {
    // jsdom lays nothing out: a 900px splitter whose content-sized panel measures 120px.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('splitter')) return new DOMRect(0, 0, 900, 400);
      if (this.classList.contains('splitter-pane') && this.hasAttribute('data-size')) return new DOMRect(0, 0, 120, 400);
      return new DOMRect(0, 0, 0, 0);
    });
    await mountSized(beside());
    await settle();
    const sizes = ((dock.layout as DockLayoutSnapshot).root as DockSplitNode).sizes;
    expect(sizes).toHaveLength(2);
    expect(sizes![0] / (sizes![0] + sizes![1])).toBeCloseTo(120 / 900, 3);
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(0);
    expect(dock.querySelectorAll('.splitter-divider[data-inert]')).toHaveLength(0);
  });
});

/**
 * Holds the animation frames back: `release` runs those asked for so far and not cancelled, as a browser would,
 * and hands the next ones to jsdom again. Its ids start far above jsdom's, so a late cancel hits nothing of jsdom's.
 */
const holdFrames = () => {
  const held = new Map<number, FrameRequestCallback>();
  let id = 1_000_000;
  const request = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    held.set(++id, callback);
    return id;
  });
  const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((frame) => void held.delete(frame));
  return () => {
    request.mockRestore();
    cancel.mockRestore();
    const due = [...held.values()];
    held.clear();
    due.map((callback) => callback(performance.now()));
  };
};

/**
 * Holds the dock's render of the state a new layout leaves, until the returned function runs: the update that
 * delivers the input passes, the one the core's state change asks for waits. So the dock's frame runs before the
 * front has rendered the layout, as it does in React (a render in a later task) and can in zoneless Angular (a
 * timer raced against a frame). `passes` is how many updates go through first: none, to hold the next state change.
 */
const holdRender = (passes = 1) => {
  const element = dock as unknown as { scheduleUpdate(): unknown };
  const own = element.scheduleUpdate.bind(element);
  let open!: () => void;
  const gate = new Promise<void>((resolve) => (open = resolve));
  let updates = 0;
  element.scheduleUpdate = () => {
    updates += 1;
    if (updates <= passes) return own();
    return gate.then(() => {
      delete (element as Partial<typeof element>).scheduleUpdate;
      return own();
    });
  };
  return open;
};

/** Lets the pending updates run without a frame: Lit updates in microtasks. */
const microtasks = () => new Promise((resolve) => setTimeout(resolve));

describe('a split the app gives late is fitted once it is on screen (#498)', () => {
  afterEach(() => vi.restoreAllMocks());

  const SIZED: Record<string, DockPaneOptions> = {
    ...PANES,
    draw: { title: 'Draw', kind: 'tool', size: 'auto' },
    modify: { title: 'Modify', kind: 'tool', size: 'auto' },
  };
  const ALONE: DockLayout = { root: { kind: 'stack', panes: ['editor'] } };
  const beside = (pane: string): DockLayout => ({
    root: { kind: 'split', direction: 'horizontal', children: [{ kind: 'stack', panes: [pane] }, { kind: 'stack', panes: ['editor'] }] },
  });

  /** jsdom lays nothing out: a 900px splitter, whose content-sized panel measures the stack it holds. */
  const stubLayout = (widths: Record<string, number>) =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('splitter')) return new DOMRect(0, 0, 900, 400);
      if (this.classList.contains('splitter-pane') && this.hasAttribute('data-size')) {
        const pane = this.querySelector('[data-pane]')?.getAttribute('data-pane') ?? '';
        return new DOMRect(0, 0, widths[pane] ?? 0, 400);
      }
      return new DOMRect(0, 0, 0, 0);
    });

  async function mountWith(layout: DockLayout, options: { settled: boolean }): Promise<void> {
    dock = document.createElement('mp-dock-manager') as MpDockManager;
    dock.layout = layout;
    dock.panes = SIZED;
    dock.paneRenderer = ({ pane }) => html`<input class="content" data-content=${pane} />`;
    document.body.appendChild(dock);
    if (options.settled) await settle();
    else for (let i = 0; i < 4; i += 1) await microtasks();
  }

  const share = () => {
    const sizes = ((dock.layout as DockLayoutSnapshot).root as DockSplitNode).sizes ?? [];
    return sizes.length === 2 ? sizes[0] / (sizes[0] + sizes[1]) : NaN;
  };

  it('fits it though the dock looks before the front has rendered it (D1)', async () => {
    stubLayout({ draw: 120 });
    await mountWith(ALONE, { settled: true });
    const releaseFrames = holdFrames();
    const releaseRender = holdRender();
    dock.layout = beside('draw');
    await microtasks();
    // The core has the split and asked for a frame; the front has not rendered it yet.
    expect(dock.querySelector('.dock-split')).toBeNull();
    releaseFrames();
    releaseRender();
    await settle();
    await settle();
    expect(share()).toBeCloseTo(120 / 900, 3);
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(0);
  });

  it('measures the split that shows the layout, not the one before it at the same place (D2)', async () => {
    stubLayout({ modify: 120, draw: 200 });
    // Modify is being fitted, and its frame has not run yet.
    const releaseFrames = holdFrames();
    await mountWith(beside('modify'), { settled: false });
    expect(dock.querySelector('.splitter-pane[data-size] [data-pane="modify"]')).not.toBeNull();
    const releaseRender = holdRender();
    dock.layout = beside('draw');
    await microtasks();
    // The frame runs while the old split, Modify content-sized in it, still stands where the new one goes.
    releaseFrames();
    releaseRender();
    await settle();
    await settle();
    expect(share()).toBeCloseTo(200 / 900, 3);
  });

  it('does nothing in a frame it asked for before it was removed', async () => {
    // A frame queued by a torn-down attach would push its weights into splitters the next attach owns (a
    // moved element) and re-arm timers the disposer cleared: it is that attach's work, and goes with it.
    const rects = stubLayout({ modify: 120 });
    const releaseFrames = holdFrames();
    await mountWith(beside('modify'), { settled: false });
    expect(dock.querySelector('.splitter-pane[data-size] [data-pane="modify"]')).not.toBeNull();

    dock.remove();
    const measured = rects.mock.calls.length;
    releaseFrames();

    expect(rects.mock.calls.length).toBe(measured);
  });

  it('hands out a split it has not fitted yet without weights, so a layout kept from it is fitted again (D4)', async () => {
    stubLayout({ draw: 120 });
    const releaseFrames = holdFrames();
    await mountWith(beside('draw'), { settled: false });
    // Captured (or saved) before the fit has measured anything: no weights the app did not give.
    expect((dock.captureLayout().root as DockSplitNode).sizes).toBeUndefined();
    expect(((dock.layout as DockLayoutSnapshot).root as DockSplitNode).sizes).toBeUndefined();
    releaseFrames();
    await settle();
    expect(share()).toBeCloseTo(120 / 900, 3);
  });

  it("fits a split that went through the dock's own helpers, as Mercator's showDockPane (D4)", async () => {
    stubLayout({ draw: 120 });
    await mountWith(ALONE, { settled: true });
    dock.layout = showDockPane(beside('draw'), 'draw', SIZED);
    await settle();
    expect(share()).toBeCloseTo(120 / 900, 3);
  });
});

describe('a tool stack where another panel stood (#511)', () => {
  afterEach(() => vi.restoreAllMocks());

  const SIZED: Record<string, DockPaneOptions> = {
    ...PANES,
    draw: { title: 'Draw', kind: 'tool', size: 'auto' },
    modify: { title: 'Modify', kind: 'tool', size: 'auto' },
    fixed: { title: 'Fixed', kind: 'tool', size: 320 },
  };
  const stack = (pane: string): DockSplitNode['children'][number] => ({ kind: 'stack', panes: [pane] });
  const row = (children: DockSplitNode['children'], sizes?: number[]): DockLayout => ({
    root: { kind: 'split', direction: 'horizontal', ...(sizes ? { sizes } : {}), children },
  });
  const column = (...panes: string[]): DockSplitNode => ({ kind: 'split', direction: 'vertical', children: panes.map(stack) });

  const ownPx = (el: HTMLElement, axis: 'width' | 'height') => parseFloat(el.style[axis]) || 0;
  /**
   * jsdom lays nothing out, so this does what the browser does with a content-sized panel: an inline size wins over the
   * content. Every row is 900px wide and every column 400px high. Draw asks for 120px across. Modify wraps: 75px high
   * in a column of 300px or more, 123px in a narrower one.
   */
  const stubLayout = () =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('splitter')) return new DOMRect(0, 0, 900, 400);
      if (!this.classList.contains('splitter-pane')) return new DOMRect(0, 0, 0, 0);
      const pane = this.hasAttribute('data-size') ? (this.querySelector('[data-pane]')?.getAttribute('data-pane') ?? '') : '';
      const around = this.parentElement?.closest<HTMLElement>('.splitter-pane');
      const wide = !around || ownPx(around, 'width') >= 300;
      const own = { draw: [120, 0], fixed: [320, 0], modify: [0, wide ? 75 : 123] }[pane] ?? [0, 0];
      return new DOMRect(0, 0, ownPx(this, 'width') || own[0], ownPx(this, 'height') || own[1]);
    });

  async function mountWith(layout: DockLayout): Promise<void> {
    dock = document.createElement('mp-dock-manager') as MpDockManager;
    dock.layout = layout;
    dock.panes = SIZED;
    dock.paneRenderer = ({ pane }) => html`<input class="content" data-content=${pane} />`;
    document.body.appendChild(dock);
    await settle();
    await settle();
  }
  const root = () => (dock.layout as DockLayoutSnapshot).root as DockSplitNode;
  const widths = () =>
    [...dock.querySelector('.dock-split > .splitter')!.querySelectorAll<HTMLElement>(':scope > .splitter-panel > .splitter-pane')].map((pane) => pane.style.width);

  it.each([
    ['narrower', [1, 14], 'draw', 120],
    ['wider', [1, 1], 'draw', 120],
    ['wider, at a fixed size', [1, 1], 'fixed', 320],
    ['narrower, at a fixed size', [1, 14], 'fixed', 320],
  ])('gets the size of its own content, not of a panel that was %s (D1)', async (_, before, pane, px) => {
    stubLayout();
    await mountWith(row([stack('explorer'), stack('editor')], before));
    dock.layout = row([stack(pane), stack('editor')]);
    await settle();
    await settle();
    expect(root().sizes![0]).toBeCloseTo(px / 900, 3);
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(0);
  });

  it('is measured in a nested split once the split around it has its weights on screen (D2)', async () => {
    stubLayout();
    // The column starts at 90px and ends at 390: Draw takes 120 of 900 and the other two share the rest.
    await mountWith(row([stack('explorer'), stack('editor'), column('search', 'settings')], [1, 8, 1]));
    dock.layout = row([stack('draw'), stack('editor'), column('modify', 'settings')]);
    await settle();
    await settle();
    await settle();
    expect(root().sizes!.map((s) => Math.round(s * 900))).toEqual([120, 390, 390]);
    expect((root().children[2] as DockSplitNode).sizes![0]).toBeCloseTo(75 / 400, 3);
  });

  it('shows the weights the fit stored, though the front renders the end of the fit late (D3)', async () => {
    stubLayout();
    const releaseFit = holdFrames();
    dock = document.createElement('mp-dock-manager') as MpDockManager;
    dock.layout = row([stack('draw'), stack('editor')]);
    dock.panes = SIZED;
    document.body.appendChild(dock);
    for (let i = 0; i < 4; i += 1) await microtasks();
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(1);

    // The fit stores its weights; its render waits, and the dock's next frame runs first.
    const releaseRender = holdRender(0);
    releaseFit();
    for (let i = 0; i < 3; i += 1) await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(1);
    const releaseRest = holdFrames();
    releaseRender();
    for (let i = 0; i < 4; i += 1) await microtasks();
    const shown = widths();
    releaseRest();
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(0);
    expect(shown).toEqual(['120px', '780px']);
  });
});

describe('a split nested in one that runs the same way (#504)', () => {
  afterEach(() => vi.restoreAllMocks());

  const SIZED: Record<string, DockPaneOptions> = { ...PANES, draw: { title: 'Draw', kind: 'tool', size: 'auto' } };
  type Node = DockLayoutSnapshot['root'];
  const shape = (node: Node): string =>
    node === null
      ? 'null'
      : node.kind === 'stack'
        ? node.panes.join('+')
        : `${node.direction[0]}${node.sizes ? `[${node.sizes.map((s) => +s.toFixed(3)).join(',')}]` : ''}(${node.children.map(shape).join(', ')})`;

  /** jsdom lays nothing out: every splitter is 900px wide, and the content-sized panel of Draw measures 120px. */
  const stubLayout = () =>
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('splitter')) return new DOMRect(0, 0, 900, 400);
      if (this.classList.contains('splitter-pane') && this.hasAttribute('data-size')) return new DOMRect(0, 0, 120, 400);
      return new DOMRect(0, 0, 0, 0);
    });

  async function mountWith(layout: DockLayout): Promise<void> {
    dock = document.createElement('mp-dock-manager') as MpDockManager;
    dock.layout = layout;
    dock.panes = SIZED;
    dock.paneRenderer = ({ pane }) => html`<input class="content" data-content=${pane} />`;
    document.body.appendChild(dock);
    await settle();
    await settle();
  }

  const nested = (): DockLayout => ({
    root: {
      kind: 'split',
      direction: 'horizontal',
      children: [
        { kind: 'split', direction: 'horizontal', sizes: [1, 1], children: [{ kind: 'stack', panes: ['editor'] }, { kind: 'stack', panes: ['explorer'] }] },
        { kind: 'stack', panes: ['draw'] },
      ],
    },
  });

  it('fits the tools beside two documents that share the rest 1:1, through the helpers, then merges the nest (D1, D3)', async () => {
    stubLayout();
    // As Mercator unfolds a drawing with a sketch beside it, and brings it to the front with the dock's own helper.
    await mountWith(showDockPane(nested(), 'editor', SIZED));
    // Draw measured 120 of 900: the two documents share the other 780 evenly. Merged by the product in the fit's commit,
    // so the layout the dock reports is already the one an echo of it normalizes to.
    expect(shape((dock.layout as DockLayoutSnapshot).root)).toBe('h[0.433,0.433,0.133](editor, explorer, draw)');
    expect(shape(dock.captureLayout().root)).toBe('h[0.433,0.433,0.133](editor, explorer, draw)');
    expect(dock.querySelectorAll('.splitter-pane[data-size]')).toHaveLength(0);
    expect(dock.querySelectorAll('.dock-split')).toHaveLength(1);
    // Given back as it was (a two-way binding), the layout changes nothing.
    const content = dock.querySelector('[data-content="editor"]');
    dock.layout = structuredClone(dock.layout as DockLayoutSnapshot);
    await settle();
    expect(shape((dock.layout as DockLayoutSnapshot).root)).toBe('h[0.433,0.433,0.133](editor, explorer, draw)');
    expect(dock.querySelector('[data-content="editor"]')).toBe(content);
  });

  it('hands out a nest it has not fitted yet as it was given, so a layout kept from it is fitted again (D1)', async () => {
    stubLayout();
    const releaseFrames = holdFrames();
    dock = document.createElement('mp-dock-manager') as MpDockManager;
    dock.layout = nested();
    dock.panes = SIZED;
    document.body.appendChild(dock);
    await dock.updateComplete;
    expect(shape(dock.captureLayout().root)).toBe('h(h[0.5,0.5](editor, explorer), draw)');
    expect(((dock.layout as DockLayoutSnapshot).root as DockSplitNode).sizes).toBeUndefined();
    releaseFrames();
    await settle();
    await settle();
    expect(shape((dock.layout as DockLayoutSnapshot).root)).toBe('h[0.433,0.433,0.133](editor, explorer, draw)');
  });

  it('fits a sized stack in a nest without weights under a weighted parent (D1)', async () => {
    stubLayout();
    const nest: DockSplitNode = { kind: 'split', direction: 'horizontal', children: [{ kind: 'stack', panes: ['draw'] }, { kind: 'stack', panes: ['editor'] }] };
    await mountWith({ root: { kind: 'split', direction: 'horizontal', sizes: [3, 1], children: [nest, { kind: 'stack', panes: ['explorer'] }] } });
    // The nest's own fit (120 of 900), within its 0.75: merged once both carry weights.
    expect(shape((dock.layout as DockLayoutSnapshot).root)).toBe('h[0.1,0.65,0.25](draw, editor, explorer)');
  });

  it('pushes the weights into a split as it renders it, not a frame later (S3)', async () => {
    // A split the render reshapes (a merge, a pane added) has new panels: until its weights are pushed, the browser
    // paints them at whatever the splitter had, so the frame after the render showed a jump.
    stubLayout();
    const split = (...panes: string[]): DockLayout => ({
      root: { kind: 'split', direction: 'horizontal', sizes: panes.map((_, i) => (i === panes.length - 1 ? 2 : 1)), children: panes.map((pane) => ({ kind: 'stack', panes: [pane] })) },
    });
    await mountWith(split('editor', 'explorer'));
    const releaseFrames = holdFrames();
    dock.layout = split('editor', 'explorer', 'search');
    // Every render the change brings (the input, the core's state, the nested elements), and no frame.
    await dock.updateComplete;
    await dock.updateComplete;
    await Promise.all([...dock.querySelectorAll('[data-mp-owned]')].map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
    await dock.updateComplete;
    const splitter = dock.querySelector<HTMLElement>('.dock-split > .splitter')!;
    const widths = [...splitter.querySelectorAll<HTMLElement>(':scope > .splitter-panel > .splitter-pane')].map((pane) => pane.style.width);
    releaseFrames();
    expect(widths).toEqual(['225px', '225px', '450px']);
  });
});

describe('a layout from outside, with debugLayoutIntegrity on', () => {
  /*
   * The gap 8 fix first ran the whole after-render pass when a layout arrived,
   * before the front had rendered it: the integrity check read the old DOM,
   * missed the new pane and threw, and the layout was never shown.
   */
  it('adopts a layout with a pane the old one did not have', async () => {
    await mount();
    dock.debugLayoutIntegrity = true;
    await settle();
    dock.layout = { root: { kind: 'stack', panes: ['ghost'] } };
    await settle();
    expect(tab('ghost')).not.toBeNull();
    expect(tab('explorer')).toBeNull();
  });
});

describe('a floating window holding a split (#474 gap 4)', () => {
  const MERGED: DockLayout = {
    root: { kind: 'stack', panes: ['editor'] },
    floating: [
      {
        bounds: { left: 10, top: 10, width: 300, height: 400 },
        root: {
          kind: 'split',
          direction: 'vertical',
          children: [
            { kind: 'stack', panes: ['explorer'] },
            { kind: 'stack', panes: ['search'] },
          ],
        },
      },
    ],
  };
  const closeButton = () => floating()[0].querySelector<HTMLButtonElement>('.dock-floating__close')!;

  it('names every pane on its caption and its close button', async () => {
    await mount(structuredClone(MERGED));
    expect(floating()[0].querySelector('.dock-floating__title')!.textContent!.trim()).toBe('Explorer · Search');
    expect(closeButton().getAttribute('aria-label')).toBe('Close Explorer and Search');
  });

  it('fires panesClosed with every pane its × closes, and announces them all', async () => {
    await mount(structuredClone(MERGED));
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    closeButton().click();
    await settle();
    expect(floating()).toHaveLength(0);
    expect(closed.map((d) => d.panes)).toEqual([['explorer', 'search']]);
    expect(dock.querySelector('[role="status"]')!.textContent).toContain('Explorer and Search');
  });

  // #492 D2, D4: a splitter shares out the space it measures; a window sized by its content gives it none, and would
  // collapse to its chrome. jsdom measures nothing, so the window gets the floor of one window per stack.
  it('gives a window sized by its content a size when a move splits it (#492)', async () => {
    await mount({ root: { kind: 'stack', panes: ['editor'] }, floating: [{ bounds: { left: 10, top: 10 }, root: { kind: 'stack', panes: ['explorer', 'search'] } }] });
    const changes = record<DockLayoutSnapshot>('layoutchange');
    tab('search').focus();
    key(tab('search'), 'm');
    key(tab('search'), 'b');
    await settle();
    const window = changes.at(-1)!.floating[0];
    expect(window.root).toMatchObject({ kind: 'split', direction: 'vertical', children: [{ panes: ['explorer'] }, { panes: ['search'] }] });
    expect(window.bounds).toEqual({ left: 10, top: 10, width: 160, height: 240 });
    expect(floating()[0].hasAttribute('data-auto-width')).toBe(false);
    expect(floating()[0].hasAttribute('data-auto-height')).toBe(false);
  });
});

/** #492 D6: the arrows of move mode reach every target a pointer drop has. */
describe('move mode reaches every drop target (#492)', () => {
  const status = () => dock.querySelector('[role="status"]')!.textContent!.trim();
  /** Press an arrow `times` times on a pane's tab, then let the dock render. */
  const arrow = async (pane: string, name: string, times = 1) => {
    Array.from({ length: times }).map(() => key(tab(pane), name));
    await settle();
  };

  it('joins another stack as a tab with the arrows: its middle comes first', async () => {
    await mount();
    const changes = record<DockLayoutSnapshot>('layoutchange');
    tab('search').focus();
    key(tab('search'), 'm');
    await arrow('search', 'ArrowRight');
    // The editor's middle and four sides, and Float: its own stack is no target.
    expect(status()).toBe('Center of Editor, option 1 of 6.');
    key(tab('search'), 'Enter');
    await settle();
    expect(changes.at(-1)!.root).toMatchObject({
      kind: 'split',
      children: [{ panes: ['explorer'] }, { panes: ['editor', 'search'], activePane: 'search' }],
    });
  });

  it("names the zones in the dock's own words, as it names the sides", async () => {
    await mount();
    dock.labels = { zoneCenter: 'middle', sideTop: 'upper side', candidateZone: '{zone} – {titles}', docked: '{title} to the {zone}.' };
    await settle();
    tab('search').focus();
    key(tab('search'), 'm');
    await arrow('search', 'ArrowRight');
    expect(status()).toBe('Middle – Editor, option 1 of 6.');
    await arrow('search', 'ArrowRight');
    expect(status()).toBe('Upper side – Editor, option 2 of 6.');
    key(tab('search'), 'ArrowLeft');
    key(tab('search'), 'Enter');
    await settle();
    expect(status()).toBe('Search to the middle.');
  });

  it('reaches the stacks of a floating window, never a toolbar window', async () => {
    await mount({
      ...structuredClone(LAYOUT),
      floating: [
        { bounds: { left: 10, top: 10, width: 200, height: 150 }, root: { kind: 'stack', panes: ['draw'] } },
        { bounds: { left: 300, top: 10 }, root: { kind: 'stack', panes: ['bar'] } },
      ],
    });
    const changes = record<DockLayoutSnapshot>('layoutchange');
    tab('search').focus();
    key(tab('search'), 'm');
    // Eleven: five of the editor, five of Draw's window, Float. The toolbar window offers none.
    await arrow('search', 'ArrowLeft');
    expect(status()).toBe('Float, option 11 of 11.');
    await arrow('search', 'ArrowRight', 6);
    expect(status()).toBe('Center of Draw, option 6 of 11.');
    key(tab('search'), 'Enter');
    await settle();
    expect(changes.at(-1)!.floating[0].root).toMatchObject({ kind: 'stack', panes: ['draw', 'search'], activePane: 'search' });
    expect(changes.at(-1)!.root).toMatchObject({ kind: 'split', children: [{ panes: ['explorer'] }, { panes: ['editor'] }] });
  });
});

describe('closing a document from its tab (#487)', () => {
  const TABS: DockLayout = { root: { kind: 'stack', panes: ['explorer', 'search', 'editor'], activePane: 'search' } };
  const closeOf = (title: string) => dock.querySelector<HTMLButtonElement>(`.dock-stack__strip button[aria-label="Close ${title}"]`);

  it('closes that pane only, and reports it', async () => {
    await mount(structuredClone(TABS));
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    expect(closeOf('Editor')).not.toBeNull();
    closeOf('Editor')!.click();
    await settle();
    expect(closed.map((d) => d.panes)).toEqual([['editor']]);
    expect(tab('editor')).toBeNull();
    // A tab in the background closes without the one in front changing.
    expect(tab('search').getAttribute('aria-selected')).toBe('true');
    expect(dock.querySelector('[role="status"]')!.textContent).toContain('Closed Editor.');
  });

  it('closes the focused tab with Delete, and focuses the next one', async () => {
    await mount(structuredClone(TABS));
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    tab('search').focus();
    key(tab('search'), 'Delete');
    await settle();
    expect(closed.map((d) => d.panes)).toEqual([['search']]);
    expect(tab('editor').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('editor'));
  });

  it('closes a tab with the middle button', async () => {
    await mount(structuredClone(TABS));
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    tab('explorer').dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
    // The right button opens the context menu, and closes nothing.
    tab('editor').dispatchEvent(new MouseEvent('auxclick', { button: 2, bubbles: true, cancelable: true }));
    await settle();
    expect(closed.map((d) => d.panes)).toEqual([['explorer']]);
  });

  it('keeps a tab that may not close: no ×, and Delete and the middle button do nothing', async () => {
    await mount(structuredClone(TABS));
    dock.panes = { ...PANES, search: { title: 'Search', closable: false } };
    await settle();
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    // Its neighbours in the same strip still have theirs.
    expect(closeOf('Explorer')).not.toBeNull();
    expect(closeOf('Search')).toBeNull();
    tab('search').focus();
    key(tab('search'), 'Delete');
    // Not the browser's autoscroll either: it would swallow the next key.
    const press = new MouseEvent('mousedown', { button: 1, bubbles: true, cancelable: true });
    tab('search').dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    tab('search').dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
    await settle();
    expect(closed).toEqual([]);
    expect(tab('search').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('search'));
  });

  it('closes a tool tab with Delete too, though only its caption has a ×', async () => {
    await mount({ root: { kind: 'stack', panes: ['draw', 'modify'], activePane: 'modify' } });
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    expect(dock.querySelector('.dock-stack__strip button[aria-label^="Close "]')).toBeNull();
    tab('modify').focus();
    key(tab('modify'), 'Delete');
    await settle();
    expect(closed.map((d) => d.panes)).toEqual([['modify']]);
  });

  it('goes back to the tab used before the closed one, and keeps that order in the layout', async () => {
    // Neither the first tab nor the neighbour: only the history leads to "search".
    await mount({ root: { kind: 'stack', panes: ['explorer', 'search', 'editor', 'output'], activePane: 'explorer' } });
    tab('search').click();
    await settle();
    tab('output').click();
    await settle();
    expect(dock.captureLayout().root).toMatchObject({ recent: ['output', 'search', 'explorer'] });
    tab('output').focus();
    key(tab('output'), 'Delete');
    await settle();
    expect(tab('search').getAttribute('aria-selected')).toBe('true');
  });

  it('reports the tab that came forward after the close, and only then', async () => {
    await mount(structuredClone(TABS));
    const seen: string[] = [];
    dock.addEventListener('panesclosed', (e) => seen.push(`closed ${(e as CustomEvent<DockPanesClosedEventDetail>).detail.panes}`));
    dock.addEventListener('paneactivated', (e) => seen.push(`activated ${(e as CustomEvent<DockPaneActivatedEventDetail>).detail.pane}`));
    tab('search').focus();
    key(tab('search'), 'Delete');
    await settle();
    expect(seen).toEqual(['closed search', 'activated editor']);
    // "explorer" stands in the background: nothing comes forward.
    expect(closeOf('Explorer')).not.toBeNull();
    closeOf('Explorer')!.click();
    await settle();
    expect(seen).toEqual(['closed search', 'activated editor', 'closed explorer']);
  });
});

describe('closing from the keyboard: what it leaves alone (#487)', () => {
  it('closes nothing with Delete in move mode, with a modifier, or while the key is held', async () => {
    await mount();
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    const press = (init: KeyboardEventInit) =>
      tab('explorer').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true, ...init }));
    tab('explorer').focus();
    press({ ctrlKey: true });
    press({ shiftKey: true });
    press({ repeat: true });
    key(tab('explorer'), 'm');
    await settle();
    key(tab('explorer'), 'Delete');
    await settle();
    expect(closed).toEqual([]);
  });

  it.each([
    ['a document', 'explorer'],
    ['a tool', 'draw'],
  ])('closes nothing when the app has already handled Delete, on the tab of %s', async (_kind, pane) => {
    await mount({
      root: {
        kind: 'split',
        direction: 'horizontal',
        children: [
          { kind: 'stack', panes: ['explorer', 'search'], activePane: 'explorer' },
          { kind: 'stack', panes: ['draw', 'modify'], activePane: 'draw' },
        ],
      },
    });
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    // A drawing app's shortcut: it hears the key before the dock does, and lets it go on.
    const erase = (event: KeyboardEvent) => event.preventDefault();
    document.addEventListener('keydown', erase, true);
    try {
      tab(pane).focus();
      key(tab(pane), 'Delete');
      await settle();
    } finally {
      document.removeEventListener('keydown', erase, true);
    }
    expect(closed).toEqual([]);
    expect(document.activeElement).toBe(tab(pane));
    // The same press closes the tab when the app has no use for it.
    key(tab(pane), 'Delete');
    await settle();
    expect(closed.map((d) => d.panes)).toEqual([[pane]]);
  });

  it('moves the focus to another stack when the last tab of its own closes', async () => {
    await mount();
    tab('editor').focus();
    key(tab('editor'), 'Delete');
    await settle();
    expect(tab('editor')).toBeNull();
    expect(document.activeElement).toBe(tab('explorer'));
  });
});

describe('a press on a caption (#486)', () => {
  const TOOLS: DockLayout = {
    root: {
      kind: 'split',
      direction: 'horizontal',
      children: [
        { kind: 'stack', panes: ['draw'] },
        { kind: 'stack', panes: ['modify'] },
      ],
    },
  };
  const caption = (pane: string) => dock.querySelector<HTMLButtonElement>(`.dock-caption__title[data-pane="${pane}"]`)!;

  it('reports the pane, as a press on a tab does', async () => {
    await mount(structuredClone(TOOLS));
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    caption('modify').click();
    await settle();
    expect(activated.map((d) => d.pane)).toEqual(['modify']);
  });

  it('reports a pane that may not move too', async () => {
    await mount(structuredClone(TOOLS));
    dock.panes = { ...PANES, modify: { title: 'Modify', kind: 'tool', movable: false } };
    await settle();
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    caption('modify').click();
    await settle();
    expect(activated.map((d) => d.pane)).toEqual(['modify']);
  });
});

describe('a caption from the keyboard, and as a window (#486)', () => {
  it.each(['Enter', ' '])('reports the pane with "%s", then starts move mode as before', async (name) => {
    await mount({ root: { kind: 'stack', panes: ['draw'] } });
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    key(dock.querySelector('.dock-caption__title')!, name);
    await settle();
    expect(activated.map((d) => d.pane)).toEqual(['draw']);
    expect(dock.querySelector('[role="status"]')!.textContent).toMatch(/Move mode for pane Draw/);
  });

  it("reports a floating tool window's pane on a press on its title", async () => {
    await mount({ root: { kind: 'stack', panes: ['editor'] }, floating: [{ bounds: { left: 10, top: 10, width: 200, height: 200 }, root: { kind: 'stack', panes: ['draw'] } }] });
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    floating()[0].querySelector<HTMLElement>('.dock-floating__title')!.click();
    await settle();
    expect(activated.map((d) => d.pane)).toEqual(['draw']);
  });
});

describe('dragging a window by its title (#486)', () => {
  it('reports nothing, though the same click follows as after a press', async () => {
    await mount({ root: { kind: 'stack', panes: ['editor'] }, floating: [{ bounds: { left: 10, top: 10, width: 200, height: 200 }, root: { kind: 'stack', panes: ['draw'] } }] });
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    const chrome = floating()[0].querySelector<HTMLElement>('.dock-floating__chrome')!;
    const gesture = async (travel: number) => {
      const at = (type: string, x: number) => new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: 20, bubbles: true, cancelable: true });
      chrome.querySelector('.dock-floating__title')!.dispatchEvent(at('pointerdown', 20));
      if (travel > 0) window.dispatchEvent(at('pointermove', 20 + travel));
      window.dispatchEvent(at('pointerup', 20 + travel));
      // The window drag has captured the pointer, so the click lands on the chrome (S5b).
      chrome.click();
      await settle();
    };
    await gesture(60);
    expect(activated).toEqual([]);
    await gesture(0);
    expect(activated.map((d) => d.pane)).toEqual(['draw']);
  });
});

describe('back and forward through the panes (#487, the trail)', () => {
  const WIDE: DockLayout = {
    root: {
      kind: 'split',
      direction: 'horizontal',
      children: [
        { kind: 'stack', panes: ['explorer', 'search', 'output'], activePane: 'explorer' },
        { kind: 'stack', panes: ['editor', 'preview'], activePane: 'editor' },
      ],
    },
  };
  /** The same layout with these panes in front: what an app writes to `layout`. */
  const inFront = (left: string, right: string): DockLayout => ({
    root: { kind: 'split', direction: 'horizontal', children: [{ kind: 'stack', panes: ['explorer', 'search', 'output'], activePane: left }, { kind: 'stack', panes: ['editor', 'preview'], activePane: right }] },
  });
  const go = async (way: 'goBack' | 'goForward') => {
    (dock as unknown as Record<typeof way, () => void>)[way]();
    await settle();
  };
  const visit = async (...panes: string[]) => {
    for (const pane of panes) {
      tab(pane).click();
      await settle();
    }
  };
  const front = () => [...dock.querySelectorAll<HTMLElement>('.dock-tab[aria-selected="true"]')].map((t) => t.dataset['pane']);

  it('walks back over the stacks to where the user began, and forward again, reporting each pane', async () => {
    await mount(structuredClone(WIDE));
    await visit('search', 'preview');
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    await go('goBack');
    await go('goBack');
    expect(front()[0]).toBe('explorer');
    await go('goForward');
    expect(front()[0]).toBe('search');
    expect(activated.map((d) => d.pane)).toEqual(['search', 'explorer', 'search']);
  });

  it('walks by a function that takes the element too, as a React front has no methods', async () => {
    await mount(structuredClone(WIDE));
    await visit('search');
    dockGoBack(dock);
    await settle();
    expect(front()[0]).toBe('explorer');
    dockGoForward(dock);
    await settle();
    expect(front()[0]).toBe('search');
    // Nothing there yet (a ref before the first render), or not a dock.
    expect(() => [null, undefined, document.body].map((element) => (dockGoBack(element), dockGoForward(element)))).not.toThrow();
  });

  it('says which way is open, and drops the way forward when the user goes elsewhere', async () => {
    await mount(structuredClone(WIDE));
    const ways = record<{ back: boolean; forward: boolean }>('historychange');
    await visit('search');
    await go('goBack');
    await visit('output');
    expect(ways).toEqual([
      { back: true, forward: false },
      { back: false, forward: true },
      { back: true, forward: false },
    ]);
  });

  it('skips a pane that was closed since', async () => {
    await mount(structuredClone(WIDE));
    await visit('search', 'output');
    // "search" goes while it is in the background, so no pane comes forward and no step is added.
    dock.layout = { root: { kind: 'split', direction: 'horizontal', children: [{ kind: 'stack', panes: ['explorer', 'output'], activePane: 'output' }, { kind: 'stack', panes: ['editor', 'preview'], activePane: 'editor' }] } };
    await settle();
    await go('goBack');
    expect(tab('search')).toBeNull();
    expect(front()[0]).toBe('explorer');
  });

  it('counts a walk along the tabs with the arrow keys as one step, to the tab where it stops', async () => {
    await mount(structuredClone(WIDE));
    tab('explorer').focus();
    key(tab('explorer'), 'ArrowRight');
    await settle();
    key(tab('search'), 'ArrowRight');
    await settle();
    expect(front()[0]).toBe('output');
    await go('goBack');
    expect(front()[0]).toBe('explorer');
  });

  it("takes the focus out of the pane it covers, and leaves it on the app's own button", async () => {
    await mount(structuredClone(WIDE));
    await visit('search');
    content('search').focus();
    await go('goBack');
    expect(document.activeElement).toBe(tab('explorer'));
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    await go('goForward');
    expect(front()[0]).toBe('search');
    expect(document.activeElement).toBe(button);
  });

  it('counts a pane the app brings forward, and not a layout that changes several stacks', async () => {
    await mount(structuredClone(WIDE));
    const ways = record<{ back: boolean; forward: boolean }>('historychange');
    dock.layout = inFront('search', 'preview');
    await settle();
    expect(ways).toEqual([]);
    dock.layout = inFront('output', 'preview');
    await settle();
    expect(ways).toEqual([{ back: true, forward: false }]);
    await go('goBack');
    expect(front()).toEqual(['search', 'preview']);
  });
});

describe('a drag held over a tab (#485)', () => {
  /** The tab, or whatever holds the tab and its ×: the element the drag engine tells. */
  const target = (pane: string) => tab(pane).closest('[data-mp-drag-hold]');
  const hold = (pane: string) => target(pane)!.dispatchEvent(new CustomEvent('mp-drag-hold', { bubbles: true }));

  it('brings that pane to the front, and leaves the one in front alone', async () => {
    await mount();
    expect(target('search')).not.toBeNull();
    hold('search');
    await settle();
    expect(tab('search').getAttribute('aria-selected')).toBe('true');
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    hold('search');
    await settle();
    expect(activated).toEqual([]);
  });
});

describe('auto-hide (#494)', () => {
  /** Draw and Modify in a column left of the editor: an outer zone, so the column hides to the left. */
  const PINNED: DockLayout = {
    root: {
      kind: 'split',
      direction: 'horizontal',
      sizes: [1, 3],
      children: [
        { kind: 'stack', panes: ['draw', 'modify'], activePane: 'draw' },
        { kind: 'stack', panes: ['editor'] },
      ],
    },
  };
  const HIDDEN: DockLayout = {
    root: { kind: 'stack', panes: ['editor'] },
    autoHidden: [{ side: 'left', panes: ['draw', 'modify'], activePane: 'draw', at: [] }],
  };
  const stripTab = (pane: string) => dock.querySelector<HTMLButtonElement>(`.dock-strip__tab[data-pane="${pane}"]`)!;
  const slideOut = () => dock.querySelector<HTMLElement>('.dock-slideout');
  const announced = () => dock.querySelector('[role="status"]')!.textContent ?? '';
  const layout = () => dock.layout as DockLayoutSnapshot;
  const press = (el: Element, init: PointerEventInit = {}) =>
    el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true, cancelable: true, composed: true, ...init }));
  async function open(pane: string): Promise<void> {
    stripTab(pane).click();
    await settle();
  }

  it('hides the whole stack to its side from the caption, announces it, and writes the layout back', async () => {
    await mount(structuredClone(PINNED));
    const pin = dock.querySelector<HTMLButtonElement>('.dock-caption__pin[data-pane="draw"]')!;
    expect(pin.getAttribute('aria-label')).toBe('Auto-hide Draw');
    pin.focus();
    pin.click();
    await settle();
    expect(layout().autoHidden).toEqual([expect.objectContaining({ side: 'left', panes: ['draw', 'modify'] })]);
    expect(dock.querySelector('.dock-stack[data-path] .dock-caption__title[data-pane="draw"]')).toBeNull();
    expect(dock.querySelector('.dock-strip--left')!.getAttribute('role')).toBe('toolbar');
    expect([...dock.querySelectorAll('.dock-strip__tab')].map((el) => el.textContent?.trim())).toEqual(['Draw', 'Modify']);
    expect(announced()).toMatch(/Draw auto-hidden, left/);
    // Focus followed the stack to its strip.
    expect(document.activeElement).toBe(stripTab('draw'));
  });

  it('slides a pane out with its content, moves focus in, and slides it back on the same tab', async () => {
    await mount(structuredClone(HIDDEN));
    const activated = record<DockPaneActivatedEventDetail>('paneactivated');
    await open('modify');
    expect(slideOut()).not.toBeNull();
    expect(slideOut()!.contains(content('modify'))).toBe(true);
    expect(document.activeElement).toBe(slideOut());
    expect(stripTab('modify').getAttribute('aria-expanded')).toBe('true');
    expect(stripTab('modify').getAttribute('aria-controls')).toBe(slideOut()!.id);
    expect(layout().autoHidden![0].activePane).toBe('modify');
    expect(activated.map((d) => d.pane)).toEqual(['modify']);
    await open('modify');
    expect(slideOut()).toBeNull();
    expect(stripTab('modify').getAttribute('aria-expanded')).toBe('false');
  });

  it('slides back on Escape and puts focus on its strip tab, after the content had its chance', async () => {
    await mount(structuredClone(HIDDEN));
    await open('draw');
    content('draw').focus();
    const handled = (event: Event) => event.preventDefault();
    content('draw').addEventListener('keydown', handled, { once: true });
    key(content('draw'), 'Escape');
    await settle();
    expect(slideOut()).not.toBeNull();
    key(content('draw'), 'Escape');
    await settle();
    expect(slideOut()).toBeNull();
    expect(document.activeElement).toBe(stripTab('draw'));
  });

  it('slides back when focus leaves for the page, and stays for an overlay its content opened', async () => {
    await mount(structuredClone(HIDDEN));
    const overlay = document.body.appendChild(document.createElement('div'));
    overlay.setAttribute('data-mp-overlay', 'x');
    const inOverlay = overlay.appendChild(document.createElement('input'));
    const outside = document.body.appendChild(document.createElement('input'));
    await open('draw');
    content('draw').focus();
    inOverlay.focus();
    await settle();
    expect(slideOut()).not.toBeNull();
    // From the overlay straight to the page: the focus is outside the dock already, and still it slides back.
    outside.focus();
    await settle();
    expect(slideOut()).toBeNull();
    expect(document.activeElement).toBe(outside);
    // And from the slide-out itself.
    await open('draw');
    content('draw').focus();
    outside.focus();
    await settle();
    expect(slideOut()).toBeNull();
    overlay.remove();
    outside.remove();
  });

  it('slides back on a press outside, which reaches its target; with consume it is stopped there', async () => {
    await mount(structuredClone(HIDDEN));
    const outside = document.body.appendChild(document.createElement('button'));
    const reached: string[] = [];
    outside.addEventListener('pointerdown', () => reached.push('pointerdown'));
    outside.addEventListener('click', () => reached.push('click'));
    await open('draw');
    press(content('draw'));
    await settle();
    expect(slideOut()).not.toBeNull();
    press(outside);
    outside.click();
    await settle();
    expect(slideOut()).toBeNull();
    expect(reached).toEqual(['pointerdown', 'click']);

    reached.length = 0;
    dock.autoHideOutsidePress = 'consume';
    await open('draw');
    press(outside);
    outside.click();
    await settle();
    expect(slideOut()).toBeNull();
    expect(reached).toEqual([]);
    // Only that one press: the next one goes through.
    press(outside);
    outside.click();
    expect(reached).toEqual(['pointerdown', 'click']);
  });

  it('pins from the slide-out, back where the stack stood, with focus on its caption', async () => {
    await mount(structuredClone(PINNED));
    dock.querySelector<HTMLButtonElement>('.dock-caption__pin[data-pane="draw"]')!.click();
    await settle();
    await open('draw');
    dock.querySelector<HTMLButtonElement>('.dock-slideout__pin')!.click();
    await settle();
    expect(layout().autoHidden).toBeUndefined();
    const root = layout().root as DockSplitNode;
    expect(root.children.map((child) => (child.kind === 'stack' ? child.panes : []))).toEqual([['draw', 'modify'], ['editor']]);
    expect(slideOut()).toBeNull();
    expect(document.activeElement).toBe(dock.querySelector('.dock-caption__title[data-pane="draw"]'));
    expect(announced()).toMatch(/Draw pinned/);
  });

  it('pins with Shift and a click on the strip tab', async () => {
    await mount(structuredClone(HIDDEN));
    stripTab('draw').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    await settle();
    expect(layout().autoHidden).toBeUndefined();
    expect(dock.querySelector('.dock-caption__title[data-pane="draw"]')).not.toBeNull();
  });

  it('closes the pane from the slide-out; the rest of the group stays on its strip', async () => {
    await mount(structuredClone(HIDDEN));
    const closed = record<DockPanesClosedEventDetail>('panesclosed');
    await open('draw');
    dock.querySelector<HTMLButtonElement>('.dock-slideout__close')!.click();
    await settle();
    expect(closed).toEqual([{ panes: ['draw'] }]);
    expect(slideOut()).toBeNull();
    expect(layout().autoHidden).toEqual([expect.objectContaining({ panes: ['modify'] })]);
    expect(document.activeElement).toBe(stripTab('modify'));
  });

  it('moves along the strip with the arrow keys; the focused tab is its Tab stop', async () => {
    await mount(structuredClone(HIDDEN));
    stripTab('draw').focus();
    key(stripTab('draw'), 'ArrowDown');
    await settle();
    expect(document.activeElement).toBe(stripTab('modify'));
    expect([stripTab('draw'), stripTab('modify')].map((el) => el.tabIndex)).toEqual([-1, 0]);
  });

  it('resizes from the keyboard, and keeps the share in the layout', async () => {
    await mount(structuredClone(HIDDEN));
    await open('draw');
    const resizer = dock.querySelector<HTMLElement>('.dock-slideout__resizer')!;
    expect(resizer.getAttribute('aria-valuenow')).toBe('25');
    key(resizer, 'ArrowRight');
    await settle();
    expect(layout().autoHidden![0].share).toBeCloseTo(0.27);
    expect(dock.querySelector('.dock-slideout__resizer')!.getAttribute('aria-valuenow')).toBe('27');
    key(dock.querySelector('.dock-slideout__resizer')!, 'ArrowLeft');
    await settle();
    expect(layout().autoHidden![0].share).toBeCloseTo(0.25);
  });

  it('slides a pane out when the app shows it, and leaves it hidden; the model gets no reveal back', async () => {
    await mount(structuredClone(HIDDEN));
    dock.layout = showDockPane(dock.layout as DockLayoutSnapshot, 'modify', PANES);
    await settle();
    expect(slideOut()?.dataset['pane']).toBe('modify');
    expect(layout().reveal).toBeUndefined();
    expect(layout().autoHidden![0].panes).toEqual(['draw', 'modify']);
  });
});

import { describe, expect, it } from 'vitest';
import { toDockSnapshot } from './core';
import { DOCK_LABELS, DOCK_VISUAL_IDLE, connectDock, type DockStackView, type DockView, type DockViewOptions, type DockVisualState } from './dock';
import type { DockFloatingStackLayout, DockLayout, DockLayoutNode, DockPanesOptions } from './dock-layout';

/** What the server renders (`hydrated: false`) and what the client makes of it: the bags of one stack. */
const PANES: DockPanesOptions = {
  home: { title: 'Home', closable: false },
  report: { title: 'Report' },
  draw: { title: 'Draw', kind: 'tool', movable: false },
  modify: { title: 'Modify', kind: 'tool' },
};

const viewOptions = (layout: DockLayout, hydrated = true, visual: Partial<DockVisualState> = {}): DockViewOptions => ({
  id: 'd',
  hydrated,
  label: null,
  labels: DOCK_LABELS,
  locale: 'en',
  layout: toDockSnapshot(layout),
  panes: PANES,
  minPaneSize: 48,
  visual: { ...DOCK_VISUAL_IDLE, ...visual },
  announcement: '',
  paneHosts: [],
  onResizeEnd: () => undefined,
  onResizing: () => undefined,
});

const viewOf = (layout: DockLayout, hydrated: boolean, visual: Partial<DockVisualState> = {}): DockView => connectDock(viewOptions(layout, hydrated, visual));

const stackOf = (root: DockLayoutNode, hydrated: boolean): DockStackView => viewOf({ root, floating: [] }, hydrated).dockedNode!.stack!;

const docs: DockLayoutNode = { kind: 'stack', panes: ['home', 'report'], activePane: 'report' };

describe('the tabs of a stack (#487)', () => {
  it('keeps every × and tab disabled in the server render, and enables them once the dock is live', () => {
    const closes = (hydrated: boolean) => stackOf(docs, hydrated).tabs.map((tab) => tab.close && tab.close['disabled']);
    expect(closes(false)).toEqual([null, true]);
    expect(closes(true)).toEqual([null, null]);
    expect(stackOf(docs, false).tabs.map((tab) => tab.bag['disabled'])).toEqual([true, true]);
  });

  it('names the tabs the tablist owns by the ids they have', () => {
    const stack = stackOf(docs, false);
    expect(stack.tablist['aria-owns']).toBe(stack.tabs.map((tab) => tab.bag['id']).join(' '));
    expect(stack.strip['role']).toBeUndefined();
  });

  it('gives an empty stack no tablist: there is no tab for it to own', () => {
    expect(stackOf({ kind: 'stack', panes: [] }, true).tablist).toEqual({ class: 'dock-stack__tablist' });
  });
});

describe('an auto-sized window (#485)', () => {
  const auto: DockFloatingStackLayout = { bounds: { left: 952, top: 64 }, root: { kind: 'stack', panes: ['draw'] } };
  const windowOf = (visual: Partial<DockVisualState>, window = auto) => viewOf({ root: null, floating: [window] }, true, visual).floating[0];
  const hostSize = { width: 1000, height: 500 };

  it("is kept inside by the sheet, from the host's size, until its own size is known", () => {
    const fresh = windowOf({ hostSize });
    expect(fresh.bag['data-measuring']).toBe('true');
    expect(fresh.style).toMatchObject({ '--dock-left': '952px', '--dock-host-width': '1000px', '--dock-host-height': '500px' });

    const measured = windowOf({ hostSize, floatingSizes: [{ width: 200, height: 100, panes: 'draw' }] });
    expect(measured.bag['data-measuring']).toBeNull();
    expect(measured.style).toMatchObject({ '--dock-left': '800px' });
    expect(measured.style).not.toHaveProperty('--dock-host-width');
  });

  it('does not take the size of the window that stood at its place in the list before', () => {
    const replaced = windowOf({ hostSize, floatingSizes: [{ width: 40, height: 100, panes: 'modify' }] });
    expect(replaced.bag['data-measuring']).toBe('true');
    expect(replaced.style).toMatchObject({ '--dock-left': '952px' });
  });

  it('waits for nothing with a fixed size, or before the host has a size, as on the server', () => {
    expect(windowOf({ hostSize }, { ...auto, bounds: { left: 952, top: 64, width: 200, height: 100 } }).bag['data-measuring']).toBeNull();
    expect(windowOf({}).bag['data-measuring']).toBeNull();
  });
});

describe('auto-hide (#494)', () => {
  const beside: DockLayoutNode = { kind: 'split', direction: 'horizontal', children: [{ kind: 'stack', panes: ['draw'] }, docs] };
  const hidden: DockLayout = {
    root: docs,
    floating: [],
    autoHidden: [{ side: 'left', panes: ['draw', 'modify'], activePane: 'draw', at: [] }],
  };

  it('puts a pin button in the caption of a docked tool stack in an outer zone, named for what it does', () => {
    const caption = viewOf({ root: beside, floating: [] }, true).dockedNode!.children[0].node.stack!.caption!;
    expect(caption.pin).toMatchObject({ type: 'button', class: 'dock-caption__pin', 'aria-label': 'Auto-hide Draw', 'data-pane': 'draw', disabled: null });
    expect(caption.pin).not.toHaveProperty('aria-pressed');
    // Disabled on the server, like the ×.
    expect(viewOf({ root: beside, floating: [] }, false).dockedNode!.children[0].node.stack!.caption!.pin!['disabled']).toBe(true);
  });

  it('gives no pin button to a stack that may not hide: a lone stack, or a pane with canAutoHide false', () => {
    expect(stackOf({ kind: 'stack', panes: ['draw'] }, true).caption!.pin).toBeNull();
    const pinned = connectDock({
      ...viewOptions({ root: beside, floating: [] }),
      panes: { ...PANES, draw: { ...PANES['draw'], canAutoHide: false } },
    });
    expect(pinned.dockedNode!.children[0].node.stack!.caption!.pin).toBeNull();
  });

  it('renders a strip per side, with its tabs disabled and no toolbar role until the dock is live', () => {
    const server = viewOf(hidden, false);
    expect(server.stripsBefore.map((strip) => strip.key)).toEqual(['left']);
    expect(server.stripsAfter).toEqual([]);
    expect(server.stripsBefore[0].bag['role']).toBeNull();
    expect(server.stripsBefore[0].groups[0].tabs.map((tab) => tab.bag['disabled'])).toEqual([true, true]);
    expect(server.slideOut).toBeNull();

    const live = viewOf(hidden, true).stripsBefore[0];
    expect(live.bag).toMatchObject({ role: 'toolbar', 'aria-label': 'Auto-hidden panes, left', 'aria-orientation': 'vertical' });
    expect(live.groups[0].tabs.map((tab) => tab.title)).toEqual(['Draw', 'Modify']);
    expect(live.groups[0].tabs.map((tab) => tab.bag['tabindex'])).toEqual(['0', '-1']);
    expect(live.groups[0].tabs.map((tab) => tab.bag['aria-expanded'])).toEqual(['false', 'false']);
    expect(live.groups[0].tabs.map((tab) => tab.bag['aria-controls'])).toEqual([null, null]);
  });

  it('makes the open pane’s tab expanded, the strip’s Tab stop, and the one that names the slide-out', () => {
    const tabs = viewOf(hidden, true, { autoHideOpen: 'modify' }).stripsBefore[0].groups[0].tabs;
    expect(tabs.map((tab) => tab.bag['aria-expanded'])).toEqual(['false', 'true']);
    expect(tabs.map((tab) => tab.bag['aria-controls'])).toEqual([null, 'd-slideout']);
    expect(tabs.map((tab) => tab.bag['tabindex'])).toEqual(['-1', '0']);
    // With none open, the tab focused last keeps the Tab stop.
    expect(viewOf(hidden, true, { autoHideStop: 'modify' }).stripsBefore[0].groups[0].tabs.map((tab) => tab.bag['tabindex'])).toEqual(['-1', '0']);
  });

  it('slides the open pane out against its side: a region named by its title, with a pin, a × and a resizer', () => {
    const slideOut = viewOf(hidden, true, { autoHideOpen: 'modify' }).slideOut!;
    expect(slideOut.bag).toMatchObject({ id: 'd-slideout', role: 'region', 'aria-labelledby': 'd-slideout-title', tabindex: '-1', 'data-side': 'left' });
    expect(slideOut.title['id']).toBe('d-slideout-title');
    expect(slideOut.titleText).toBe('Modify');
    expect(slideOut.pin).toMatchObject({ 'aria-label': 'Pin Modify', 'data-pane': 'modify', disabled: null });
    expect(slideOut.close).toMatchObject({ 'aria-label': 'Close Modify', 'data-pane': 'modify' });
    expect(slideOut.body['data-dock-pane-body']).toBe('modify');
    expect(slideOut.style).toMatchObject({ '--dock-slideout-share': '0.25', '--dock-slideout-min': '48px' });
    expect(slideOut.resizer).toMatchObject({ role: 'separator', 'aria-orientation': 'vertical', 'aria-valuenow': '25', 'aria-controls': 'd-slideout' });
  });

  it('takes its share from the group, and from the resizer while it is dragged', () => {
    const shared: DockLayout = { ...hidden, autoHidden: [{ side: 'bottom', panes: ['draw'], at: [], share: 0.4 }] };
    expect(viewOf(shared, true, { autoHideOpen: 'draw' }).slideOut!.style['--dock-slideout-share']).toBe('0.4');
    const dragged = viewOf(shared, true, { autoHideOpen: 'draw', autoHideShare: 0.5 }).slideOut!;
    expect(dragged.style['--dock-slideout-share']).toBe('0.5');
    expect(dragged.resizer).toMatchObject({ 'aria-orientation': 'horizontal', 'aria-valuenow': '50' });
  });

  it('hides the intersection handles while a slide-out covers the dividers they move', () => {
    const intersections = [{ key: 'k', x: 10, y: 10, pairs: '', valueNow: 50 }] as unknown as DockVisualState['intersections'];
    expect(viewOf(hidden, true, { intersections }).intersections).toHaveLength(1);
    expect(viewOf(hidden, true, { intersections, autoHideOpen: 'draw' }).intersections).toHaveLength(0);
  });
});

describe('a caption (#486)', () => {
  it('is named by its title when its pane may not move, and is still a press once the dock is live', () => {
    const title = (pane: string, hydrated: boolean) => stackOf({ kind: 'stack', panes: [pane] }, hydrated).caption!.title;
    expect(title('draw', true)).toMatchObject({ 'aria-label': null, disabled: null });
    expect(title('modify', true)).toMatchObject({ 'aria-label': 'Move pane: Modify', disabled: null });
    expect(title('draw', false)['disabled']).toBe(true);
  });
});

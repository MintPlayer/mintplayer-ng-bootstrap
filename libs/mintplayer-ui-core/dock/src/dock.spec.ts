import { describe, expect, it } from 'vitest';
import { DOCK_LABELS, DOCK_VISUAL_IDLE, connectDock, type DockStackView, type DockView, type DockVisualState } from './dock';
import type { DockFloatingStackLayout, DockLayout, DockLayoutNode, DockPanesOptions } from './dock-layout';

/** What the server renders (`hydrated: false`) and what the client makes of it: the bags of one stack. */
const PANES: DockPanesOptions = {
  home: { title: 'Home', closable: false },
  report: { title: 'Report' },
  draw: { title: 'Draw', kind: 'tool', movable: false },
  modify: { title: 'Modify', kind: 'tool' },
};

const viewOf = (layout: DockLayout, hydrated: boolean, visual: Partial<DockVisualState> = {}): DockView =>
  connectDock({
    id: 'd',
    hydrated,
    label: null,
    labels: DOCK_LABELS,
    locale: 'en',
    layout,
    panes: PANES,
    minPaneSize: 48,
    visual: { ...DOCK_VISUAL_IDLE, ...visual },
    announcement: '',
    paneHosts: [],
    onResizeEnd: () => undefined,
    onResizing: () => undefined,
  });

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

describe('a caption (#486)', () => {
  it('is named by its title when its pane may not move, and is still a press once the dock is live', () => {
    const title = (pane: string, hydrated: boolean) => stackOf({ kind: 'stack', panes: [pane] }, hydrated).caption!.title;
    expect(title('draw', true)).toMatchObject({ 'aria-label': null, disabled: null });
    expect(title('modify', true)).toMatchObject({ 'aria-label': 'Move pane: Modify', disabled: null });
    expect(title('draw', false)['disabled']).toBe(true);
  });
});

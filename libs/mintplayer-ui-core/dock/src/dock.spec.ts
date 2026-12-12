import { describe, expect, it } from 'vitest';
import { DOCK_LABELS, DOCK_VISUAL_IDLE, connectDock, type DockStackView } from './dock';
import type { DockLayoutNode, DockPanesOptions } from './dock-layout';

/** What the server renders (`hydrated: false`) and what the client makes of it: the bags of one stack. */
const PANES: DockPanesOptions = {
  home: { title: 'Home', closable: false },
  report: { title: 'Report' },
  draw: { title: 'Draw', kind: 'tool', movable: false },
  modify: { title: 'Modify', kind: 'tool' },
};

function stackOf(root: DockLayoutNode, hydrated: boolean): DockStackView {
  const view = connectDock({
    id: 'd',
    hydrated,
    label: null,
    labels: DOCK_LABELS,
    locale: 'en',
    layout: { root, floating: [] },
    panes: PANES,
    minPaneSize: 48,
    visual: DOCK_VISUAL_IDLE,
    announcement: '',
    paneHosts: [],
    onResizeEnd: () => undefined,
    onResizing: () => undefined,
  });
  return view.dockedNode!.stack!;
}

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

describe('a caption (#486)', () => {
  it('is named by its title when its pane may not move, and is still a press once the dock is live', () => {
    const title = (pane: string, hydrated: boolean) => stackOf({ kind: 'stack', panes: [pane] }, hydrated).caption!.title;
    expect(title('draw', true)).toMatchObject({ 'aria-label': null, disabled: null });
    expect(title('modify', true)).toMatchObject({ 'aria-label': 'Move pane: Modify', disabled: null });
    expect(title('draw', false)['disabled']).toBe(true);
  });
});

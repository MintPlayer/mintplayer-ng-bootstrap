import { describe, expect, it } from 'vitest';
import type { DockLayoutNode, DockLayoutSnapshot, DockPanesOptions, DockStackNode } from '../dock-layout';
import { dockPaneAllows, dockPaneKind, dockPaneTitle, isToolStack, paneOrientation } from './panes';

const stack = (...panes: string[]): DockStackNode => ({ kind: 'stack', panes });
const h = (...children: DockLayoutNode[]): DockLayoutNode => ({ kind: 'split', direction: 'horizontal', children });
const v = (...children: DockLayoutNode[]): DockLayoutNode => ({ kind: 'split', direction: 'vertical', children });
const snap = (root: DockLayoutNode | null, extra: Partial<DockLayoutSnapshot> = {}): DockLayoutSnapshot => ({ root, floating: [], ...extra });

const PANES: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none' },
  draw: { title: 'Draw', kind: 'tool' },
  modify: { title: 'Modify', kind: 'tool', closable: false },
  main: { title: 'Main', kind: 'toolbar', movable: false },
};

describe('pane options', () => {
  it('reads kind, title and the flags, with their defaults', () => {
    expect(dockPaneKind(PANES, 'draw')).toBe('tool');
    expect(dockPaneKind(PANES, 'drawing')).toBe('document');
    expect(dockPaneKind(null, 'draw')).toBe('document');
    expect(dockPaneTitle(PANES, 'draw')).toBe('Draw');
    expect(dockPaneTitle(PANES, 'unknown')).toBe('unknown');
    expect(dockPaneAllows(PANES, 'modify', 'closable')).toBe(false);
    expect(dockPaneAllows(PANES, 'main', 'movable')).toBe(false);
    expect(dockPaneAllows(PANES, 'draw', 'floatable')).toBe(true);
  });

  it('gives a stack the tool look only when every pane is a tool (#474 D6)', () => {
    expect(isToolStack(stack('draw', 'modify'), PANES)).toBe(true);
    expect(isToolStack(stack('draw', 'drawing'), PANES)).toBe(false);
    expect(isToolStack(stack(), PANES)).toBe(false);
  });
});

/** #474 D18: a tool pane takes its orientation from its common split with the nearest document stack. */
describe('paneOrientation', () => {
  it('lays a toolbar along its tray, and always horizontally when floating', () => {
    const layout = snap(stack('drawing'), {
      toolbars: { top: [{ panes: ['main'] }], left: [{ panes: ['side'] }] },
      floating: [{ bounds: { left: 0, top: 0 }, root: stack('float') }],
    });
    const panes: DockPanesOptions = { ...PANES, side: { kind: 'toolbar' }, float: { kind: 'toolbar' } };
    expect(paneOrientation(layout, panes, 'main')).toBe('horizontal');
    expect(paneOrientation(layout, panes, 'side')).toBe('vertical');
    expect(paneOrientation(layout, panes, 'float')).toBe('horizontal');
  });

  it('is vertical left or right of the drawing, horizontal above or below it', () => {
    expect(paneOrientation(snap(h(stack('draw'), stack('drawing'))), PANES, 'draw')).toBe('vertical');
    expect(paneOrientation(snap(h(stack('drawing'), stack('draw'))), PANES, 'draw')).toBe('vertical');
    expect(paneOrientation(snap(v(stack('draw'), stack('drawing'))), PANES, 'draw')).toBe('horizontal');
    expect(paneOrientation(snap(v(stack('drawing'), stack('draw'))), PANES, 'draw')).toBe('horizontal');
  });

  it('keeps a second palette below the first, in a side column, vertical', () => {
    const layout = snap(h(v(stack('draw'), stack('modify')), stack('drawing')));
    expect(paneOrientation(layout, PANES, 'modify')).toBe('vertical');
    expect(paneOrientation(layout, PANES, 'draw')).toBe('vertical');
  });

  it('is horizontal on the top edge guide, across a whole split', () => {
    const layout = snap(v(stack('draw'), h(stack('modify'), stack('drawing'))));
    expect(paneOrientation(layout, PANES, 'draw')).toBe('horizontal');
    expect(paneOrientation(layout, PANES, 'modify')).toBe('vertical');
  });

  it('is horizontal for a floating pane, a document pane and a layout without a document', () => {
    const floating = snap(stack('drawing'), { floating: [{ bounds: { left: 0, top: 0 }, root: stack('draw') }] });
    expect(paneOrientation(floating, PANES, 'draw')).toBe('horizontal');
    expect(paneOrientation(snap(h(stack('draw'), stack('drawing'))), PANES, 'drawing')).toBe('horizontal');
    expect(paneOrientation(snap(h(stack('draw'), stack('modify'))), PANES, 'draw')).toBe('horizontal');
  });
});

// S1: what Mercator's own layout functions hand the dock on a phone (#498).
// Bundled by mercator-fold.mjs: `mercator:sketch-panes` is Mercator's real sketch-panes.ts, with its three constants
// from tool-windows.ts stubbed (that file pulls in Mercator's whole command catalogue).
import { foldSketches, unfoldSketches } from 'mercator:sketch-panes';
import { showDockPane, dockFitPanes, toDockSnapshot } from '@mintplayer/ui-core/dock';

const tools = ['select', 'draw', 'modify', 'annotate', 'blocks', 'layers', 'text', 'dimensions', 'points', 'parcels', 'survey', 'sheets'];
const panes: Record<string, { title: string; kind?: 'tool'; size?: 'auto' }> = {
  drawing: { title: 'Drawing' },
  ...Object.fromEntries(tools.map((pane) => [pane, { title: pane, kind: 'tool' as const, size: 'auto' as const }])),
};

// defaultToolLayout(dock) on a narrow dock (tool-windows.ts:217-227): the drawing over one stack of every window, no sizes.
const phone = {
  root: {
    kind: 'split' as const,
    direction: 'vertical' as const,
    children: [
      { kind: 'stack' as const, panes: ['drawing'] },
      { kind: 'stack' as const, panes: tools, activePane: 'select' },
    ],
  },
  floating: [],
};

const sizesOf = (layout: { root: unknown }) => (layout.root as { sizes?: number[] }).sizes ?? 'none';
const fits = (layout: unknown) => dockFitPanes(toDockSnapshot(layout as never), panes as never).length > 0;
const report = (name: string, layout: { root: unknown }) => console.log(`${name.padEnd(44)} sizes ${JSON.stringify(sizesOf(layout)).padEnd(10)} fitted: ${fits(layout)}`);

report('defaultToolLayout (narrow)', phone);
// editor.component.ts:369, unfoldDrawing: unfoldSketches(foldSketches(this.layout()), kept, sketches)
const folded = foldSketches(phone as never);
report('foldSketches(layout)', folded);
const unfolded = unfoldSketches(folded, null, new Set());
report('unfoldSketches(foldSketches(layout))', unfolded);
// editor.component.ts:372: showDockPane(layout, active.pane, paneOptions): the dock's own helper.
report('showDockPane(layout) (ui-core)', showDockPane(phone as never, 'drawing', panes as never));
report('showDockPane(unfoldSketches(...)) (ui-core)', showDockPane(unfolded as never, 'drawing', panes as never));

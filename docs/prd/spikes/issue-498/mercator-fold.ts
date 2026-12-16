// S1: what Mercator's own layout functions hand the dock on a phone (#498).
// Bundled by mercator-fold.mjs: `mercator:sketch-panes` is Mercator's real sketch-panes.ts, with what it imports from
// tool-windows.ts stubbed (three constants and isRecord; that file pulls in Mercator's whole command catalogue).
import { foldSketches, unfoldSketches, withSketchBeside } from 'mercator:sketch-panes';
import { showDockPane, dockFitPanes, toDockSnapshot } from '@mintplayer/ui-core/dock';

const tools = ['select', 'draw', 'modify', 'annotate', 'blocks', 'layers', 'text', 'dimensions', 'points', 'parcels', 'survey', 'sheets'];
const panes: Record<string, { title: string; kind?: 'tool'; size?: 'auto' }> = {
  drawing: { title: 'Drawing' },
  'sketch:2': { title: 'Sketch' },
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

// #504 S1: a second sketch below the drawing, on a phone. Which panes the dock fits, as Mercator hands the layout over
// and once the dock has normalized it (any helper does; showDockPane stands for them, and for the dock's own intake).
type Node = { kind: 'stack'; panes: string[] } | { kind: 'split'; direction: string; sizes?: number[]; children: Node[] };
const shape = (node: Node): string =>
  node.kind === 'stack'
    ? node.panes.length > 2 ? 'tools' : node.panes.join('+')
    : `${node.direction[0]}${node.sizes ? `[${node.sizes.map((s) => +s.toFixed(3)).join(',')}]` : ''}(${node.children.map(shape).join(', ')})`;
const fitted = (layout: unknown) => dockFitPanes(toDockSnapshot(layout as never), panes as never).length > 0;
const both = (name: string, layout: { root: unknown }) => {
  const normalized = showDockPane(layout as never, 'drawing', panes as never);
  console.log(`${name}\n  as handed over  ${shape(layout.root as Node)}  fitted: ${fitted(layout)}`);
  console.log(`  normalized      ${shape(normalized.root as Node)}  fitted: ${fitted(normalized)}`);
};
// editor.component.ts:416, sketchAsked(beside) on a host taller than wide: withSketchBeside(layout, pane, active, 'vertical').
both('withSketchBeside(layout, sketch:2, drawing, vertical)', withSketchBeside(phone as never, 'sketch:2', 'drawing', 'vertical'));
// editor.component.ts:369, unfoldDrawing with a kept tree of the drawing over its sketch, as keepSketches stores it.
const kept = { kind: 'split' as const, direction: 'vertical' as const, sizes: [1, 1], children: [{ kind: 'stack' as const, panes: ['drawing'] }, { kind: 'stack' as const, panes: ['sketch:2'] }] };
both('unfoldSketches(foldSketches(layout), kept below)', unfoldSketches(foldSketches(phone as never), kept as never, new Set(['drawing', 'sketch:2'])));

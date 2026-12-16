// #504 S1: which sized stacks the dock fits once it has normalized a layout, for the four ways a parent split and a
// same-direction child can carry weights. Bundled and run by run.mjs:
//   node docs/prd/spikes/issue-504/run.mjs docs/prd/spikes/issue-504/matrix.ts
import { cloneDockSnapshot, dockFitPanes, normalizeDockSnapshot, toDockSnapshot } from '@mintplayer/ui-core/dock';

const panes = {
  doc: { title: 'Document' },
  inner: { title: 'Inner tools', kind: 'tool', size: 'auto' },
  outer: { title: 'Outer tools', kind: 'tool', size: 'auto' },
} as const;

type Node = { kind: 'stack'; panes: string[]; activePane?: string } | { kind: 'split'; direction: string; sizes?: number[]; children: Node[] };
const stack = (pane: string): Node => ({ kind: 'stack', panes: [pane], activePane: pane });
const shape = (node: Node | null): string =>
  node === null
    ? 'null'
    : node.kind === 'stack'
      ? node.panes.join('+')
      : `${node.direction[0]}${node.sizes ? `[${node.sizes.map((s) => +s.toFixed(3)).join(',')}]` : ''}(${node.children.map(shape).join(', ')})`;

// vertical(vertical(doc, inner), outer): `inner` is fitted by the child split, `outer` by the parent.
const cases: [string, number[] | undefined, number[] | undefined][] = [
  ['parent weights, child weights', [0.7, 0.3], [0.6, 0.4]],
  ['parent none,    child weights', undefined, [1, 1]],
  ['parent none,    child none   ', undefined, undefined],
  ['parent weights, child none   ', [0.7, 0.3], undefined],
];

cases.forEach(([name, parent, child]) => {
  const root: Node = {
    kind: 'split',
    direction: 'vertical',
    ...(parent ? { sizes: parent } : {}),
    children: [{ kind: 'split', direction: 'vertical', ...(child ? { sizes: child } : {}), children: [stack('doc'), stack('inner')] }, stack('outer')],
  };
  const before = toDockSnapshot({ root, floating: [] } as never);
  const after = normalizeDockSnapshot(cloneDockSnapshot(before), panes as never);
  const again = normalizeDockSnapshot(cloneDockSnapshot(after), panes as never);
  console.log(`${name}  as given: ${shape(root).padEnd(34)} fits ${JSON.stringify(dockFitPanes(before, panes as never)).padEnd(19)}`);
  console.log(`${' '.repeat(name.length)}  normalized: ${shape(after.root as Node).padEnd(32)} fits ${JSON.stringify(dockFitPanes(after, panes as never)).padEnd(19)} idempotent: ${shape(again.root as Node) === shape(after.root as Node)}`);
});

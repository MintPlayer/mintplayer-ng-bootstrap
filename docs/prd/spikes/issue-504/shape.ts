// #504 S2: what the dock decides from a layout's shape, for a kept nest and for its flat form. The raw functions, on
// trees nobody has normalized (a helper normalizes on intake, which flattens the nest before D1).
//   node docs/prd/spikes/issue-504/run.mjs docs/prd/spikes/issue-504/shape.ts
import {
  dockAutoHideSide,
  dockNodeAtEdge,
  dockNodeBeside,
  dockNodeBesideAncestor,
  dockPaneAnchors,
  findStackContainingPane,
  toDockSnapshot,
} from '@mintplayer/ui-core/dock';

const panes = {
  doc: { title: 'Document' },
  sketch: { title: 'Sketch' },
  toolA: { title: 'A', kind: 'tool' },
  toolB: { title: 'B', kind: 'tool', size: 'auto' },
  added: { title: 'Added', kind: 'tool' },
} as const;

type Node = { kind: 'stack'; panes: string[]; activePane?: string } | { kind: 'split'; direction: 'horizontal' | 'vertical'; sizes?: number[]; children: Node[] };
const s = (pane: string): Node => ({ kind: 'stack', panes: [pane], activePane: pane });
const v = (children: Node[], sizes?: number[]): Node => ({ kind: 'split', direction: 'vertical', children, ...(sizes ? { sizes } : {}) });
const shape = (node: Node | null): string =>
  node === null
    ? 'null'
    : node.kind === 'stack'
      ? node.panes.join('+')
      : `${node.direction[0]}${node.sizes ? `[${node.sizes.map((x) => +x.toFixed(3)).join(',')}]` : ''}(${node.children.map(shape).join(', ')})`;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const stackOf = (root: Node, pane: string) => findStackContainingPane(root as never, pane)!;
const row = (what: string, nested: unknown, flat: unknown) =>
  console.log(`${what.padEnd(46)} nested ${JSON.stringify(nested).padEnd(44)} flat ${JSON.stringify(flat).padEnd(44)} ${JSON.stringify(nested) === JSON.stringify(flat) ? 'same' : 'DIFFERS'}`);

const pairs: [string, Node, Node][] = [
  ['v(v[1,1](doc, sketch), toolB)', v([v([s('doc'), s('sketch')], [1, 1]), s('toolB')]), v([s('doc'), s('sketch'), s('toolB')])],
  ['v(v[1,1](doc, toolA), toolB)', v([v([s('doc'), s('toolA')], [1, 1]), s('toolB')]), v([s('doc'), s('toolA'), s('toolB')])],
  ['v(doc, v[1,1](toolA, toolB))', v([s('doc'), v([s('toolA'), s('toolB')], [1, 1])]), v([s('doc'), s('toolA'), s('toolB')])],
];

pairs.forEach(([name, nested, flat]) => {
  console.log(`\n${name}`);
  // The auto-hide side of every tool (#494 D3).
  ['toolA', 'toolB'].forEach((pane) => {
    if (!findStackContainingPane(nested as never, pane)) return;
    row(`dockAutoHideSide(${pane})`, dockAutoHideSide(nested as never, stackOf(nested, pane), panes as never), dockAutoHideSide(flat as never, stackOf(flat, pane), panes as never));
  });
  // Where a closed pane is remembered (its 'beside' anchors), and where reopening it puts it back.
  ['toolA', 'toolB'].forEach((pane) => {
    if (!findStackContainingPane(nested as never, pane)) return;
    const anchors = (root: Node) => dockPaneAnchors(toDockSnapshot({ root, floating: [] } as never), pane).map((a: any) => `${a.zone} of ${a.pane}`);
    row(`dockPaneAnchors(${pane})`, anchors(nested), anchors(flat));
    const reopen = (root: Node) => {
      const tree = clone(root);
      const anchor = dockPaneAnchors(toDockSnapshot({ root: tree, floating: [] } as never), pane).find((a: any) => a.kind === 'beside') as any;
      stackOf(tree, pane).panes = [];
      const panesLeft = (node: Node): Node | null => {
        if (node.kind === 'stack') return node.panes.length ? node : null;
        const children = node.children.map(panesLeft).filter((c): c is Node => c !== null);
        return children.length === 1 ? children[0] : { ...node, children };
      };
      const rest = panesLeft(tree)!;
      return shape(dockNodeBesideAncestor(rest as never, stackOf(rest, anchor.pane), s(pane) as never, anchor.zone) as Node);
    };
    row(`close ${pane}, reopen at its anchor`, reopen(nested), reopen(flat));
  });
  // A pane docked beside the document, at its bottom: a drop beside a stack (dockNodeBeside), and a reopen (BesideAncestor).
  const besideDoc = (root: Node) => {
    const tree = clone(root);
    return shape(dockNodeBeside(tree as never, stackOf(tree, 'doc'), s('added') as never, 'bottom') as Node);
  };
  const ancestorDoc = (root: Node) => {
    const tree = clone(root);
    return shape(dockNodeBesideAncestor(tree as never, stackOf(tree, 'doc'), s('added') as never, 'bottom') as Node);
  };
  const edge = (root: Node) => shape(dockNodeAtEdge(clone(root) as never, s('added') as never, 'bottom', 0.25) as Node);
  row('dockNodeBeside(doc, bottom)', besideDoc(nested), besideDoc(flat));
  row('dockNodeBesideAncestor(doc, bottom)', ancestorDoc(nested), ancestorDoc(flat));
  row('dockNodeAtEdge(bottom)', edge(nested), edge(flat));
});

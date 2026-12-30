import { chartRecord, DEFAULT_FLOW_MESSAGES, kindRecord, type FlowBlock, type FlowChart, type FlowConnection, type FlowKind, type FlowShape } from '@mintplayer/ui-core/flowchart';
import { parseText, toText } from './generated/mermaid';

export interface MermaidNote {
  /** From 1. */
  readonly line: number;
  /** `left-out`: Mermaid the document can't hold. `unknown`: not understood. `not-a-flowchart`: nothing was read. */
  readonly code: 'left-out' | 'unknown' | 'not-a-flowchart';
  readonly text: string;
}
export interface MermaidResult {
  /** Null when the text isn't a flowchart. Every block is at 0,0: give it to `editor.replace(chart, { arrange: true })`. */
  readonly chart: FlowChart | null;
  readonly direction: 'down' | 'right';
  /** Everything that was not taken over. Show it: a silent loss looks like a bug. */
  readonly notes: readonly MermaidNote[];
}

/** The exits of a decision are named; every other block has one way out for all its connections, as Mermaid has. */
const YES = new Set(['yes', 'y', 'true', 'ja', 'oui', 'si', 'sí']);
const NO = new Set(['no', 'n', 'false', 'nee', 'nein', 'non']);

/**
 * Mermaid `flowchart` text as a chart. Blocks get the standard kinds; a decision's connections go to its "yes" and "no" exits
 * by their label, or in order; a third one gives it a port of its own.
 */
export function parseMermaid(text: string): MermaidResult {
  const read = parseText(text);
  const notes = read.notes as readonly MermaidNote[] & { code: string }[];
  const direction = read.direction as 'down' | 'right';
  if (notes.some((n) => n.code === 'not-a-flowchart')) return { chart: null, direction, notes };

  const groups = read.groups.map((g) => ({ id: g.id, label: g.label, ...(g.parent && { parent: g.parent }) }));
  // A subgraph can be linked to in Mermaid; a group here can't, and shares its ids with the blocks.
  const taken = new Set(groups.map((g) => g.id));
  const nodes = [...read.nodes.values()].filter((n) => !taken.has(n.id));
  const known = new Map(nodes.map((n) => [n.id, n]));
  const links = read.links.filter((l) => known.has(l.from) && known.has(l.to));

  const exits = new Map<string, string[]>();
  const portOf = (from: string, label: string): string => {
    if (known.get(from)?.shape !== 'decision') return 'out';
    const used = exits.get(from) ?? [];
    exits.set(from, used);
    const word = label.trim().toLowerCase();
    const wanted = YES.has(word) ? 'yes' : NO.has(word) ? 'no' : !used.includes('yes') ? 'yes' : 'no';
    const port = !used.includes(wanted) ? wanted : ['yes', 'no'].find((p) => !used.includes(p)) ?? `exit${used.length + 1}`;
    used.push(port);
    return port;
  };
  const connections = links.map((l, i): FlowConnection => {
    const port = portOf(l.from, l.label);
    return {
      id: `c${i + 1}`,
      from: { block: l.from, port },
      to: { block: l.to, port: 'in' },
      ...(l.label && { label: l.label }),
      ...(l.stroke !== 'solid' && { stroke: l.stroke as FlowConnection['stroke'] }),
      ...(l.arrow !== 'end' && { arrow: l.arrow as FlowConnection['arrow'] }),
    };
  });

  const blocks = nodes.map((n): FlowBlock => {
    const kind = kindRecord({ kind: n.shape, shape: n.shape as FlowShape, label: '' }, 'yes', 'no');
    const more = (exits.get(n.id) ?? []).filter((p) => p !== 'yes' && p !== 'no');
    const lines = n.text.split('\n').length;
    // An annotation has one port at its side, and Mermaid's arrows go in and out of everything.
    const own = n.shape === 'annotation' || more.length > 0 || (n.shape !== 'decision' && links.filter((l) => l.from === n.id).length > 1);
    return {
      id: n.id,
      kind: n.shape,
      x: 0,
      y: 0,
      width: kind.width,
      height: kind.height + (lines - 1) * 20,
      text: n.text,
      ...(own && {
        ports: n.shape === 'decision'
          ? [{ id: 'in', side: 'top' as const, direction: 'in' as const }, { id: 'yes', side: 'bottom' as const, direction: 'out' as const, limit: 1 }, { id: 'no', side: 'right' as const, direction: 'out' as const, limit: 1 },
            ...more.map((id) => ({ id, side: 'left' as const, direction: 'out' as const, limit: 1 }))]
          : [{ id: 'in', side: 'top' as const, direction: 'in' as const }, { id: 'out', side: 'bottom' as const, direction: 'out' as const }],
      }),
      ...(n.group && { group: n.group }),
    };
  });
  return { chart: { version: 1, blocks, connections, ...(groups.length > 0 && { groups }) }, direction, notes };
}

/**
 * A chart as Mermaid text. Positions, colours, lanes, sub-charts, bends and an app's `data` are not in Mermaid and are left out.
 * `kinds`: the app's, for the symbol of each.
 */
export function toMermaid(chart: FlowChart, options: { kinds?: readonly FlowKind[]; direction?: 'down' | 'right' } = {}): string {
  const shapes = new Map(options.kinds?.map((k) => [k.kind, k.shape ?? 'process']));
  return toText(chartRecord(chart), options.direction === 'right', (kind) => shapes.get(kind) ?? (kind in DEFAULT_FLOW_MESSAGES.shapes ? kind : 'process'));
}

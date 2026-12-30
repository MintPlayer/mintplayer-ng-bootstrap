import { problems } from './generated/check';
import * as doc from './generated/document';
import { apply, invert, Edit, type Patch } from './generated/edit';
import { Kind, standardKind } from './generated/scene';
import { SHAPES } from './generated/shapes';
import type {
  FlowBlock, FlowChart, FlowConnection, FlowEdit, FlowEditName, FlowGroup, FlowKind, FlowLanes, FlowPatch, FlowPort, FlowProblem, FlowShape, FlowSide, FlowTone,
} from './types';

/**
 * Plain JSON to the Polyglot records and back (PRD D18). A record that came from an app's object gives that very object
 * back, so what didn't change stays `===` for the app. Nothing here changes an object of the app.
 */
type Data = unknown;
const plainOf = new WeakMap<object, object>();

const known = <R extends object, P extends object>(record: R, make: (record: R) => P): P => {
  const had = plainOf.get(record) as P | undefined;
  if (had) return had;
  const plain = make(record);
  plainOf.set(record, plain);
  return plain;
};
const from = <P extends object, R extends object>(plain: P, record: R): R => {
  plainOf.set(record, plain);
  return record;
};

export const portRecord = (p: FlowPort) => new doc.Port(p.id, p.side, p.direction ?? 'both', p.label ?? '', p.limit ?? 0, p.at ?? -1);
export const plainPort = (p: doc.Port): FlowPort => ({
  id: p.id,
  side: p.side as FlowSide,
  ...(p.direction !== 'both' && { direction: p.direction as FlowPort['direction'] }),
  ...(p.label && { label: p.label }),
  ...(p.limit > 0 && { limit: p.limit }),
  ...(p.at >= 0 && { at: p.at }),
});

/** Whole px, also from an app that computed a half one. */
const px = Math.round;

export const blockRecord = (b: FlowBlock): doc.Block<Data> =>
  from(b, new doc.Block<Data>(
    b.id, b.kind, px(b.x), px(b.y), px(b.width), px(b.height), b.text, b.data,
    b.tone ?? null, b.ports?.map(portRecord) ?? null, b.group ?? null, b.lane ?? null, b.chart ? chartRecord(b.chart) : null,
  ));
export const plainBlock = (record: doc.Block<Data>): FlowBlock =>
  known(record, (b) => ({
    id: b.id,
    kind: b.kind,
    x: b.x,
    y: b.y,
    width: b.width,
    height: b.height,
    text: b.text,
    ...(b.data !== undefined && { data: b.data }),
    ...(b.tone && { tone: b.tone as FlowTone }),
    ...(b.ports && { ports: b.ports.map(plainPort) }),
    ...(b.group && { group: b.group }),
    ...(b.lane && { lane: b.lane }),
    ...(b.chart && { chart: plainChart(b.chart) }),
  }));

export const connectionRecord = (c: FlowConnection): doc.Connection =>
  from(c, new doc.Connection(
    c.id, new doc.End(c.from.block, c.from.port), new doc.End(c.to.block, c.to.port), c.label ?? '',
    c.line ?? 'orthogonal', c.stroke ?? 'solid', c.arrow ?? 'end', (c.waypoints ?? []).map((p) => new doc.Point(px(p.x), px(p.y))),
  ));
export const plainConnection = (record: doc.Connection): FlowConnection =>
  known(record, (c) => ({
    id: c.id,
    from: { block: c.source.block, port: c.source.port },
    to: { block: c.target.block, port: c.target.port },
    ...(c.label && { label: c.label }),
    ...(c.line !== 'orthogonal' && { line: c.line as FlowConnection['line'] }),
    ...(c.stroke !== 'solid' && { stroke: c.stroke as FlowConnection['stroke'] }),
    ...(c.arrow !== 'end' && { arrow: c.arrow as FlowConnection['arrow'] }),
    ...(c.waypoints.length > 0 && { waypoints: c.waypoints.map(({ x, y }) => ({ x, y })) }),
  }));

const groupRecord = (g: FlowGroup) => from(g, new doc.Group(g.id, g.label, g.folded ?? false, g.parent ?? null));
const plainGroup = (record: doc.Group): FlowGroup =>
  known(record, (g) => ({ id: g.id, label: g.label, ...(g.folded && { folded: true }), ...(g.parent && { parent: g.parent }) }));

export const lanesRecord = (l: FlowLanes) => from(l, new doc.Lanes(l.direction, l.items.map((i) => new doc.Lane(i.id, i.label, px(i.size)))));
export const plainLanes = (record: doc.Lanes): FlowLanes =>
  known(record, (l) => ({ direction: l.direction as FlowLanes['direction'], items: l.items.map(({ id, label, size }) => ({ id, label, size })) }));

export const chartRecord = (c: FlowChart): doc.Chart<Data> =>
  from(c, new doc.Chart<Data>(c.blocks.map(blockRecord), c.connections.map(connectionRecord), (c.groups ?? []).map(groupRecord), c.lanes ? lanesRecord(c.lanes) : null));
export const plainChart = (record: doc.Chart<Data>): FlowChart =>
  known(record, (c) => ({
    version: 1,
    blocks: c.blocks.map(plainBlock),
    connections: c.connections.map(plainConnection),
    ...(c.groups.length > 0 && { groups: c.groups.map(plainGroup) }),
    ...(c.lanes && { lanes: plainLanes(c.lanes) }),
  }));

const patchRecord = (p: FlowPatch): Patch<Data> => {
  switch (p.of) {
    case 'block':
      return { tag: 'BlockPatch', before: p.before ? blockRecord(p.before) : null, after: p.after ? blockRecord(p.after) : null, at: p.at, to: p.to };
    case 'connection':
      return { tag: 'ConnectionPatch', before: p.before ? connectionRecord(p.before) : null, after: p.after ? connectionRecord(p.after) : null, at: p.at, to: p.to };
    case 'group':
      return { tag: 'GroupPatch', before: p.before ? groupRecord(p.before) : null, after: p.after ? groupRecord(p.after) : null, at: p.at, to: p.to };
    case 'lanes':
      return { tag: 'LanesPatch', before: p.before ? lanesRecord(p.before) : null, after: p.after ? lanesRecord(p.after) : null };
  }
};
const sides = <R, P>(p: { before: R | null; after: R | null }, plain: (r: R) => P) => ({
  ...(p.before && { before: plain(p.before) }),
  ...(p.after && { after: plain(p.after) }),
});
const plainPatch = (p: Patch<Data>): FlowPatch => {
  switch (p.tag) {
    case 'BlockPatch':
      return { of: 'block', ...sides(p, plainBlock), at: p.at, to: p.to };
    case 'ConnectionPatch':
      return { of: 'connection', ...sides(p, plainConnection), at: p.at, to: p.to };
    case 'GroupPatch':
      return { of: 'group', ...sides(p, plainGroup), at: p.at, to: p.to };
    case 'LanesPatch':
      return { of: 'lanes', ...sides(p, plainLanes) };
  }
};
export const editRecord = (e: FlowEdit): Edit<Data> => new Edit<Data>(e.name, [...e.path], e.patches.map(patchRecord));
export const plainEdit = (e: Edit<Data>): FlowEdit => ({ name: e.name as FlowEditName, path: e.path, patches: e.patches.map(plainPatch) });

/** The chart after an edit: what another tab, or a server that keeps the document, does with a `chartEdit`. */
export const applyFlowEdit = <D>(chart: FlowChart<D>, edit: FlowEdit<D>): FlowChart<D> => plainChart(apply(chartRecord(chart), editRecord(edit))) as FlowChart<D>;

/** The edit that takes `edit` back. */
export const invertFlowEdit = <D>(edit: FlowEdit<D>): FlowEdit<D> => plainEdit(invert(editRecord(edit))) as FlowEdit<D>;

/** An app's kind, completed from the standard kind of its shape. */
export const kindRecord = (k: FlowKind, yes: string, no: string): Kind => {
  const base = standardKind(k.shape ?? 'process', yes, no);
  return new Kind(k.kind, k.label, k.shape === null ? '' : base.shape, k.width ?? base.width, k.height ?? base.height, k.ports?.map(portRecord) ?? base.ports, k.tone ?? null);
};
export const FLOW_SHAPES = SHAPES as readonly FlowShape[];

// --- reading what comes from outside ---

type Check = (value: unknown, at: string, wrong: (at: string) => void) => void;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Far beyond any chart, and small enough that sums and squares stay whole numbers of 32 bits. */
const FURTHEST = 1_000_000;

const text: Check = (v, at, wrong) => { if (typeof v !== 'string') wrong(at); };
const id: Check = (v, at, wrong) => { if (typeof v !== 'string' || !v) wrong(at); };
const flag: Check = (v, at, wrong) => { if (typeof v !== 'boolean') wrong(at); };
const number = (least: number, most: number): Check => (v, at, wrong) => { if (typeof v !== 'number' || !(v >= least && v <= most)) wrong(at); };
const oneOf = (...values: string[]): Check => (v, at, wrong) => { if (!values.includes(v as string)) wrong(at); };
const optional = (check: Check): Check => (v, at, wrong) => { if (v !== undefined) check(v, at, wrong); };
const list = (check: Check): Check => (v, at, wrong) => { if (Array.isArray(v)) v.forEach((item, i) => check(item, `${at}[${i}]`, wrong)); else wrong(at); };
const shape = (fields: Record<string, Check>): Check => (v, at, wrong) => {
  if (!isObject(v)) return wrong(at);
  Object.entries(fields).forEach(([name, check]) => check(v[name], at ? `${at}.${name}` : name, wrong));
};

const place = number(-FURTHEST, FURTHEST);
const size = number(1, 20_000);
const end = shape({ block: id, port: id });
const chartFields: Check = (v, at, wrong) => shape({
  blocks: list(shape({
    id, kind: id, x: place, y: place, width: size, height: size, text,
    tone: optional(oneOf('primary', 'secondary', 'success', 'danger', 'warning', 'info')),
    ports: optional(list(shape({
      id, side: oneOf('top', 'right', 'bottom', 'left'), direction: optional(oneOf('in', 'out', 'both')), label: optional(text),
      limit: optional(number(0, FURTHEST)), at: optional(number(0, 100)),
    }))),
    group: optional(id), lane: optional(id), chart: optional(chartFields),
  })),
  connections: list(shape({
    id, from: end, to: end, label: optional(text), line: optional(oneOf('orthogonal', 'straight', 'curved')),
    stroke: optional(oneOf('solid', 'dashed', 'thick')), arrow: optional(oneOf('end', 'start', 'both', 'none')),
    waypoints: optional(list(shape({ x: place, y: place }))),
  })),
  groups: optional(list(shape({ id, label: text, folded: optional(flag), parent: optional(id) }))),
  lanes: optional(shape({ direction: oneOf('vertical', 'horizontal'), items: list(shape({ id, label: text, size })) })),
})(v, at, wrong);

/**
 * Checks a chart from outside: a file, a paste, a server. `value` may be JSON text. Nothing is repaired: `chart` is null
 * when anything is wrong, and `problems` says what. Fields it doesn't know are dropped, except inside `data`.
 */
export function parseFlowChart(value: unknown): { chart: FlowChart | null; problems: readonly FlowProblem[] } {
  const fail = (code: FlowProblem['code'], what = '') => ({ chart: null, problems: [{ code, id: what, path: [] }] });
  let input = value;
  if (typeof value === 'string') {
    try {
      input = JSON.parse(value);
    } catch {
      return fail('not-a-chart');
    }
  }
  if (!isObject(input) || !Array.isArray(input['blocks'])) return fail('not-a-chart');
  if (input['version'] !== 1) return fail('unknown-version', String(input['version']));
  const wrong: FlowProblem[] = [];
  chartFields(input, '', (at) => wrong.push({ code: 'bad-value', id: at, path: [] }));
  if (wrong.length) return { chart: null, problems: wrong };
  const record = chartRecord(input as unknown as FlowChart);
  const found = problems(record).map((p) => ({ code: p.code as FlowProblem['code'], id: p.id, path: p.path }));
  return found.length ? { chart: null, problems: found } : { chart: cleaned(record), problems: [] };
}

/** Made anew from the record, so a field from outside that nobody knows doesn't travel along. */
const cleaned = (record: doc.Chart<Data>): FlowChart => {
  const fresh = (c: doc.Chart<Data>): doc.Chart<Data> => new doc.Chart(
    c.blocks.map((b) => new doc.Block(b.id, b.kind, b.x, b.y, b.width, b.height, b.text, b.data, b.tone, b.ports, b.group, b.lane, b.chart && fresh(b.chart))),
    c.connections.map((l) => new doc.Connection(l.id, l.source, l.target, l.label, l.line, l.stroke, l.arrow, l.waypoints)),
    c.groups.map((g) => new doc.Group(g.id, g.label, g.folded, g.parent)),
    c.lanes && new doc.Lanes(c.lanes.direction, c.lanes.items),
  );
  return plainChart(fresh(record));
};

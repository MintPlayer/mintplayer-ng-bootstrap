import { Announcer } from '@mintplayer/ui-core/announce';
import { History } from '@mintplayer/ui-core/history';
import { centred, fitted, panned, revealed, toContent, View, zoomedAt, Area } from '@mintplayer/ui-core/pan-zoom';
import { Machine } from '@mintplayer/ui-core/store';
import * as act from './generated/actions';
import { freeExits, refusal, related } from './generated/check';
import * as doc from './generated/document';
import { apply, chartAt, Draft, invert, type Edit } from './generated/edit';
import { drawn, noJumps, Uprights, type Drawn } from './generated/line';
import { Routes } from './generated/router';
import { anchorOf, Kinds, portsOf, sceneOf, type Edge, type Node, type Scene } from './generated/scene';
import { neighbour, outlineOf, type OutlineItem } from './generated/spatial';
import { blockRecord, chartRecord, editRecord, FLOW_SHAPES, kindRecord, lanesRecord, parseFlowChart, plainBlock, plainChart, plainConnection, plainEdit, portRecord } from './json';
import { flowMessages, type FlowMessages, type FlowRefusal } from './messages';
import type {
  FlowBlock, FlowChart, FlowConnection, FlowEdit, FlowEditName, FlowEnd, FlowKind, FlowLanes, FlowPoint, FlowPort, FlowSide, FlowTone,
} from './types';

type Data = unknown;
type ChartRecord = doc.Chart<Data>;

/** `flowchart-layout`'s `layeredLayout`, or an app's own. Gives the edit that puts everything in its place, or null. */
export type FlowLayout = (chart: ChartRecord, kinds: Kinds, options: FlowLayoutOptions, ids: readonly string[]) => Draft<Data>;
export interface FlowLayoutOptions {
  /** Default `down`. A chart with lanes flows along them. */
  readonly direction?: 'down' | 'right';
  /** Px between blocks side by side; default 50. */
  readonly gap?: number;
  /** Px between one layer and the next; default 64. */
  readonly layerGap?: number;
}

export interface FlowEditorOptions {
  readonly chart?: FlowChart;
  /** The app's kinds of block; default the standard symbols. */
  readonly kinds?: readonly FlowKind[];
  /** Asked before every change, undo and redo included: `true`, or the reason why not, which is shown and announced. */
  readonly canChange?: (edit: FlowEdit, chart: FlowChart) => true | string;
  /** Asked while a connection is made, and before it is: `true`, or the reason why not. */
  readonly canConnect?: (from: FlowTarget, to: FlowTarget, chart: FlowChart) => true | string;
  /** May connections lead back to where they came from? Default true. */
  readonly loops?: boolean;
  /** `layeredLayout` from `@mintplayer/ui-core/flowchart-layout`. Without it nothing is arranged, and it isn't shipped. */
  readonly layout?: FlowLayout;
  readonly layoutOptions?: FlowLayoutOptions;
  /** The line of new connections; default `orthogonal`. */
  readonly line?: 'orthogonal' | 'straight' | 'curved';
  /** Px that blocks snap to; 0 is off. Default 10. */
  readonly grid?: number;
  /** Pan, zoom, select and open, but no changes. */
  readonly readonly?: boolean;
  readonly messages?: Partial<FlowMessages>;
}

/** One end of a connection, as a rule sees it. */
export interface FlowTarget {
  readonly block: FlowBlock;
  readonly port: FlowPort;
}

export interface FlowSelection {
  /** Blocks and folded groups. */
  readonly blocks: readonly string[];
  readonly connections: readonly string[];
}

/** Marks of a running chart: not in the document, no undo step, and no render (PRD D6). */
export interface FlowMarks {
  readonly active?: readonly string[];
  /** Block or connection id → what is wrong with it. */
  readonly errors?: Readonly<Record<string, string>>;
}

/** Something that takes a second tap or key: where a block goes, or what a port leads to. */
export type FlowMode =
  | { readonly type: 'idle' }
  | { readonly type: 'place'; readonly kind: string }
  | { readonly type: 'move'; readonly ids: readonly string[] }
  | { readonly type: 'connect'; readonly from: FlowEnd; readonly target: FlowEnd | null }
  | { readonly type: 'reconnect'; readonly connection: string; readonly end: 'from' | 'to'; readonly target: FlowEnd | null }
  | { readonly type: 'bend'; readonly connection: string }
  | { readonly type: 'several' };

export interface FlowState {
  /** Changes with every edit. `editor.chart` is its plain form. */
  readonly document: ChartRecord;
  /** The blocks whose sub-charts are open, from the outside in. */
  readonly path: readonly string[];
  readonly selection: FlowSelection;
  /** The block the keyboard is at. */
  readonly focus: string | null;
  readonly view: View;
  /** The surface's window, 0 × 0 until it is there. */
  readonly size: { readonly width: number; readonly height: number };
  readonly mode: FlowMode;
  /** The block, connection or group whose text is being edited in place. */
  readonly editing: { readonly of: 'block' | 'connection' | 'group'; readonly id: string } | null;
  /** Said and shown: a refusal, or what to do now. */
  readonly notice: string;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Counts up when kinds, messages or rules are replaced. */
  readonly settings: number;
}

/** A kind on its way from the palette, in client px. The surface under the pointer shows it and takes the drop. */
export interface FlowCarry {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly phase: 'over' | 'drop' | 'cancel';
}

export const FLOW_LEAST_ZOOM = 0.1;
export const FLOW_MOST_ZOOM = 4;
const IDLE: FlowMode = { type: 'idle' };
const NOTHING: FlowSelection = { blocks: [], connections: [] };
const EMPTY = new doc.Chart<Data>([], [], [], null);

/**
 * A flowchart and everything that is done to it: the document, the undo history, the selection, the view and the marks. No
 * DOM. The components show one and the app may hold it; `<bs-flowchart [(chart)]>` makes its own.
 *
 * On a server make one per request, never one for the module.
 */
export class FlowEditor extends Machine<FlowState> {
  readonly announcer = new Announcer({ clearAfterMs: 4000 });
  #options: FlowEditorOptions;
  #messages: FlowMessages;
  #kinds: Kinds;
  #history = new History<Edit<Data>>(200);
  #marks: FlowMarks = {};
  readonly #marked = new Set<(marks: FlowMarks) => void>();
  readonly #edited = new Set<(edit: FlowEdit, chart: FlowChart) => void>();
  readonly #seen = new Set<(view: View) => void>();
  readonly #carried = new Set<(carry: FlowCarry) => void>();

  constructor(options: FlowEditorOptions = {}) {
    super({
      document: options.chart ? chartRecord(options.chart) : EMPTY,
      path: [],
      selection: NOTHING,
      focus: null,
      view: new View(0, 0, 1),
      size: { width: 0, height: 0 },
      mode: IDLE,
      editing: null,
      notice: '',
      canUndo: false,
      canRedo: false,
      settings: 0,
    });
    this.#options = options;
    this.#messages = flowMessages(options.messages);
    this.#kinds = this.#makeKinds();
  }

  // --- what it holds ---

  /** The whole document as plain JSON: the same object until something changes. */
  get chart(): FlowChart {
    return plainChart(this.snapshot.document);
  }
  get options(): FlowEditorOptions {
    return this.#options;
  }
  get messages(): FlowMessages {
    return this.#messages;
  }
  get kinds(): Kinds {
    return this.#kinds;
  }
  get readonly(): boolean {
    return this.#options.readonly ?? false;
  }
  /** The kinds a palette shows. */
  get paletteKinds(): readonly FlowKind[] {
    return this.#declared().filter((k) => !k.hidden);
  }
  /** The chart of the open level, as records. */
  get level(): ChartRecord {
    return this.levelOf(this.snapshot);
  }
  levelOf(state: FlowState): ChartRecord {
    return chartAt(state.document, [...state.path]) ?? EMPTY;
  }

  /** Replaces rules, kinds, texts or settings; `undefined` puts one back to its default. The chart stays. */
  configure(options: Omit<FlowEditorOptions, 'chart'>): void {
    this.#options = { ...this.#options, ...options };
    this.#messages = flowMessages(this.#options.messages);
    this.#kinds = this.#makeKinds();
    this.#scenes = null;
    this.update((s) => ({ settings: s.settings + 1 }));
  }

  #declared(): readonly FlowKind[] {
    return this.#options.kinds ?? FLOW_SHAPES.map((shape) => ({ kind: shape, shape, label: this.#messages.shapes[shape] }));
  }
  #makeKinds(): Kinds {
    const { yes, no, shapes } = this.#messages;
    // A chart may hold a standard block that the app doesn't offer, after an import for one.
    const standard = FLOW_SHAPES.map((shape) => kindRecord({ kind: shape, shape, label: shapes[shape] }, yes, no));
    return new Kinds([...standard, ...this.#declared().map((k) => kindRecord(k, yes, no))]);
  }

  /** Another document. Clears the history: undoing into a chart that is gone would corrupt this one. */
  load(chart: FlowChart): void {
    if (chart === this.chart) return;
    this.#history = new History<Edit<Data>>(200);
    const document = chartRecord(chart);
    this.batch(() => {
      this.update({ document, mode: IDLE, editing: null, canUndo: false, canRedo: false, notice: '' });
      if (!chartAt(document, [...this.snapshot.path])) this.update({ path: [] });
      this.#prune();
    });
  }

  // --- scenes and routes, worked out once per document ---

  #scenes: { level: ChartRecord; scene: Scene; routes: Routes; uprights: Uprights; lines: Map<string, Drawn>; byId: Map<string, Node>; names: Map<string, string> } | null = null;

  #drawing(state: FlowState = this.snapshot) {
    const level = this.levelOf(state);
    const had = this.#scenes;
    if (had?.level === level) return had;
    const scene = sceneOf(level, this.#kinds);
    // Only what changed near a connection is looked at again; the result is that of routing everything.
    const routes = had?.routes ?? new Routes(scene);
    if (had) routes.update(scene);
    this.#scenes = { level, scene, routes, uprights: new Uprights(scene, routes), lines: new Map(), byId: new Map(scene.nodes.map((n) => [n.id, n])), names: new Map() };
    return this.#scenes;
  }
  sceneOf(state: FlowState): Scene {
    return this.#drawing(state).scene;
  }
  get scene(): Scene {
    return this.#drawing().scene;
  }
  node(id: string): Node | null {
    return this.#drawing().byId.get(id) ?? null;
  }
  edge(id: string): Edge | null {
    return this.scene.edges.find((e) => e.id === id) ?? null;
  }
  routeOf(id: string): readonly doc.Point[] {
    return this.#drawing().routes.of(id);
  }
  /** How a connection is drawn at rest. */
  lineOf(edge: Edge, state: FlowState = this.snapshot): Drawn {
    const d = this.#drawing(state);
    const had = d.lines.get(edge.id);
    if (had) return had;
    const points = d.routes.of(edge.id);
    const line = drawn(edge, points, d.uprights.jumps(points, edge.id));
    d.lines.set(edge.id, line);
    return line;
  }
  /** The chart with an edit that isn't made yet, and the lines that it changes: what a gesture shows. */
  preview(draft: Draft<Data>, ids: readonly string[]): { scene: Scene; lines: Map<string, Drawn> } {
    const scene = sceneOf(draft.chart, this.#kinds);
    const edges = new Map(scene.edges.map((e) => [e.id, e]));
    const lines = new Map<string, Drawn>();
    this.#drawing().routes.during(scene, [...ids]).forEach((route) => {
      const edge = edges.get(route.id);
      if (edge) lines.set(route.id, drawn(edge, route.points, noJumps()));
    });
    return { scene, lines };
  }

  // --- changes ---

  onEdit(listener: (edit: FlowEdit, chart: FlowChart) => void): () => void {
    this.#edited.add(listener);
    return () => this.#edited.delete(listener);
  }

  /**
   * Makes a change, unless there is nothing to change, the editor is read-only, or `canChange` says no. `join`: changes
   * with the same key, one after another, are one undo step.
   */
  commit(name: FlowEditName, draft: Draft<Data>, options: { join?: string; select?: FlowSelection; quiet?: boolean } = {}): boolean {
    if (this.readonly || draft.patches.length === 0) return false;
    const edit = draft.edit(name, [...this.snapshot.path]);
    if (!this.#allowed(edit)) return false;
    this.#history.push(edit, options.join ?? '');
    this.#put(edit, options.select);
    if (!options.quiet) this.say(this.#messages.changed(name, edit.patches.filter((p) => p.tag === 'BlockPatch').length));
    return true;
  }

  /** An edit from elsewhere, another tab or a log: it can be undone like one of the user's own. */
  dispatch(edit: FlowEdit): boolean {
    const record = editRecord(edit);
    if (this.readonly || !this.#allowed(record)) return false;
    this.#history.push(record, '');
    this.#put(record);
    return true;
  }

  #allowed(edit: Edit<Data>): boolean {
    const answer = this.#options.canChange?.(plainEdit(edit), this.chart) ?? true;
    if (answer === true) return true;
    this.refuse(answer);
    return false;
  }

  #put(edit: Edit<Data>, select?: FlowSelection): void {
    this.batch(() => {
      const document = apply(this.snapshot.document, edit);
      this.update({ document, canUndo: this.#history.canUndo, canRedo: this.#history.canRedo, notice: '' });
      if (select) this.update({ selection: select, focus: select.blocks[0] ?? this.snapshot.focus });
      this.#prune();
    });
    const plain = plainEdit(edit);
    [...this.#edited].forEach((listener) => listener(plain, this.chart));
  }

  /** What is gone can't be selected, edited or gone into. */
  #prune(): void {
    const s = this.snapshot;
    if (!chartAt(s.document, [...s.path])) this.update({ path: [] });
    const { nodes, edges } = this.scene;
    const has = new Set(nodes.map((n) => n.id));
    const lines = new Set(edges.map((e) => e.id));
    const blocks = s.selection.blocks.filter((id) => has.has(id));
    const connections = s.selection.connections.filter((id) => lines.has(id));
    if (blocks.length !== s.selection.blocks.length || connections.length !== s.selection.connections.length) this.update({ selection: { blocks, connections } });
    if (s.focus && !has.has(s.focus)) this.update({ focus: blocks[0] ?? null });
    const editing = s.editing;
    if (editing && !(editing.of === 'block' ? has.has(editing.id) : editing.of === 'connection' ? lines.has(editing.id) : doc.findGroup(this.level, editing.id))) this.update({ editing: null });
  }

  undo(): boolean {
    return this.#travel(this.#history.peekUndo().map((e) => invert(e)), 'undo');
  }
  redo(): boolean {
    return this.#travel(this.#history.peekRedo(), 'redo');
  }
  #travel(edits: readonly Edit<Data>[], way: 'undo' | 'redo'): boolean {
    if (this.readonly) return false;
    if (!edits.length) {
      this.say(way === 'undo' ? this.#messages.nothingToUndo : this.#messages.nothingToRedo);
      return false;
    }
    if (!edits.every((e) => this.#allowed(e))) return false;
    if (way === 'undo') this.#history.undone();
    else this.#history.redone();
    this.batch(() => {
      // Show where it happens.
      this.update({ path: edits[0].path, mode: IDLE, editing: null });
      edits.forEach((e) => this.#put(e));
    });
    const name = edits[0].name as FlowEditName;
    this.say(way === 'undo' ? this.#messages.undone(name) : this.#messages.redone(name));
    return true;
  }

  /** Ends the undo step: a next move by key is one of its own. */
  seal(): void {
    this.#history.seal();
  }

  // --- blocks ---

  /** A new block of a kind, not in the chart yet. `at` is its centre. */
  blockOf(kind: string, at: FlowPoint): FlowBlock {
    const k = this.#kinds.find(kind);
    const own = this.#declared().find((d) => d.kind === kind);
    const data = own?.data?.();
    const taken = doc.blockIds(this.level);
    this.level.groups.forEach((g) => taken.add(g.id));
    return {
      id: doc.freeId(taken, 'b'),
      kind,
      x: Math.round(at.x - k.width / 2),
      y: Math.round(at.y - k.height / 2),
      width: k.width,
      height: k.height,
      text: own?.text ?? own?.label ?? k.label,
      ...(data !== undefined && { data }),
    };
  }

  /** Adds a block. Without a place: in the middle of the window, or the next free place below. */
  add(kind: string, at?: FlowPoint): string | null {
    const { width, height } = this.snapshot.size;
    const middle = at ?? toContent(this.snapshot.view, width / 2, height / 2);
    const block = blockRecord(this.blockOf(kind, middle));
    const rect = at ? block.rect : act.freePlace(this.scene, block.rect);
    const draft = new Draft<Data>(this.level);
    draft.addBlock(act.relaned(new doc.Block(block.id, block.kind, rect.x, rect.y, block.width, block.height, block.text, block.data, null, null, null, null, null), this.level.lanes));
    return this.commit('add', draft, { select: { blocks: [block.id], connections: [] } }) ? block.id : null;
  }

  /** Adds a block after an exit, connected to it: at a place (its centre), or the next free one. */
  addAfter(from: FlowEnd, kind: string, at?: FlowPoint): string | null {
    const node = this.node(from.block);
    const port = node && doc.findPort(node.ports, from.port);
    if (!node || !port) return null;
    const k = this.#kinds.find(kind);
    const rect = act.placeAfter(this.scene, anchorOf(node, port), k.width, k.height);
    const block = this.blockOf(kind, at ?? { x: rect.centerX, y: rect.centerY });
    const group = doc.findBlock(this.level, from.block)?.group;
    const draft = act.appended(this.level, this.#kinds, new doc.End(from.block, from.port), act.relaned(blockRecord({ ...block, ...(group && { group }) }), this.level.lanes), this.#line);
    return this.commit('add', draft, { select: { blocks: [block.id], connections: [] } }) ? block.id : null;
  }

  /** Puts a block into a connection: a new one of a kind, or one that is in the chart already. */
  insertOn(connection: string, what: { kind: string; at?: FlowPoint } | { block: string; x: number; y: number }): string | null {
    let block: doc.Block<Data> | null;
    if ('block' in what) {
      const own = doc.findBlock(this.level, what.block);
      if (!own || !this.isLoose(what.block)) return null;
      block = act.relaned(new doc.Block(own.id, own.kind, Math.round(what.x), Math.round(what.y), own.width, own.height, own.text, own.data, own.tone, own.ports, own.group, own.lane, own.chart), this.level.lanes);
    } else {
      const line = this.edge(connection);
      if (!line) return null;
      const at = what.at ?? { x: (line.source.x + line.target.x) / 2, y: (line.source.y + line.target.y) / 2 };
      block = act.relaned(blockRecord(this.blockOf(what.kind, at)), this.level.lanes);
    }
    if (!block) return null;
    const draft = act.insertedOn(this.level, this.#kinds, connection, block);
    return this.commit('insert', draft, { select: { blocks: [block.id], connections: [] } }) ? block.id : null;
  }

  /** Has no connections, so it may go into one. */
  isLoose(id: string): boolean {
    return !this.level.connections.some((c) => c.source.block === id || c.target.block === id);
  }

  move(ids: readonly string[], dx: number, dy: number, join?: string): boolean {
    return this.commit('move', this.moved(ids, dx, dy), { join, quiet: !!join });
  }
  moved(ids: readonly string[], dx: number, dy: number): Draft<Data> {
    return act.moved(this.level, [...ids], Math.round(dx), Math.round(dy));
  }
  resize(id: string, rect: { x: number; y: number; width: number; height: number }, join?: string): boolean {
    return this.commit('resize', this.resized(id, rect), { join });
  }
  resized(id: string, r: { x: number; y: number; width: number; height: number }): Draft<Data> {
    return act.placed(this.level, id, new doc.Rect(Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)));
  }

  /** Changes fields of one block; `undefined` clears one that may be absent. */
  setBlock(id: string, patch: Partial<Omit<FlowBlock, 'id'>>, name: FlowEditName = 'data'): boolean {
    const block = doc.findBlock(this.level, id);
    if (!block) return false;
    const draft = new Draft<Data>(this.level);
    draft.setBlock(blockRecord({ ...plainBlock(block), ...patch, id }));
    return this.commit(name, draft);
  }
  /** `height`: what the text needs, when that is more than the block has. */
  setText(id: string, text: string, height?: number): boolean {
    const block = doc.findBlock(this.level, id);
    if (!block) return false;
    return this.setBlock(id, { text, height: Math.max(block.height, Math.ceil(height ?? 0)) }, 'text');
  }
  setTone(ids: readonly string[], tone: FlowTone | null): boolean {
    const draft = new Draft<Data>(this.level);
    this.level.blocks.filter((b) => ids.includes(b.id)).forEach((b) => draft.setBlock(new doc.Block(b.id, b.kind, b.x, b.y, b.width, b.height, b.text, b.data, tone, b.ports, b.group, b.lane, b.chart)));
    return this.commit('tone', draft);
  }
  setPorts(id: string, ports: readonly FlowPort[] | null): boolean {
    const block = doc.findBlock(this.level, id);
    if (!block) return false;
    const draft = new Draft<Data>(this.level);
    const records = ports?.map(portRecord) ?? null;
    const names = new Set((records ?? this.#kinds.find(block.kind).ports).map((p) => p.id));
    // A connection can't stay on a port that is gone.
    this.level.connections
      .filter((c) => (c.source.block === id && !names.has(c.source.port)) || (c.target.block === id && !names.has(c.target.port)))
      .forEach((c) => draft.removeConnection(c.id));
    draft.setBlock(new doc.Block(block.id, block.kind, block.x, block.y, block.width, block.height, block.text, block.data, block.tone, records, block.group, block.lane, block.chart));
    return this.commit('ports', draft);
  }

  /** Deletes what is given, or what is selected. */
  remove(what: FlowSelection = this.snapshot.selection, name: FlowEditName = 'remove'): boolean {
    // The keyboard goes on beside what it deletes, and not at the start.
    const next = [...what.blocks].map((id) => ['up', 'left', 'right', 'down'].map((d) => neighbour(this.scene, id, d)).find((n) => n && !what.blocks.includes(n))).find(Boolean) ?? null;
    const done = this.commit(name, act.removed(this.level, [...what.blocks], [...what.connections]), { select: NOTHING });
    if (done && what.blocks.length) this.update({ focus: next });
    return done;
  }

  // --- connections ---

  get #line(): string {
    return this.#options.line ?? 'orthogonal';
  }

  /** `true`, or why `from` can't lead to `to`. `replacing`: the connection whose end moves. */
  mayConnect(from: FlowEnd, to: FlowEnd, replacing = ''): true | string {
    const level = this.level;
    const no = refusal(level, this.#kinds, new doc.End(from.block, from.port), new doc.End(to.block, to.port), this.#options.loops ?? true, replacing);
    if (no) return this.#messages.refused[no as FlowRefusal];
    const target = (end: FlowEnd): FlowTarget => {
      const block = doc.findBlock(level, end.block)!;
      const p = doc.findPort(portsOf(block, this.#kinds), end.port)!;
      return { block: plainBlock(block), port: { id: p.id, side: p.side as FlowSide, direction: p.direction as FlowPort['direction'], label: p.label, limit: p.limit } };
    };
    return this.#options.canConnect?.(target(from), target(to), this.chart) ?? true;
  }

  connect(from: FlowEnd, to: FlowEnd): boolean {
    const answer = this.mayConnect(from, to);
    if (answer !== true) {
      this.refuse(answer);
      return false;
    }
    return this.commit('connect', act.connected(this.level, this.#kinds, new doc.End(from.block, from.port), new doc.End(to.block, to.port), this.#line));
  }

  reconnect(id: string, end: 'from' | 'to', to: FlowEnd): boolean {
    const c = doc.findConnection(this.level, id);
    if (!c) return false;
    const from = end === 'from' ? to : { block: c.source.block, port: c.source.port };
    const target = end === 'to' ? to : { block: c.target.block, port: c.target.port };
    const answer = this.mayConnect(from, target, id);
    if (answer !== true) {
      this.refuse(answer);
      return false;
    }
    return this.commit('reconnect', act.reconnected(this.level, this.#kinds, id, new doc.End(from.block, from.port), new doc.End(target.block, target.port)));
  }

  /** Every end that `from` may lead to, or that may lead to it, in the order of the document. */
  targets(mode: FlowMode): FlowEnd[] {
    if (mode.type !== 'connect' && mode.type !== 'reconnect') return [];
    const c = mode.type === 'reconnect' ? doc.findConnection(this.level, mode.connection) : null;
    if (mode.type === 'reconnect' && !c) return [];
    return this.scene.nodes.filter((n) => !n.folded).flatMap((n) => n.ports.map((p) => ({ block: n.id, port: p.id }))).filter((end) => this.fits(mode, end) === true);
  }
  /** May this port be the other end of what is under way? */
  fits(mode: FlowMode, end: FlowEnd): true | string {
    if (mode.type === 'connect') {
      // Drawn backwards, from an entry: the other end is where it comes from.
      const backwards = this.node(mode.from.block)?.ports.find((p) => p.id === mode.from.port)?.direction === 'in';
      return backwards ? this.mayConnect(end, mode.from) : this.mayConnect(mode.from, end);
    }
    if (mode.type !== 'reconnect') return this.#messages.refused.missing;
    const c = doc.findConnection(this.level, mode.connection);
    if (!c) return this.#messages.refused.missing;
    return mode.end === 'to' ? this.mayConnect(c.source, end, c.id) : this.mayConnect(end, c.target, c.id);
  }

  /** The chart with other bends in a connection: for a gesture, before the edit. */
  bent(id: string, points: readonly FlowPoint[]): Draft<Data> {
    const draft = new Draft<Data>(this.level);
    const c = doc.findConnection(this.level, id);
    if (c) draft.setConnection(new doc.Connection(c.id, c.source, c.target, c.label, c.line, c.stroke, c.arrow, points.map((p) => new doc.Point(p.x, p.y))));
    return draft;
  }

  setConnection(id: string, patch: Partial<Omit<FlowConnection, 'id' | 'from' | 'to'>>, name: FlowEditName = 'connection', join?: string): boolean {
    const c = doc.findConnection(this.level, id);
    if (!c) return false;
    const next = { ...plainConnection(c), ...patch };
    const draft = new Draft<Data>(this.level);
    draft.setConnection(new doc.Connection(
      c.id, c.source, c.target, next.label ?? '', next.line ?? 'orthogonal', next.stroke ?? 'solid', next.arrow ?? 'end',
      (next.waypoints ?? []).map((p) => new doc.Point(Math.round(p.x), Math.round(p.y))),
    ));
    return this.commit(name, draft, { join });
  }

  // --- selection and focus ---

  select(selection: Partial<FlowSelection>, how: 'only' | 'add' | 'toggle' = 'only'): void {
    const now = this.snapshot.selection;
    const merge = (had: readonly string[], ids: readonly string[] = []) => {
      if (how === 'only') return [...ids];
      if (how === 'add') return [...new Set([...had, ...ids])];
      return [...had.filter((id) => !ids.includes(id)), ...ids.filter((id) => !had.includes(id))];
    };
    const next = { blocks: merge(now.blocks, selection.blocks), connections: merge(now.connections, selection.connections) };
    const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
    if (!same(now.blocks, next.blocks) || !same(now.connections, next.connections)) this.update({ selection: next });
  }
  selectAll(): void {
    this.select({ blocks: this.scene.nodes.map((n) => n.id), connections: this.scene.edges.map((e) => e.id) });
  }
  /** Everything before or after what is selected. */
  selectRelated(where: 'before' | 'after'): void {
    const ids = this.snapshot.selection.blocks.flatMap((id) => related(this.level, id, where === 'before'));
    this.select({ blocks: [...new Set(ids)].filter((id) => this.node(id)) }, 'add');
  }
  focusOn(id: string | null): void {
    this.update({ focus: id });
  }
  neighbour(id: string, direction: 'up' | 'down' | 'left' | 'right'): string | null {
    return neighbour(this.scene, id, direction);
  }

  // --- copy and paste ---

  /** What is selected, as text for the clipboard; '' without a selected block. */
  copy(ids: readonly string[] = this.snapshot.selection.blocks): string {
    const piece = act.fragment(this.level, [...ids]);
    return piece.blocks.length ? JSON.stringify(plainChart(piece)) : '';
  }
  /** Text from the clipboard. `at`: where its top left corner goes; default a little beside where it was. */
  paste(text: string, at?: FlowPoint): boolean {
    const { chart } = parseFlowChart(text);
    if (!chart) {
      this.refuse(this.#messages.notAChart);
      return false;
    }
    return this.#paste(chartRecord(chart), 'paste', at);
  }
  duplicate(): boolean {
    const piece = act.fragment(this.level, [...this.snapshot.selection.blocks]);
    return this.#paste(piece, 'duplicate');
  }
  #paste(piece: ChartRecord, name: FlowEditName, at?: FlowPoint): boolean {
    if (!piece.blocks.length) return false;
    const left = Math.min(...piece.blocks.map((b) => b.x));
    const top = Math.min(...piece.blocks.map((b) => b.y));
    // Beside the original, and beside a copy that is there already.
    const there = new Set(this.level.blocks.map((b) => `${b.x} ${b.y}`));
    let step = 20;
    while (!at && there.has(`${left + step} ${top + step}`)) step += 20;
    const { draft, ids } = act.pasted(this.level, piece, at ? Math.round(at.x) - left : step, at ? Math.round(at.y) - top : step);
    return this.commit(name, draft, { select: { blocks: ids, connections: [] } });
  }

  // --- arranging ---

  align(how: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom', ids: readonly string[] = this.snapshot.selection.blocks): boolean {
    return this.commit('align', act.aligned(this.level, this.scene, [...ids], how));
  }
  distribute(way: 'across' | 'down', ids: readonly string[] = this.snapshot.selection.blocks): boolean {
    return this.commit('distribute', act.distributed(this.level, this.scene, [...ids], way === 'across'));
  }
  /** Lays out the chart, or what is given, as one undo step. Nothing without a `layout`. */
  arrange(options: FlowLayoutOptions & { ids?: readonly string[] } = {}): boolean {
    const { layout, layoutOptions } = this.#options;
    if (!layout) return false;
    const { ids = [], ...own } = options;
    return this.commit('layout', layout(this.level, this.#kinds, { ...layoutOptions, ...own }, ids));
  }
  /** Earlier or later in the document, the order in which the outline reads. */
  reorder(id: string, by: number): boolean {
    return this.commit('order', act.reordered(this.level, id, by));
  }
  /** Another chart as one step that can be undone: an import. `load` is for a chart that has nothing to do with this one. */
  replace(chart: FlowChart, options: { arrange?: boolean } = {}): boolean {
    const by = chartRecord(chart);
    const { layout, layoutOptions } = this.#options;
    const placed = options.arrange && layout ? layout(by, this.#kinds, layoutOptions ?? {}, []).chart : by;
    return this.commit('replace', act.replaced(this.level, placed), { select: NOTHING });
  }

  // --- groups, lanes, sub-charts ---

  group(label = this.#messages.groupLabel, ids: readonly string[] = this.snapshot.selection.blocks): string | null {
    const taken = doc.groupIds(this.level);
    this.level.blocks.forEach((b) => taken.add(b.id));
    const id = doc.freeId(taken, 'g');
    return this.commit('group', act.grouped(this.level, [...ids], id, label)) ? id : null;
  }
  ungroup(id: string): boolean {
    return this.commit('ungroup', act.ungrouped(this.level, id));
  }
  fold(id: string, folded: boolean): boolean {
    const group = doc.findGroup(this.level, id);
    if (!group) return false;
    const done = this.commit('fold', act.relabelledGroup(this.level, id, group.label, folded));
    if (done && folded) this.batch(() => { this.select({ blocks: [id] }); this.focusOn(id); });
    return done;
  }
  setGroupLabel(id: string, label: string): boolean {
    const group = doc.findGroup(this.level, id);
    return !!group && this.commit('text', act.relabelledGroup(this.level, id, label, group.folded));
  }
  setLanes(lanes: FlowLanes | null): boolean {
    return this.commit('lanes', act.withLanes(this.level, lanes && lanesRecord(lanes)));
  }

  /** Goes into a block's sub-chart, making an empty one if it has none. */
  open(id: string): boolean {
    const block = doc.findBlock(this.level, id);
    if (!block) return false;
    if (!block.chart && !this.setBlock(id, { chart: { version: 1, blocks: [], connections: [] } }, 'subchart')) return false;
    this.goToLevel([...this.snapshot.path, id]);
    return true;
  }
  /** Shows another level; the last block of the old path is chosen on the way up. */
  goToLevel(path: readonly string[]): void {
    const old = this.snapshot.path;
    if (!chartAt(this.snapshot.document, [...path])) return;
    const from = path.length < old.length ? old[path.length] : null;
    this.#scenes = null;
    this.batch(() => {
      this.update({ path, mode: IDLE, editing: null, focus: from, selection: from ? { blocks: [from], connections: [] } : NOTHING });
      this.fit();
    });
  }

  // --- what is under way ---

  setMode(mode: FlowMode): void {
    if (this.readonly && mode.type !== 'idle' && mode.type !== 'several') return;
    const m = this.#messages;
    const name = (id: string) => this.node(id)?.text ?? '';
    const hint = {
      idle: () => '',
      several: () => '',
      place: () => m.placeHint(mode.type === 'place' ? this.#kinds.find(mode.kind).label : ''),
      move: () => m.moveHint,
      connect: () => m.connectHint(mode.type === 'connect' ? name(mode.from.block) : ''),
      reconnect: () => m.connectHint(''),
      bend: () => m.bendHint,
    }[mode.type]();
    this.update({ mode, editing: null, notice: hint });
    if (hint) this.say(hint);
  }
  /** The next or the previous possible target, for the keyboard. */
  stepTarget(by: 1 | -1): void {
    const mode = this.snapshot.mode;
    if (mode.type !== 'connect' && mode.type !== 'reconnect') return;
    const ends = this.targets(mode);
    if (!ends.length) {
      this.refuse(this.#messages.noTarget);
      return;
    }
    const at = ends.findIndex((e) => e.block === mode.target?.block && e.port === mode.target.port);
    const next = at < 0 ? (by > 0 ? 0 : ends.length - 1) : (at + by + ends.length) % ends.length;
    this.update({ mode: { ...mode, target: ends[next] } });
    this.reveal(ends[next].block);
    this.say(this.#messages.target(this.nameOf(ends[next].block), next + 1, ends.length));
  }
  /** Ends what is under way at a port. */
  finish(end: FlowEnd): boolean {
    const mode = this.snapshot.mode;
    const done = mode.type === 'connect' ? this.connect(mode.from, end) : mode.type === 'reconnect' ? this.reconnect(mode.connection, mode.end, end) : false;
    if (done) this.update({ mode: IDLE, notice: '' });
    return done;
  }
  cancel(): boolean {
    if (this.snapshot.mode.type === 'idle' && !this.snapshot.editing) return false;
    this.update({ mode: IDLE, editing: null, notice: '' });
    this.say(this.#messages.cancelled);
    return true;
  }
  edit(of: 'block' | 'connection' | 'group', id: string): void {
    if (!this.readonly) this.update({ editing: { of, id }, mode: IDLE, notice: '' });
  }
  stopEditing(): void {
    this.update({ editing: null });
  }
  /** Exits without a connection: where "add the next block" stands. */
  freeExits(node: Node, state: FlowState = this.snapshot): readonly doc.Port[] {
    return node.folded ? [] : freeExits(this.levelOf(state).connections, node.id, node.ports);
  }

  // --- the view ---

  setSize(width: number, height: number): void {
    const { size } = this.snapshot;
    if (size.width !== width || size.height !== height) this.update({ size: { width, height } });
  }
  setView(view: View): void {
    const { view: now } = this.snapshot;
    if (now.x !== view.x || now.y !== view.y || now.zoom !== view.zoom) this.update({ view });
  }
  pan(dx: number, dy: number): void {
    this.setView(panned(this.snapshot.view, dx, dy));
  }
  /** Times `factor`, round a point of the window; default its middle. */
  zoomBy(factor: number, at?: FlowPoint): void {
    const { view, size } = this.snapshot;
    this.setView(zoomedAt(view, view.zoom * factor, at?.x ?? size.width / 2, at?.y ?? size.height / 2, FLOW_LEAST_ZOOM, FLOW_MOST_ZOOM));
  }
  /** Everything in the window, not larger than life. */
  fit(): void {
    const { size } = this.snapshot;
    const { bounds, nodes } = this.scene;
    if (!size.width) return;
    if (!nodes.length) return this.setView(new View(size.width / 2, size.height / 2, 1));
    this.setView(fitted(bounds, size.width, size.height, 32, FLOW_LEAST_ZOOM, 1));
  }
  /** Moves the view only as far as needed to show a block. */
  reveal(id: string): void {
    const { view, size } = this.snapshot;
    const rect = this.node(id)?.rect;
    if (rect && size.width) this.setView(revealed(view, new Area(rect.x, rect.y, rect.width, rect.height), size.width, size.height, 24));
  }
  /** Selects a block and brings it to the middle; unfolds and opens what hides it. */
  goTo(id: string, path: readonly string[] = this.snapshot.path): void {
    this.batch(() => {
      if (path.join('/') !== this.snapshot.path.join('/')) this.goToLevel(path);
      const hidden = doc.foldedGroup(this.level, doc.findBlock(this.level, id)?.group ?? null);
      const shown = hidden ?? id;
      const rect = this.node(shown)?.rect;
      if (!rect) return;
      this.select({ blocks: [shown] });
      this.focusOn(shown);
      const { view, size } = this.snapshot;
      if (size.width) this.setView(centred(rect, size.width, size.height, Math.max(view.zoom, 0.5)));
    });
  }
  /** Blocks with these words in their text or kind, at every level, in the order of the document. */
  find(text: string): { id: string; path: readonly string[]; text: string }[] {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const look = (chart: ChartRecord, path: readonly string[]): { id: string; path: readonly string[]; text: string }[] =>
      chart.blocks.flatMap((b) => {
        const all = `${b.text} ${this.#kinds.find(b.kind).label}`.toLowerCase();
        return [...(words.every((w) => all.includes(w)) ? [{ id: b.id, path, text: b.text }] : []), ...(b.chart ? look(b.chart, [...path, b.id]) : [])];
      });
    return look(this.snapshot.document, []);
  }

  /** The label of a group that is unfolded. */
  sceneFrame(id: string): string {
    return this.scene.frames.find((f) => f.id === id)?.label ?? '';
  }

  /** Tells who shows the view about one that isn't committed yet: a pan or a zoom under way, once per frame. No render. */
  showView(view: View): void {
    [...this.#seen].forEach((listener) => listener(view));
  }
  onView(listener: (view: View) => void): () => void {
    this.#seen.add(listener);
    return () => this.#seen.delete(listener);
  }
  carry(carry: FlowCarry): void {
    [...this.#carried].forEach((listener) => listener(carry));
  }
  onCarry(listener: (carry: FlowCarry) => void): () => void {
    this.#carried.add(listener);
    return () => this.#carried.delete(listener);
  }

  // --- marks ---

  get marks(): FlowMarks {
    return this.#marks;
  }
  /** Shows what is running or wrong. Touches only the blocks concerned, so 60 times a second is fine. */
  mark(marks: FlowMarks): void {
    this.#marks = { ...this.#marks, ...marks };
    [...this.#marked].forEach((listener) => listener(this.#marks));
  }
  onMark(listener: (marks: FlowMarks) => void): () => void {
    this.#marked.add(listener);
    return () => this.#marked.delete(listener);
  }

  // --- words ---

  /** "Decision, Pin 3 high?, yes to Set pin 5, no to Wait". */
  nameOf(id: string, state: FlowState = this.snapshot): string {
    const { scene, byId, names } = this.#drawing(state);
    const had = names.get(id);
    if (had !== undefined) return had;
    const name = this.#name(scene, byId, id);
    names.set(id, name);
    return name;
  }
  #name(scene: Scene, byId: ReadonlyMap<string, Node>, id: string): string {
    const node = byId.get(id);
    if (!node) return '';
    const m = this.#messages;
    const exits = scene.edges.filter((e) => e.source.node === id).map((e) => ({ label: e.connection.label, target: byId.get(e.target.node)?.text ?? '' }));
    if (node.folded) return m.block('', m.folded(node.text), exits);
    const label = this.#kinds.find(node.kind).label;
    return [m.block(label, node.text === label ? '' : node.text, exits), node.nested ? m.hasSubchart : ''].filter(Boolean).join(', ');
  }
  connectionName(edge: Edge): string {
    return this.#messages.connection(this.node(edge.source.node)?.text ?? '', this.node(edge.target.node)?.text ?? '', edge.connection.label);
  }
  outline(state: FlowState = this.snapshot): OutlineItem[] {
    return outlineOf(this.levelOf(state), this.sceneOf(state));
  }
  /** Puts a text in the live region: what the app itself finds worth saying. */
  announce(text: string): void {
    this.announcer.announce(text);
  }
  say(text: string): void {
    this.announcer.announce(text);
  }
  /** Shows and says why something can't be done. */
  refuse(reason: string): void {
    this.update({ notice: reason });
    this.say(reason);
  }
  clearNotice(): void {
    if (this.snapshot.mode.type === 'idle') this.update({ notice: '' });
  }
}

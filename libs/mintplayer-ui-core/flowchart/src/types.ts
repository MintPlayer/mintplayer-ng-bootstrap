/**
 * The document as an app sees and saves it: plain JSON (PRD #187 §4.3). Positions and sizes are whole CSS px at 100 %.
 * Selection, zoom and marks are not in it; they live in the `FlowEditor`.
 */
export type FlowSide = 'top' | 'right' | 'bottom' | 'left';

/** The symbols of ISO 5807. Each is also the id of a standard kind. */
export type FlowShape =
  | 'terminator' | 'process' | 'decision' | 'data' | 'predefined-process' | 'preparation' | 'loop-start' | 'loop-end'
  | 'manual-input' | 'manual-operation' | 'document' | 'stored-data' | 'database' | 'display' | 'parallel' | 'connector'
  | 'off-page' | 'annotation';

/** A theme colour, never a CSS value. */
export type FlowTone = 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info';

export interface FlowPort {
  readonly id: string;
  readonly side: FlowSide;
  /** Default `both`. */
  readonly direction?: 'in' | 'out' | 'both';
  /** On the exit of a decision: "yes", "no". A new connection from here takes it over. */
  readonly label?: string;
  /** The most connections it takes; default no limit. */
  readonly limit?: number;
  /** Where on its side, in percent; default the ports of a side are spread evenly. */
  readonly at?: number;
}

export interface FlowBlock<D = unknown> {
  readonly id: string;
  /** One of the app's kinds, or a standard one, which has the name of its shape. */
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly text: string;
  /** The app's own. Never looked into, and handed back as the same object. */
  readonly data?: D;
  readonly tone?: FlowTone;
  /** Only when they differ from those of the kind. */
  readonly ports?: readonly FlowPort[];
  readonly group?: string;
  readonly lane?: string;
  /** A sub-chart. */
  readonly chart?: FlowChart<D>;
}

export interface FlowEnd {
  readonly block: string;
  readonly port: string;
}

export interface FlowPoint {
  readonly x: number;
  readonly y: number;
}

export interface FlowConnection {
  readonly id: string;
  readonly from: FlowEnd;
  readonly to: FlowEnd;
  readonly label?: string;
  /** Default `orthogonal`: right angles, round the blocks. */
  readonly line?: 'orthogonal' | 'straight' | 'curved';
  readonly stroke?: 'solid' | 'dashed' | 'thick';
  /** Default `end`. */
  readonly arrow?: 'end' | 'start' | 'both' | 'none';
  readonly waypoints?: readonly FlowPoint[];
}

export interface FlowGroup {
  readonly id: string;
  readonly label: string;
  readonly folded?: boolean;
  readonly parent?: string;
}

export interface FlowLane {
  readonly id: string;
  readonly label: string;
  readonly size: number;
}

export interface FlowLanes {
  /** `vertical`: columns. `horizontal`: rows. */
  readonly direction: 'vertical' | 'horizontal';
  readonly items: readonly FlowLane[];
}

export interface FlowChart<D = unknown> {
  readonly version: 1;
  readonly blocks: readonly FlowBlock<D>[];
  readonly connections: readonly FlowConnection[];
  readonly groups?: readonly FlowGroup[];
  readonly lanes?: FlowLanes;
}

/** A kind of block. Without `ports` it has an entry on top and an exit below, or those of its standard shape. */
export interface FlowKind {
  readonly kind: string;
  /** Its name in the palette and in the names of blocks. */
  readonly label: string;
  /** The outline; null for none, when the app's `block` slot draws everything. Default `process`. */
  readonly shape?: FlowShape | null;
  readonly width?: number;
  readonly height?: number;
  readonly ports?: readonly FlowPort[];
  readonly tone?: FlowTone;
  /** The text of a new block; default the label. */
  readonly text?: string;
  /** The `data` of a new block. */
  readonly data?: () => unknown;
  /** Leave it out of the palette. */
  readonly hidden?: boolean;
}

/** Before and after of one item. No `before`: added; no `after`: removed. `at` and `to`: its places in the document's order, or -1. */
export type FlowPatch<D = unknown> =
  | { readonly of: 'block'; readonly before?: FlowBlock<D>; readonly after?: FlowBlock<D>; readonly at: number; readonly to: number }
  | { readonly of: 'connection'; readonly before?: FlowConnection; readonly after?: FlowConnection; readonly at: number; readonly to: number }
  | { readonly of: 'group'; readonly before?: FlowGroup; readonly after?: FlowGroup; readonly at: number; readonly to: number }
  | { readonly of: 'lanes'; readonly before?: FlowLanes; readonly after?: FlowLanes };

export type FlowEditName =
  | 'add' | 'remove' | 'move' | 'resize' | 'text' | 'tone' | 'data' | 'ports' | 'connect' | 'reconnect' | 'connection' | 'waypoint'
  | 'insert' | 'paste' | 'cut' | 'duplicate' | 'align' | 'distribute' | 'group' | 'ungroup' | 'fold' | 'lanes' | 'order'
  | 'layout' | 'subchart' | 'replace';

/** One change, however many items it touches: one undo step. Data, so it can be logged, sent and replayed. */
export interface FlowEdit<D = unknown> {
  readonly name: FlowEditName;
  /** The blocks whose sub-charts lead to the chart that changed; empty for the document itself. */
  readonly path: readonly string[];
  readonly patches: readonly FlowPatch<D>[];
}

export interface FlowProblem {
  readonly code:
    | 'not-a-chart' | 'unknown-version' | 'bad-value' | 'double-id' | 'double-port' | 'unknown-block' | 'unknown-group' | 'unknown-lane'
    | 'group-in-itself';
  /** The item, or for a bad value where it is: `blocks[3].width`. */
  readonly id: string;
  readonly path: readonly string[];
}

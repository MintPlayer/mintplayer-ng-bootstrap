import type { FlowEditName, FlowProblem, FlowShape, FlowTone } from './types';

/** Why a connection isn't allowed, when the library itself says no. An app's own rule brings its own text. */
export type FlowRefusal = 'missing' | 'direction' | 'double' | 'limit' | 'loop';

/** Every text of the flowchart components. Give the ones you want to replace. */
export interface FlowMessages {
  /** The names of the standard kinds. */
  readonly shapes: Readonly<Record<FlowShape, string>>;
  readonly tones: Readonly<Record<FlowTone, string>>;
  readonly yes: string;
  readonly no: string;

  readonly chart: string;
  readonly toolbar: string;
  readonly instructions: string;
  readonly empty: string;
  readonly palette: string;
  readonly minimap: string;
  readonly outline: string;
  readonly search: string;
  readonly noMatch: string;

  /** A block's name: "Decision, Pin 3 high?, yes to Set pin 5, no to Wait". */
  readonly block: (kind: string, text: string, exits: readonly { label: string; target: string }[]) => string;
  readonly folded: (label: string) => string;
  readonly active: string;
  readonly error: string;
  readonly selected: string;
  readonly hasSubchart: string;
  readonly connection: (from: string, to: string, label: string) => string;
  readonly port: (label: string, direction: 'in' | 'out' | 'both') => string;
  readonly refused: Readonly<Record<FlowRefusal, string>>;
  readonly problem: (problem: FlowProblem) => string;

  readonly zoomIn: string;
  readonly zoomOut: string;
  readonly fit: string;
  readonly undo: string;
  readonly redo: string;
  readonly cut: string;
  readonly copy: string;
  readonly paste: string;
  readonly duplicate: string;
  readonly remove: string;
  readonly editText: string;
  readonly move: string;
  readonly size: string;
  readonly width: string;
  readonly height: string;
  readonly connect: string;
  readonly connectFrom: (exit: string) => string;
  readonly add: string;
  readonly addNext: (exit: string) => string;
  readonly insert: string;
  readonly selectMore: string;
  readonly selectAll: string;
  readonly selectBefore: string;
  readonly selectAfter: string;
  readonly align: Readonly<Record<'title' | 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom', string>>;
  readonly distributeAcross: string;
  readonly distributeDown: string;
  readonly group: string;
  readonly groupLabel: string;
  readonly ungroup: string;
  readonly fold: string;
  readonly unfold: string;
  readonly openSubchart: string;
  readonly closeSubchart: string;
  readonly newSubchart: string;
  readonly levels: string;
  readonly top: string;
  readonly arrange: string;
  readonly arrangeSelection: string;
  readonly arranged: string;
  readonly tone: string;
  readonly noTone: string;
  readonly label: string;
  readonly connections: string;
  readonly goTo: (text: string) => string;
  readonly lineTitle: string;
  readonly line: Readonly<Record<'orthogonal' | 'straight' | 'curved', string>>;
  readonly addBend: string;
  readonly removeBends: string;
  readonly moveStart: string;
  readonly moveEnd: string;
  readonly earlier: string;
  readonly later: string;
  readonly more: string;
  readonly done: string;
  readonly cancel: string;

  /** What to do now, while something is under way. */
  readonly placeHint: (what: string) => string;
  readonly moveHint: string;
  readonly connectHint: (from: string) => string;
  readonly bendHint: string;
  readonly target: (name: string, at: number, of: number) => string;
  readonly noTarget: string;

  /** Said after a change. */
  readonly changed: (name: FlowEditName, count: number) => string;
  readonly undone: (name: FlowEditName) => string;
  readonly redone: (name: FlowEditName) => string;
  readonly nothingToUndo: string;
  readonly nothingToRedo: string;
  readonly copied: (count: number) => string;
  readonly notAChart: string;
  /** The browser doesn't let the menu reach the clipboard. */
  readonly copyByKey: string;
  readonly pasteByKey: string;
  readonly cancelled: string;
}

const EDITS: Readonly<Record<FlowEditName, string>> = {
  add: 'Added', remove: 'Deleted', move: 'Moved', resize: 'Resized', text: 'Text changed', tone: 'Colour changed', data: 'Changed', ports: 'Ports changed',
  connect: 'Connected', reconnect: 'Connection moved', connection: 'Connection changed', waypoint: 'Bend changed', insert: 'Inserted', paste: 'Pasted',
  cut: 'Cut', duplicate: 'Duplicated', align: 'Aligned', distribute: 'Distributed', group: 'Grouped', ungroup: 'Ungrouped', fold: 'Folded or unfolded',
  lanes: 'Lanes changed', order: 'Order changed', layout: 'Arranged', subchart: 'Sub-chart added', replace: 'Chart replaced',
};
const PROBLEMS: Readonly<Record<FlowProblem['code'], string>> = {
  'not-a-chart': 'This is not a flowchart',
  'unknown-version': 'This version is not known',
  'bad-value': 'A value is missing or wrong',
  'double-id': 'An id is used twice',
  'double-port': 'A block has two ports with one id',
  'unknown-block': 'A connection leads to a block that is not there',
  'unknown-group': 'A group is named that is not there',
  'unknown-lane': 'A lane is named that is not there',
  'group-in-itself': 'A group is inside itself',
};

export const DEFAULT_FLOW_MESSAGES: FlowMessages = {
  shapes: {
    terminator: 'Start or end', process: 'Process', decision: 'Decision', data: 'Data', 'predefined-process': 'Predefined process', preparation: 'Preparation',
    'loop-start': 'Loop start', 'loop-end': 'Loop end', 'manual-input': 'Manual input', 'manual-operation': 'Manual operation', document: 'Document',
    'stored-data': 'Stored data', database: 'Database', display: 'Display', parallel: 'Parallel mode', connector: 'Connector', 'off-page': 'Off-page connector',
    annotation: 'Annotation',
  },
  tones: { primary: 'Primary', secondary: 'Secondary', success: 'Success', danger: 'Danger', warning: 'Warning', info: 'Info' },
  yes: 'yes',
  no: 'no',

  chart: 'Flowchart',
  toolbar: 'Flowchart tools',
  instructions:
    'Arrow keys go to the block on that side, N and P along the connections. Enter edits the text, C connects, plus adds a block, Alt with an arrow moves, Delete deletes. The outline has the same chart as a list.',
  empty: 'The chart is empty.',
  palette: 'Blocks to add',
  minimap: 'Overview',
  outline: 'Outline',
  search: 'Search for a block',
  noMatch: 'No block found',

  block: (kind, text, exits) => [kind, text, ...exits.map((e) => `${e.label ? `${e.label} ` : ''}to ${e.target}`)].filter(Boolean).join(', '),
  folded: (label) => `${label}, folded group`,
  active: 'active',
  error: 'has an error',
  selected: 'selected',
  hasSubchart: 'has a sub-chart',
  connection: (from, to, label) => `Connection from ${from} to ${to}${label ? `, ${label}` : ''}`,
  port: (label, direction) => label || (direction === 'in' ? 'Entry' : direction === 'out' ? 'Exit' : 'Port'),
  refused: {
    missing: 'There is nothing to connect to here.',
    direction: 'A connection goes from an exit to an entry.',
    double: 'These two are connected already.',
    limit: 'This port takes no more connections.',
    loop: 'This would make a loop.',
  },
  problem: (p) => `${PROBLEMS[p.code]}${p.id ? ` (${p.id})` : ''}.`,

  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit to the window',
  undo: 'Undo',
  redo: 'Redo',
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  duplicate: 'Duplicate',
  remove: 'Delete',
  editText: 'Edit the text',
  move: 'Move',
  size: 'Size',
  width: 'Width',
  height: 'Height',
  connect: 'Connect',
  connectFrom: (exit) => `Connect from ${exit}`,
  add: 'Add a block',
  addNext: (exit) => (exit ? `Add a block after ${exit}` : 'Add the next block'),
  insert: 'Insert a block',
  selectMore: 'Select several',
  selectAll: 'Select all',
  selectBefore: 'Select all before',
  selectAfter: 'Select all after',
  align: { title: 'Align', left: 'Align left', center: 'Align centres', right: 'Align right', top: 'Align top', middle: 'Align middles', bottom: 'Align bottom' },
  distributeAcross: 'Distribute across',
  distributeDown: 'Distribute down',
  group: 'Group',
  groupLabel: 'Group',
  ungroup: 'Ungroup',
  fold: 'Fold',
  unfold: 'Unfold',
  openSubchart: 'Open the sub-chart',
  closeSubchart: 'Back to the chart above',
  newSubchart: 'Make a sub-chart',
  levels: 'Where you are',
  top: 'Chart',
  arrange: 'Reflow',
  arrangeSelection: 'Reflow the selection',
  arranged: 'Everything is in its place already.',
  tone: 'Colour',
  noTone: 'No colour',
  label: 'Label',
  connections: 'Connections',
  goTo: (text) => `Go to ${text}`,
  lineTitle: 'Line',
  line: { orthogonal: 'Right angles', straight: 'Straight', curved: 'Curved' },
  addBend: 'Add a bend',
  removeBends: 'Remove the bends',
  moveStart: 'Move the start',
  moveEnd: 'Move the end',
  earlier: 'Earlier in the outline',
  later: 'Later in the outline',
  more: 'More',
  done: 'Done',
  cancel: 'Cancel',

  placeHint: (what) => `Choose the place for ${what}.`,
  moveHint: 'Choose the new place.',
  connectHint: (from) => `Choose what ${from} leads to. Arrow keys go through the targets, Enter connects, Escape cancels.`,
  bendHint: 'Choose the place of the bend.',
  target: (name, at, of) => `${name}, ${at} of ${of}`,
  noTarget: 'There is nothing this can be connected to.',

  changed: (name, count) => (count > 1 ? `${EDITS[name]}: ${count} blocks` : EDITS[name]),
  undone: (name) => `Undone: ${EDITS[name]}`,
  redone: (name) => `Redone: ${EDITS[name]}`,
  nothingToUndo: 'Nothing to undo',
  nothingToRedo: 'Nothing to redo',
  copied: (count) => (count === 1 ? 'Copied' : `Copied: ${count} blocks`),
  notAChart: 'What was pasted is not a flowchart.',
  copyByKey: 'Use Ctrl+C or Ctrl+X to copy or cut.',
  pasteByKey: 'Use Ctrl+V to paste.',
  cancelled: 'Cancelled',
};

/** The defaults with an app's own texts over them, also inside the nested ones. */
export function flowMessages(own?: Partial<FlowMessages> | null): FlowMessages {
  if (!own) return DEFAULT_FLOW_MESSAGES;
  const d = DEFAULT_FLOW_MESSAGES;
  return {
    ...d,
    ...own,
    shapes: { ...d.shapes, ...own.shapes },
    tones: { ...d.tones, ...own.tones },
    refused: { ...d.refused, ...own.refused },
    align: { ...d.align, ...own.align },
    line: { ...d.line, ...own.line },
  };
}

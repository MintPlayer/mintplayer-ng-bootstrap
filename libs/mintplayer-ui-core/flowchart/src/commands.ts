import type { FlowEditor, FlowSelection } from './editor';
import { findConnection, findGroup } from './generated/document';
import { exit as firstExit } from './generated/actions';
import type { FlowEnd, FlowPoint, FlowTone } from './types';

/** What a command leaves to the component, because it takes the clipboard or a form. */
export type FlowAsk = 'copy' | 'cut' | 'paste' | 'size';

/** One thing that can be done with what is selected: a button in the toolbar, an item in the menu, or both. */
export interface FlowCommand {
  readonly id: string;
  readonly label: string;
  /** Shown beside it, and what does the same. */
  readonly keys?: string;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  /** Of several that exclude each other. */
  readonly checked?: boolean;
  /** Replaces the menu's items. */
  readonly items?: readonly FlowCommand[];
  readonly run?: () => void;
  readonly ask?: FlowAsk;
}

const TONES: readonly FlowTone[] = ['primary', 'secondary', 'success', 'danger', 'warning', 'info'];

/** The kinds as commands: what "add" and "insert" offer. */
export function kindCommands(editor: FlowEditor, run: (kind: string) => void): FlowCommand[] {
  return editor.paletteKinds.map((k) => ({ id: `kind:${k.kind}`, label: k.label, run: () => run(k.kind) }));
}

export interface CommandOptions {
  /** Show targets as a list, instead of letting the user point at one: the outline does. */
  readonly list?: boolean;
  /** Where a new block goes: the pointer, for a menu that was opened with it. */
  readonly at?: FlowPoint;
}

/** Everything that can be done with a selection, in the order of a menu. The same for the pointer, taps, the keyboard and the outline. */
export function flowCommands(editor: FlowEditor, selection: FlowSelection = editor.snapshot.selection, options: CommandOptions = {}): FlowCommand[] {
  const { blocks, connections } = selection;
  if (blocks.length === 0 && connections.length === 1) return connectionCommands(editor, connections[0]);
  if (blocks.length === 0 && connections.length === 0) return chartCommands(editor, options);
  if (blocks.length === 1 && connections.length === 0) return blockCommands(editor, blocks[0], options);
  return severalCommands(editor, selection);
}

function chartCommands(editor: FlowEditor, { at }: CommandOptions): FlowCommand[] {
  const m = editor.messages;
  if (editor.readonly) return [{ id: 'fit', label: m.fit, keys: 'Ctrl+0', run: () => editor.fit() }];
  return [
    { id: 'add', label: m.add, items: kindCommands(editor, (kind) => editor.add(kind, at)) },
    { id: 'paste', label: m.paste, keys: 'Ctrl+V', ask: 'paste' },
    { id: 'select-all', label: m.selectAll, keys: 'Ctrl+A', run: () => editor.selectAll() },
    ...(editor.options.layout ? [{ id: 'arrange', label: m.arrange, run: () => void editor.arrange() }] : []),
    { id: 'fit', label: m.fit, keys: 'Ctrl+0', run: () => editor.fit() },
  ];
}

function blockCommands(editor: FlowEditor, id: string, { list }: CommandOptions): FlowCommand[] {
  const m = editor.messages;
  const node = editor.node(id);
  if (!node) return [];
  const edges = editor.scene.edges.filter((e) => e.source.node === id || e.target.node === id);
  const lines: FlowCommand[] = edges.length
    ? [{ id: 'connections', label: m.connections, items: edges.map((e) => ({ id: `connection:${e.id}`, label: editor.connectionName(e), ...(list ? { items: connectionCommands(editor, e.id) } : { run: () => editor.select({ connections: [e.id] }) }) })) }]
    : [];
  const nested: FlowCommand[] = node.nested || !editor.readonly
    ? [{ id: 'subchart', label: node.nested ? m.openSubchart : m.newSubchart, run: () => void editor.open(id) }]
    : [];
  if (node.folded) {
    return [
      ...(editor.readonly ? [] : [{ id: 'unfold', label: m.unfold, keys: 'Enter', run: () => void editor.fold(id, false) }]),
      ...lines,
      ...(editor.readonly ? [] : [remove(editor, { blocks: [id], connections: [] })]),
    ];
  }
  if (editor.readonly) return [...lines, ...nested, { id: 'copy', label: m.copy, keys: 'Ctrl+C', ask: 'copy' }];

  const exits = node.ports.filter((p) => p.direction !== 'in');
  const name = (label: string, direction: string) => m.port(label, direction as 'in' | 'out' | 'both');
  const connect = (from: FlowEnd): Partial<FlowCommand> =>
    list
      ? { items: editor.targets({ type: 'connect', from, target: null }).map((to) => ({ id: `to:${to.block}:${to.port}`, label: targetName(editor, to), run: () => void editor.connect(from, to) })) }
      : { run: () => editor.setMode({ type: 'connect', from, target: null }) };
  const free = editor.freeExits(node);
  const inGroup = editor.level.blocks.find((b) => b.id === id)?.group ?? null;
  return [
    { id: 'text', label: m.editText, keys: 'Enter', run: () => editor.edit('block', id) },
    ...(exits.length
      ? [{
          id: 'connect', label: m.connect, keys: 'C',
          ...(exits.length === 1
            ? connect({ block: id, port: exits[0].id })
            : { items: exits.map((p) => ({ id: `from:${p.id}`, label: m.connectFrom(name(p.label, p.direction)), ...connect({ block: id, port: p.id }) })) }),
        }]
      : []),
    ...(free.length
      ? [{
          id: 'next', label: m.addNext(''), keys: '+',
          items: free.length === 1
            ? kindCommands(editor, (kind) => editor.addAfter({ block: id, port: free[0].id }, kind))
            : free.map((p) => ({ id: `next:${p.id}`, label: m.addNext(name(p.label, p.direction)), items: kindCommands(editor, (kind) => editor.addAfter({ block: id, port: p.id }, kind)) })),
        }]
      : []),
    ...lines,
    { id: 'tone', label: m.tone, items: toneCommands(editor, [id], node.tone) },
    { id: 'size', label: m.size, ask: 'size' },
    ...(list ? order(editor, id) : [{ id: 'move', label: m.move, keys: 'Alt+↑↓←→', run: () => editor.setMode({ type: 'move', ids: [id] }) }]),
    ...nested,
    ...(inGroup ? [{ id: 'ungroup', label: m.ungroup, run: () => void editor.ungroup(inGroup) }] : [{ id: 'group', label: m.group, run: () => void editor.group(undefined, [id]) }]),
    { id: 'before', label: m.selectBefore, run: () => editor.selectRelated('before') },
    { id: 'after', label: m.selectAfter, run: () => editor.selectRelated('after') },
    ...clipboard(editor),
    remove(editor, { blocks: [id], connections: [] }),
  ];
}

function severalCommands(editor: FlowEditor, selection: FlowSelection): FlowCommand[] {
  const m = editor.messages;
  const ids = selection.blocks;
  if (editor.readonly) return ids.length ? [{ id: 'copy', label: m.copy, keys: 'Ctrl+C', ask: 'copy' }] : [];
  const sides = ['left', 'center', 'right', 'top', 'middle', 'bottom'] as const;
  return [
    ...(ids.length > 1
      ? [
          {
            id: 'align', label: m.align.title,
            items: [
              ...sides.map((how) => ({ id: `align:${how}`, label: m.align[how], run: () => void editor.align(how, ids) })),
              ...(ids.length > 2
                ? [
                    { id: 'distribute:across', label: m.distributeAcross, run: () => void editor.distribute('across', ids) },
                    { id: 'distribute:down', label: m.distributeDown, run: () => void editor.distribute('down', ids) },
                  ]
                : []),
            ],
          },
          { id: 'group', label: m.group, keys: 'Ctrl+G', run: () => void editor.group(undefined, ids) },
        ]
      : []),
    ...(ids.length
      ? [
          { id: 'tone', label: m.tone, items: toneCommands(editor, ids, null) },
          ...(editor.options.layout ? [{ id: 'arrange', label: m.arrangeSelection, run: () => void editor.arrange({ ids }) }] : []),
          { id: 'move', label: m.move, keys: 'Alt+↑↓←→', run: () => editor.setMode({ type: 'move', ids }) },
          ...clipboard(editor),
        ]
      : []),
    remove(editor, selection),
  ];
}

/** Also of use by itself: the heading of a group in the outline and on the surface. */
export function groupCommands(editor: FlowEditor, id: string): FlowCommand[] {
  const m = editor.messages;
  const group = findGroup(editor.level, id);
  if (!group || editor.readonly) return [];
  return [
    { id: 'text', label: m.editText, run: () => editor.edit('group', id) },
    { id: 'fold', label: group.folded ? m.unfold : m.fold, run: () => void editor.fold(id, !group.folded) },
    { id: 'ungroup', label: m.ungroup, run: () => void editor.ungroup(id) },
  ];
}

export function connectionCommands(editor: FlowEditor, id: string): FlowCommand[] {
  const m = editor.messages;
  const c = findConnection(editor.level, id);
  const edge = editor.edge(id);
  if (!c || !edge) return [];
  const ends: FlowCommand[] = [
    { id: 'source', label: m.goTo(editor.node(edge.source.node)?.text ?? ''), run: () => editor.goTo(edge.source.node) },
    { id: 'target', label: m.goTo(editor.node(edge.target.node)?.text ?? ''), run: () => editor.goTo(edge.target.node) },
  ];
  if (editor.readonly) return ends;
  const lines = ['orthogonal', 'straight', 'curved'] as const;
  return [
    { id: 'text', label: m.label, keys: 'Enter', run: () => editor.edit('connection', id) },
    { id: 'insert', label: m.insert, items: kindCommands(editor, (kind) => editor.insertOn(id, { kind })) },
    { id: 'end', label: m.moveEnd, run: () => editor.setMode({ type: 'reconnect', connection: id, end: 'to', target: null }) },
    { id: 'start', label: m.moveStart, run: () => editor.setMode({ type: 'reconnect', connection: id, end: 'from', target: null }) },
    { id: 'line', label: m.lineTitle, items: lines.map((line) => ({ id: `line:${line}`, label: m.line[line], checked: c.line === line, run: () => void editor.setConnection(id, { line }) })) },
    { id: 'bend', label: m.addBend, run: () => editor.setMode({ type: 'bend', connection: id }) },
    ...(c.waypoints.length ? [{ id: 'unbend', label: m.removeBends, run: () => void editor.setConnection(id, { waypoints: [] }, 'waypoint') }] : []),
    ...ends,
    remove(editor, { blocks: [], connections: [id] }),
  ];
}

const targetName = (editor: FlowEditor, end: FlowEnd): string => {
  const node = editor.node(end.block);
  const port = node?.ports.find((p) => p.id === end.port);
  const several = (node?.ports.filter((p) => p.direction !== 'out').length ?? 0) > 1;
  return several && port ? `${node?.text}, ${editor.messages.port(port.label, port.direction as 'in' | 'out' | 'both')}` : (node?.text ?? '');
};

const toneCommands = (editor: FlowEditor, ids: readonly string[], now: string | null): FlowCommand[] => [
  { id: 'tone:none', label: editor.messages.noTone, checked: ids.length === 1 && !now, run: () => void editor.setTone(ids, null) },
  ...TONES.map((tone) => ({ id: `tone:${tone}`, label: editor.messages.tones[tone], checked: now === tone, run: () => void editor.setTone(ids, tone) })),
];

const order = (editor: FlowEditor, id: string): FlowCommand[] => [
  { id: 'earlier', label: editor.messages.earlier, run: () => void editor.reorder(id, -1) },
  { id: 'later', label: editor.messages.later, run: () => void editor.reorder(id, 1) },
];

const clipboard = (editor: FlowEditor): FlowCommand[] => [
  { id: 'cut', label: editor.messages.cut, keys: 'Ctrl+X', ask: 'cut' },
  { id: 'copy', label: editor.messages.copy, keys: 'Ctrl+C', ask: 'copy' },
  { id: 'duplicate', label: editor.messages.duplicate, keys: 'Ctrl+D', run: () => void editor.duplicate() },
];

const remove = (editor: FlowEditor, what: FlowSelection): FlowCommand => ({
  id: 'remove', label: editor.messages.remove, keys: 'Delete', danger: true, run: () => void editor.remove(what),
});

/** The exit that "connect" starts from without asking: the first free one, or the first. */
export function connectFrom(editor: FlowEditor, id: string): FlowEnd | null {
  const node = editor.node(id);
  if (!node || node.folded) return null;
  const port = editor.freeExits(node)[0] ?? firstExit(node.ports);
  return port ? { block: id, port: port.id } : null;
}

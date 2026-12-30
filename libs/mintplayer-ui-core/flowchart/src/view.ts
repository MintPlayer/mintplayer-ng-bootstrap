import type { CoreBag } from '@mintplayer/ui-core/component';
import { Area, View } from '@mintplayer/ui-core/pan-zoom';
import { hydratedAttr } from '@mintplayer/ui-core/store';
import type { FlowEditor, FlowState } from './editor';
import { findBlock, findConnection, findGroup, overlaps, Rect, type Point } from './generated/document';
import { anchorOf, type Edge, type Node, type Scene } from './generated/scene';
import { shapePath, textBox } from './generated/shapes';
import { FLOW_ICONS, type FlowIcon } from './icons';
import { plainBlock } from './json';
import { menuView, type FlowMenuState, type FlowMenuView } from './menu';
import type { FlowBlock } from './types';

type Style = Record<string, string>;

export interface FlowLineView {
  readonly key: string;
  readonly bag: CoreBag;
  readonly path: CoreBag;
  readonly head: CoreBag;
  readonly label: CoreBag | null;
  readonly text: string;
}
export interface FlowBlockView {
  readonly key: string;
  readonly bag: CoreBag;
  readonly style: Style;
  readonly shape: CoreBag;
  readonly outline: CoreBag;
  readonly ports: CoreBag;
  readonly textBag: CoreBag;
  readonly textStyle: Style;
  readonly words: CoreBag;
  readonly text: string;
  /** Null for a folded group: the `block` slot isn't asked for that. */
  readonly block: FlowBlock | null;
  readonly mark: CoreBag;
  readonly nested: CoreBag | null;
}
export interface FlowFrameView {
  readonly key: string;
  readonly bag: CoreBag;
  readonly style: Style;
  readonly head: CoreBag;
  readonly fold: CoreBag | null;
  readonly label: string;
}
export interface FlowButtonView {
  readonly key: string;
  readonly bag: CoreBag;
  readonly icon: string;
  /** Beside the icon, for a command that no icon explains. */
  readonly text: string | null;
}

export interface FlowchartView {
  readonly root: CoreBag;
  readonly toolbar: CoreBag | null;
  readonly groups: readonly { readonly key: string; readonly bag: CoreBag; readonly buttons: readonly FlowButtonView[] }[];
  readonly iconBag: CoreBag;
  readonly levels: CoreBag | null;
  readonly crumbs: readonly { readonly key: string; readonly bag: CoreBag; readonly text: string }[];
  readonly surface: CoreBag;
  readonly scene: CoreBag;
  readonly sceneStyle: Style;
  readonly bands: readonly FlowFrameView[];
  readonly frames: readonly FlowFrameView[];
  readonly svg: CoreBag;
  readonly lines: readonly FlowLineView[];
  readonly blocks: readonly FlowBlockView[];
  readonly adds: readonly { readonly key: string; readonly bag: CoreBag; readonly style: Style }[];
  readonly grips: readonly { readonly key: string; readonly bag: CoreBag; readonly style: Style }[];
  readonly overlay: CoreBag;
  readonly guides: CoreBag;
  readonly draft: CoreBag;
  readonly ghost: CoreBag;
  readonly target: CoreBag;
  readonly rubber: CoreBag;
  readonly editing: { readonly key: string; readonly bag: CoreBag; readonly style: Style; readonly value: string } | null;
  readonly empty: CoreBag | null;
  readonly emptyText: string;
  readonly notice: CoreBag | null;
  readonly noticeText: string;
  readonly cancel: CoreBag | null;
  readonly cancelText: string;
  readonly help: CoreBag;
  readonly helpText: string;
  readonly markText: CoreBag;
  readonly live: CoreBag;
  readonly said: string;
  readonly menu: FlowMenuView | null;
}

export interface FlowchartViewArgs {
  readonly editor: FlowEditor;
  readonly snapshot: FlowState;
  readonly said: string;
  /** What is rendered, in chart px. Null: everything, which is what a server renders. */
  readonly box: Area | null;
  readonly menu: FlowMenuState | null;
  readonly controls: boolean;
  readonly label: string | null;
  readonly id: string;
  readonly hydrated: boolean;
}

/** Until the surface has a size, the chart starts at its top left corner, in a surface that scrolls. */
export const viewOf = (state: FlowState, scene: Scene): View => (state.size.width ? state.view : new View(24 - scene.bounds.x, 24 - scene.bounds.y, 1));
export const sceneTransform = (v: View): string => `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
export const placeOf = (r: { x: number; y: number }): string => `translate(${r.x}px, ${r.y}px)`;
export const boxStyle = (r: Rect): Style => ({ transform: placeOf(r), width: `${r.width}px`, height: `${r.height}px` });
/** Dots for ports: one path for a block, and not an element for each. */
const dots = (points: readonly { x: number; y: number }[], r = 5): string =>
  points.map((p) => `M ${p.x - r} ${p.y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`).join(' ');

const boundsOf = (points: readonly Point[]): Rect => {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return new Rect(x, y, Math.max(...xs) - x, Math.max(...ys) - y);
};

/** Where the three texts that can be edited in place are, in chart px. */
export function editingPlace(editor: FlowEditor, state: FlowState): { rect: Rect; value: string } | null {
  const e = state.editing;
  if (!e) return null;
  const level = editor.levelOf(state);
  const scene = editor.sceneOf(state);
  if (e.of === 'block') {
    const node = scene.nodes.find((n) => n.id === e.id);
    const block = findBlock(level, e.id);
    if (!node || !block) return null;
    const t = textBox(node.shape, node.rect.width, node.rect.height);
    return { rect: new Rect(node.rect.x + t.x, node.rect.y + t.y, t.width, t.height), value: block.text };
  }
  if (e.of === 'connection') {
    const edge = scene.edges.find((x) => x.id === e.id);
    const c = findConnection(level, e.id);
    if (!edge || !c) return null;
    const at = editor.lineOf(edge, state).label;
    return { rect: new Rect(at.x - 60, at.y - 16, 120, 32), value: c.label };
  }
  const frame = scene.frames.find((f) => f.id === e.id);
  const group = findGroup(level, e.id);
  return frame && group ? { rect: new Rect(frame.rect.x, frame.rect.y, Math.min(frame.rect.width, 220), 32), value: group.label } : null;
}

export function flowchartView({ editor, snapshot: s, said, box, menu, controls, label, id, hydrated }: FlowchartViewArgs): FlowchartView {
  const m = editor.messages;
  const { readonly } = editor;
  const scene = editor.sceneOf(s);
  const view = viewOf(s, scene);
  const { mode, selection } = s;
  const connecting = mode.type === 'connect' || mode.type === 'reconnect';
  const chosen = new Set(selection.blocks);
  const chosenLines = new Set(selection.connections);
  const area = box && new Rect(Math.floor(box.x), Math.floor(box.y), Math.ceil(box.width), Math.ceil(box.height));

  const nodes = area ? scene.nodes.filter((n) => chosen.has(n.id) || n.id === s.focus || overlaps(n.rect, area)) : scene.nodes;
  const shown = new Set(nodes.map((n) => n.id));
  const edges = area
    ? scene.edges.filter((e) => shown.has(e.source.node) || shown.has(e.target.node) || overlaps(boundsOf(editor.routeOf(e.id)), area))
    : scene.edges;
  // One tab stop: the block the keyboard is at, or the first.
  const stop = s.focus && shown.has(s.focus) ? s.focus : (nodes[0]?.id ?? null);

  const single = selection.blocks.length === 1 && selection.connections.length === 0 ? (nodes.find((n) => n.id === selection.blocks[0]) ?? null) : null;
  const line = selection.blocks.length === 0 && selection.connections.length === 1 ? (edges.find((e) => e.id === selection.connections[0]) ?? null) : null;
  const idle = mode.type === 'idle' && !s.editing;
  const place = editingPlace(editor, s);
  const size: Style = s.size.width ? {} : { width: `${scene.bounds.right + view.x + 24}px`, height: `${scene.bounds.bottom + view.y + 24}px` };
  const instructions = !readonly && hydrated;

  return {
    root: { class: 'flowchart', 'data-readonly': readonly ? '' : null, 'data-flow-mode': mode.type, ...hydratedAttr(hydrated) },
    ...toolbar(editor, s, controls, hydrated),
    iconBag: { class: 'flow-icon', 'aria-hidden': 'true' },
    ...levels(editor, s, id),
    surface: {
      class: 'flow-surface',
      // `application`, so that a screen reader passes the arrow keys on; without script it is a picture to read.
      role: hydrated ? 'application' : 'group',
      'aria-label': label || m.chart,
      'aria-describedby': instructions ? `${id}-help` : null,
      // The blocks are the tab stop; without one, the surface itself.
      tabindex: hydrated && stop === null ? 0 : -1,
    },
    scene: { class: 'flow-scene' },
    sceneStyle: { transform: sceneTransform(view), '--flow-zoom': String(view.zoom), ...size },
    bands: scene.bands.map((f) => frameView(f, 'flow-band', null, id)),
    frames: scene.frames.map((f) => frameView(f, 'flow-frame', readonly ? null : m.fold, id)),
    svg: { class: 'flow-lines', width: 1, height: 1, 'aria-hidden': 'true' },
    lines: edges.map((e) => lineView(editor, s, e, chosenLines.has(e.id))),
    blocks: nodes.map((n) => blockView(editor, s, n, { selected: chosen.has(n.id), stop: hydrated && n.id === stop, connecting, id })),
    adds:
      single && idle && !readonly
        ? editor.freeExits(single, s).map((p) => {
            const at = anchorOf(single, p);
            const out = { top: [0, -26], right: [26, 0], bottom: [0, 26], left: [-26, 0] }[p.side] ?? [0, 26];
            return {
              key: `${single.id}:${p.id}`,
              bag: { type: 'button', class: 'flow-add', 'data-flow-add': p.id, 'data-flow-of': single.id, 'aria-label': m.addNext(m.port(p.label, 'out')), 'aria-haspopup': 'menu', tabindex: -1 },
              style: { left: `${at.x + out[0]}px`, top: `${at.y + out[1]}px` },
            };
          })
        : [],
    grips: idle && !readonly ? [...(single && !single.folded ? corners(single) : []), ...(line ? lineGrips(line) : [])] : [],
    overlay: { class: 'flow-overlay', width: 1, height: 1, 'aria-hidden': 'true' },
    guides: { class: 'flow-guides' },
    draft: { class: 'flow-draft' },
    ghost: { class: 'flow-ghost' },
    target: { class: 'flow-target' },
    rubber: { class: 'flow-rubber' },
    editing: place && {
      key: `${s.editing!.of}:${s.editing!.id}`,
      bag: { class: `flow-editing flow-editing-${s.editing!.of}`, 'data-flow-editing': `${s.editing!.of}:${s.editing!.id}`, 'aria-label': s.editing!.of === 'connection' ? m.label : m.editText, rows: 1 },
      style: boxStyle(place.rect),
      value: place.value,
    },
    empty: scene.nodes.length ? null : { class: 'flow-empty' },
    emptyText: m.empty,
    // Said by the live region as well, at the moment it appears; here it can be read again.
    notice: s.notice ? { class: 'flow-notice' } : null,
    noticeText: s.notice,
    cancel: mode.type !== 'idle' ? { type: 'button', class: 'btn btn-sm btn-outline-secondary', 'data-flow-command': 'cancel' } : null,
    cancelText: mode.type === 'several' ? m.done : m.cancel,
    help: { class: 'flow-hidden', id: `${id}-help`, hidden: true },
    helpText: instructions ? m.instructions : '',
    markText: { class: 'flow-hidden flow-mark-text', id: `${id}-mark`, hidden: true },
    live: { class: 'flow-hidden', ...editor.announcer.attrs },
    said,
    menu: menu && menuView(menu, `${id}-menu`, m),
  };
}

function toolbar(editor: FlowEditor, s: FlowState, controls: boolean, hydrated: boolean): Pick<FlowchartView, 'toolbar' | 'groups'> {
  if (!controls) return { toolbar: null, groups: [] };
  const m = editor.messages;
  const { blocks, connections } = s.selection;
  const some = blocks.length + connections.length > 0;
  const node = blocks.length === 1 && !connections.length ? editor.sceneOf(s).nodes.find((n) => n.id === blocks[0]) : null;
  const block = node && !node.folded;
  const button = (icon: FlowIcon, command: string, text: string, options: { off?: boolean; pressed?: boolean; popup?: boolean; named?: boolean } = {}): FlowButtonView => ({
    key: command,
    bag: {
      type: 'button',
      class: `btn btn-sm btn-outline-secondary flow-button${options.pressed ? ' active' : ''}`,
      'data-flow-command': command,
      'aria-label': text,
      title: text,
      'aria-pressed': options.pressed === undefined ? null : String(options.pressed),
      'aria-haspopup': options.popup ? 'menu' : null,
      // `aria-disabled`: a button that turns off keeps the focus. Without script nothing works, so really disabled.
      disabled: !hydrated,
      'aria-disabled': hydrated && options.off ? 'true' : null,
    },
    icon: FLOW_ICONS[icon],
    text: options.named ? text : null,
  });
  const group = (key: string, buttons: FlowButtonView[]) => ({ key, bag: { class: 'flow-toolbar-group' }, buttons });
  const view = group('view', [button('zoomOut', 'zoom-out', m.zoomOut), button('zoomIn', 'zoom-in', m.zoomIn), button('fit', 'fit', m.fit)]);
  const more = button('more', 'more', m.more, { popup: true });
  return {
    toolbar: { class: 'flow-toolbar', role: 'toolbar', 'aria-label': m.toolbar },
    groups: editor.readonly
      ? [view, ...(some ? [group('do', [more])] : [])]
      : [
          group('history', [button('undo', 'undo', m.undo, { off: !s.canUndo }), button('redo', 'redo', m.redo, { off: !s.canRedo })]),
          view,
          // Also while something is selected: a block that was just dragged is.
          ...(editor.options.layout ? [group('layout', [button('arrange', 'arrange', m.arrange, { named: true })])] : []),
          group('do', [
            button('several', 'several', m.selectMore, { pressed: s.mode.type === 'several' }),
            ...(block || connections.length === 1 && !blocks.length ? [button('text', 'text', block ? m.editText : m.label)] : []),
            ...(block ? [button('connect', 'connect', m.connect), ...(editor.freeExits(node, s).length ? [button('next', 'next', m.addNext(''), { popup: true })] : [])] : []),
            ...(some ? [button('remove', 'remove', m.remove)] : []),
            more,
          ]),
        ],
  };
}

function levels(editor: FlowEditor, s: FlowState, id: string): Pick<FlowchartView, 'levels' | 'crumbs'> {
  if (!s.path.length) return { levels: null, crumbs: [] };
  const m = editor.messages;
  const names = s.path.map((block, i) => findBlock(editor.levelOf({ ...s, path: s.path.slice(0, i) }), block)?.text ?? block);
  return {
    levels: { class: 'flow-levels', 'aria-label': m.levels, id: `${id}-levels` },
    crumbs: [m.top, ...names].map((text, depth) => ({
      key: String(depth),
      bag: { type: 'button', class: 'btn btn-sm btn-link flow-crumb', 'data-flow-level': depth, 'aria-current': depth === s.path.length ? 'true' : null },
      text,
    })),
  };
}

const frameView = (f: { id: string; label: string; rect: Rect; depth: number }, name: string, fold: string | null, id: string): FlowFrameView => ({
  key: f.id,
  bag: { class: name, [name === 'flow-frame' ? 'data-flow-group' : 'data-flow-lane']: f.id },
  style: boxStyle(f.rect),
  head: { class: `${name}-head`, id: `${id}-${name}-${f.id}` },
  fold: fold === null ? null : { type: 'button', class: 'flow-fold', 'data-flow-fold': f.id, 'aria-expanded': 'true', 'aria-label': fold, 'aria-describedby': `${id}-${name}-${f.id}`, tabindex: -1 },
  label: f.label,
});

function lineView(editor: FlowEditor, s: FlowState, edge: Edge, selected: boolean): FlowLineView {
  const line = editor.lineOf(edge, s);
  const c = edge.connection;
  return {
    key: c.id,
    bag: { class: 'flow-line', 'data-flow-line': c.id, 'data-stroke': c.stroke, 'data-selected': selected ? '' : null },
    path: { class: 'flow-path', d: line.d },
    head: { class: 'flow-head', d: line.head },
    label: c.label ? { class: 'flow-label', x: line.label.x, y: line.label.y } : null,
    text: c.label,
  };
}

function blockView(editor: FlowEditor, s: FlowState, n: Node, o: { selected: boolean; stop: boolean; connecting: boolean; id: string }): FlowBlockView {
  const { width, height } = n.rect;
  const t = textBox(n.shape, width, height);
  // While something is being connected only the ports show that it may lead to.
  const ports = n.folded || editor.readonly ? [] : o.connecting ? n.ports.filter((p) => editor.fits(s.mode, { block: n.id, port: p.id }) === true) : n.ports;
  const block = n.folded ? null : findBlock(editor.levelOf(s), n.id);
  return {
    key: n.id,
    bag: {
      class: 'flow-block',
      'data-flow-id': n.id,
      'data-kind': n.kind,
      'data-tone': n.tone,
      'data-folded': n.folded ? '' : null,
      'data-selected': o.selected ? '' : null,
      role: 'group',
      'aria-label': `${editor.nameOf(n.id, s)}${o.selected ? `, ${editor.messages.selected}` : ''}`,
      'aria-describedby': `${o.id}-mark`,
      tabindex: o.stop ? 0 : -1,
    },
    style: boxStyle(n.rect),
    shape: { class: 'flow-shape', width, height, 'aria-hidden': 'true' },
    outline: { class: `flow-outline${n.shape === 'parallel' || n.shape === 'annotation' ? ' flow-open' : ''}`, d: n.shape ? shapePath(n.shape, width, height) : '' },
    ports: { class: 'flow-ports', d: dots(ports.map((p) => anchorOf(n, p)).map((a) => ({ x: a.x - n.rect.x, y: a.y - n.rect.y }))) },
    textBag: { class: 'flow-text', dir: 'auto' },
    words: { class: 'flow-words' },
    textStyle: { left: `${t.x}px`, top: `${t.y}px`, width: `${t.width}px`, height: `${t.height}px` },
    text: s.editing?.of === 'block' && s.editing.id === n.id ? '' : n.text,
    block: block && plainBlock(block),
    mark: { class: 'flow-mark', 'aria-hidden': 'true' },
    nested: n.nested ? { class: 'flow-nested', 'aria-hidden': 'true' } : null,
  };
}

const grip = (name: string, at: { x: number; y: number }, kind: string) => ({
  key: name,
  bag: { class: `flow-grip flow-grip-${kind}`, 'data-flow-grip': name, 'aria-hidden': 'true' },
  style: { left: `${at.x}px`, top: `${at.y}px` },
});
const corners = ({ rect: r }: Node) => [
  grip('nw', { x: r.x, y: r.y }, 'nw'),
  grip('ne', { x: r.right, y: r.y }, 'ne'),
  grip('sw', { x: r.x, y: r.bottom }, 'sw'),
  grip('se', { x: r.right, y: r.bottom }, 'se'),
];
const lineGrips = (e: Edge) => [
  grip('from', e.source, 'end'),
  grip('to', e.target, 'end'),
  ...e.connection.waypoints.map((p, i) => grip(`bend:${i}`, p, 'bend')),
];

/** A text as it stands between the quotes of an attribute selector. (jsdom, where apps test, has no CSS.escape.) */
export const quoted = (text: string): string => text.replace(/["\\]/g, '\\$&');

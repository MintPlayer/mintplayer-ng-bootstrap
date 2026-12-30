import { defineCore, type CoreApi, type CoreBag } from '@mintplayer/ui-core/component';
import { Area, centred, toContent, View } from '@mintplayer/ui-core/pan-zoom';
import { rovingTarget } from '@mintplayer/ui-core/roving';
import { hydratedAttr } from '@mintplayer/ui-core/store';
import { flowCommands, groupCommands, type FlowCommand } from './commands';
import { FlowEditor, type FlowState } from './editor';
import { findGroup, Rect } from './generated/document';
import { shapePath } from './generated/shapes';
import { FLOW_ICONS } from './icons';
import { FlowMenus, menuView, type FlowMenuState, type FlowMenuView } from './menu';
import { quoted } from './view';

/** The palette, the minimap and the outline each show the editor that the app gave to the chart as well. */
export interface FlowPartInputs {
  editor: FlowEditor | null;
}
interface PartState {
  readonly editor: FlowEditor;
  readonly snapshot: FlowState;
}
type PartApi<S extends PartState> = CoreApi<FlowPartInputs, S, Record<never, never>>;

const nothing = () => new FlowEditor();
const partState = (inputs: Readonly<FlowPartInputs>): PartState => {
  const editor = inputs.editor ?? nothing();
  return { editor, snapshot: editor.snapshot };
};
/** Follows the editor for as long as the part is attached, also when the app gives another one. */
const follows = new WeakMap<object, () => void>();
function follow<S extends PartState>(api: PartApi<S>, also?: (editor: FlowEditor) => () => void): () => void {
  let stop = () => undefined as void;
  const bind = () => {
    stop();
    const editor = api.inputs().editor ?? api.state().editor;
    api.setState({ editor, snapshot: editor.snapshot } as Partial<S>);
    const stops = [editor.subscribe(() => api.setState({ snapshot: editor.snapshot } as Partial<S>)), ...(also ? [also(editor)] : [])];
    stop = () => stops.forEach((s) => s());
  };
  bind();
  follows.set(api, bind);
  return () => stop();
}
const partInputsChanged = <S extends PartState>(api: PartApi<S>, prev: Readonly<FlowPartInputs>) => {
  if (api.inputs().editor !== prev.editor) follows.get(api)?.();
};

// --- palette ---

export interface FlowchartPaletteView {
  readonly root: CoreBag;
  readonly kinds: readonly { readonly key: string; readonly bag: CoreBag; readonly svg: CoreBag; readonly path: CoreBag; readonly text: CoreBag; readonly label: string }[];
}

/** A tap chooses a kind and the next tap in the chart places it; a drag drops it there; Enter adds it at once. */
export const flowchartPaletteCore = defineCore<FlowPartInputs, PartState, { view: FlowchartPaletteView }>({
  state: partState,
  view: ({ state: { editor, snapshot }, hydrated, label }) => {
    const kinds = editor.paletteKinds;
    const placing = snapshot.mode.type === 'place' ? snapshot.mode.kind : null;
    return {
      view: {
        root: { class: 'flowchart-palette', role: 'toolbar', 'aria-orientation': 'vertical', 'aria-label': label || editor.messages.palette, ...hydratedAttr(hydrated) },
        kinds: kinds.map((k, i) => {
          const { shape, width, height, tone } = editor.kinds.find(k.kind);
          return {
            key: k.kind,
            bag: {
              type: 'button',
              class: `flow-kind${placing === k.kind ? ' active' : ''}`,
              'data-flow-kind': k.kind,
              'data-tone': tone,
              'aria-pressed': String(placing === k.kind),
              disabled: !hydrated || editor.readonly,
              tabindex: i === 0 ? 0 : -1,
            },
            svg: { class: 'flow-kind-shape', viewBox: `-3 -3 ${width + 6} ${height + 6}`, width: 44, height: 28, 'aria-hidden': 'true' },
            path: { class: 'flow-outline', d: shapePath(shape || 'process', width, height) },
            text: { class: 'flow-kind-label' },
            label: k.label,
          };
        }),
      },
    };
  },
  attach: (api) => {
    const { host, signal } = api;
    const stop = follow(api);
    const kindOf = (target: EventTarget | null) => (target as Element).closest?.<HTMLElement>('[data-flow-kind]') ?? null;
    let press: { kind: string; id: number; x: number; y: number; dragging: boolean } | null = null;
    /** The click that ends a drag chooses nothing. */
    let dragged = false;
    const end = (phase: 'drop' | 'cancel', event: { clientX: number; clientY: number }) => {
      if (press?.dragging) {
        api.state().editor.carry({ kind: press.kind, x: event.clientX, y: event.clientY, phase });
        dragged = true;
      }
      press = null;
    };
    host.addEventListener('pointerdown', (event) => {
      dragged = false;
      const button = kindOf(event.target) as HTMLButtonElement | null;
      // A finger scrolls the palette: it taps the kind, and then the place.
      if (!button || button.disabled || event.button !== 0 || event.pointerType === 'touch') return;
      press = { kind: button.dataset['flowKind']!, id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
      button.setPointerCapture(event.pointerId);
    }, { signal });
    host.addEventListener('pointermove', (event) => {
      if (!press || event.pointerId !== press.id) return;
      if (!press.dragging && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 4) return;
      press.dragging = true;
      api.state().editor.carry({ kind: press.kind, x: event.clientX, y: event.clientY, phase: 'over' });
    }, { signal });
    host.addEventListener('pointerup', (event) => end('drop', event), { signal });
    host.addEventListener('pointercancel', (event) => end('cancel', event), { signal });
    host.addEventListener('lostpointercapture', (event) => end('cancel', event), { signal });
    host.addEventListener('click', (event) => {
      const kind = kindOf(event.target)?.dataset['flowKind'];
      if (!kind || dragged) {
        dragged = false;
        return;
      }
      const { editor } = api.state();
      const { mode } = editor.snapshot;
      // `detail` 0: Enter, Space, or a screen reader. Those have no place to point at.
      if (event.detail === 0) editor.add(kind);
      else editor.setMode(mode.type === 'place' && mode.kind === kind ? { type: 'idle' } : { type: 'place', kind });
    }, { signal });
    // On the document: Safari gives a pressed button no focus.
    host.ownerDocument.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !press?.dragging) return;
      end('cancel', { clientX: 0, clientY: 0 });
      event.preventDefault();
      event.stopPropagation();
    }, { signal, capture: true });
    host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && api.state().editor.snapshot.mode.type === 'place') {
        api.state().editor.cancel();
        event.preventDefault();
        return;
      }
      const buttons = [...host.querySelectorAll<HTMLElement>('[data-flow-kind]')];
      const from = buttons.indexOf(event.target as HTMLElement);
      const next = from < 0 ? null : rovingTarget(event.key, { count: buttons.length, from, orientation: 'both', wrap: true }, event);
      if (next === null) return;
      event.preventDefault();
      buttons[next].focus();
    }, { signal });
    return () => {
      if (press) end('cancel', { clientX: 0, clientY: 0 });
      stop();
    };
  },
  inputsChanged: partInputsChanged,
});

// --- minimap ---

export interface FlowchartMinimapView {
  readonly root: CoreBag;
  readonly svg: CoreBag;
  readonly blocks: readonly { readonly key: string; readonly bag: CoreBag }[];
  readonly window: CoreBag;
}

/** A tap or a drag brings that part of the chart in the window. Hidden from assistive technology: the outline finds blocks by name. */
export const flowchartMinimapCore = defineCore<FlowPartInputs, PartState, { view: FlowchartMinimapView }>({
  state: partState,
  view: ({ state: { editor, snapshot }, hydrated }) => {
    const { bounds, nodes } = editor.sceneOf(snapshot);
    const area = new Rect(bounds.x - 40, bounds.y - 40, bounds.width + 80, bounds.height + 80);
    const chosen = new Set(snapshot.selection.blocks);
    return {
      view: {
        root: { class: 'flowchart-minimap', 'aria-hidden': 'true', ...hydratedAttr(hydrated) },
        svg: { class: 'flow-map', viewBox: `${area.x} ${area.y} ${area.width} ${area.height}`, preserveAspectRatio: 'xMidYMid meet' },
        blocks: nodes.map(({ id, rect, tone }) => ({ key: id, bag: { class: 'flow-map-block', x: rect.x, y: rect.y, width: rect.width, height: rect.height, 'data-tone': tone, 'data-selected': chosen.has(id) ? '' : null } })),
        window: { class: 'flow-map-window', ...windowBag(snapshot, snapshot.view) },
      },
    };
  },
  attach: (api) => {
    const { host, signal } = api;
    const paint = (view: View) => {
      const el = host.querySelector('.flow-map-window');
      Object.entries(windowBag(api.state().editor.snapshot, view)).forEach(([name, value]) => el?.setAttribute(name, String(value)));
    };
    const stop = follow(api, (editor) => editor.onView(paint));
    let pressed = false;
    const go = (event: PointerEvent) => {
      const svg = host.querySelector<SVGSVGElement>('.flow-map');
      const matrix = svg?.getScreenCTM?.();
      const { editor } = api.state();
      const { size, view } = editor.snapshot;
      if (!matrix || !size.width) return;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      editor.setView(centred(new Area(p.x, p.y, 0, 0), size.width, size.height, view.zoom));
    };
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      pressed = true;
      host.setPointerCapture(event.pointerId);
      event.preventDefault();
      go(event);
    }, { signal });
    host.addEventListener('pointermove', (event) => { if (pressed) go(event); }, { signal });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => host.addEventListener(name, () => { pressed = false; }, { signal }));
    return stop;
  },
  inputsChanged: partInputsChanged,
});

function windowBag({ size }: FlowState, view: View): CoreBag {
  const p = toContent(view, 0, 0);
  return { x: p.x, y: p.y, width: size.width / view.zoom, height: size.height / view.zoom };
}

// --- outline ---

export interface FlowchartOutlineView {
  readonly root: CoreBag;
  readonly search: CoreBag;
  readonly found: string;
  readonly list: CoreBag;
  readonly items: readonly {
    readonly key: string;
    readonly li: CoreBag;
    readonly style: Record<string, string>;
    /** Null while it is being renamed. */
    readonly go: CoreBag | null;
    readonly rename: CoreBag | null;
    readonly text: string;
    readonly kind: CoreBag;
    readonly kindText: string;
    readonly exits: readonly { readonly key: string; readonly bag: CoreBag; readonly text: string }[];
    readonly exitList: CoreBag | null;
    readonly more: CoreBag | null;
  }[];
  readonly moreIcon: string;
  readonly iconBag: CoreBag;
  readonly add: CoreBag | null;
  readonly addText: string;
  readonly empty: CoreBag | null;
  readonly emptyText: string;
  readonly menu: FlowMenuView | null;
}
export interface FlowOutlineState extends PartState {
  readonly query: string;
  readonly menu: FlowMenuState | null;
  /** The block or group whose text is being typed. */
  readonly renaming: { readonly of: 'block' | 'group' | 'connection'; readonly id: string } | null;
}

/**
 * The chart as a list, and not a summary: everything that can be done in the drawing can be done here. What a screen reader on a
 * phone uses. No-JS: tier 2, the list is readable.
 */
export const flowchartOutlineCore = defineCore<FlowPartInputs, FlowOutlineState, { view: FlowchartOutlineView }>({
  state: (inputs) => ({ ...partState(inputs), query: '', menu: null, renaming: null }),
  view: ({ state: { editor, snapshot, query, menu, renaming }, hydrated, label, id }) => {
    const m = editor.messages;
    const scene = editor.sceneOf(snapshot);
    const level = editor.levelOf(snapshot);
    const nodes = new Map(scene.nodes.map((n) => [n.id, n]));
    const found = query ? new Set(editor.find(query).filter((f) => f.path.join('/') === snapshot.path.join('/')).map((f) => f.id)) : null;
    const items = editor.outline(snapshot).filter((item) => !found || (!item.heading && found.has(item.id)));
    const chosen = new Set(snapshot.selection.blocks);
    return {
      view: {
        root: { class: 'flowchart-outline', role: 'region', 'aria-label': label || m.outline, ...hydratedAttr(hydrated) },
        search: { class: 'form-control form-control-sm flow-search', type: 'search', 'aria-label': m.search, placeholder: m.search, disabled: !hydrated },
        found: query,
        list: { class: 'flow-outline-list', role: 'list' },
        items: items.map((item) => {
          const node = nodes.get(item.id);
          const text = item.heading ? (findGroup(level, item.id)?.label ?? '') : (node?.text ?? '');
          const of = item.heading || node?.folded ? 'group' : 'block';
          const typing = renaming?.id === item.id && renaming.of === of;
          return {
            key: `${of}:${item.id}`,
            li: { class: `flow-item${item.heading ? ' flow-item-heading' : ''}`, 'data-flow-item-id': item.id, 'data-flow-item-of': item.heading ? 'group' : 'block', 'data-selected': chosen.has(item.id) ? '' : null },
            style: { '--flow-depth': String(item.depth) },
            go: typing ? null : { type: 'button', class: 'flow-go', 'data-flow-go': '', 'aria-current': snapshot.focus === item.id ? 'true' : null, disabled: !hydrated || item.heading ? !hydrated : false },
            rename: typing ? { class: 'form-control form-control-sm', 'data-flow-rename': '', 'aria-label': m.editText } : null,
            text,
            kind: { class: 'flow-item-kind' },
            kindText: item.heading || node?.folded ? m.group : (editor.kinds.find(node?.kind ?? '').label),
            exits: item.exits.map((e) => ({
              key: e.connection,
              bag: { type: 'button', class: 'flow-exit', 'data-flow-exit': e.connection, disabled: !hydrated },
              text: `${e.label ? `${e.label} ` : ''}→ ${nodes.get(e.target)?.text ?? ''}`,
            })),
            exitList: item.exits.length ? { class: 'flow-exits', role: 'list' } : null,
            more: hydrated ? { type: 'button', class: 'btn btn-sm btn-outline-secondary flow-more', 'data-flow-more': '', 'aria-label': `${m.more}: ${text}`, 'aria-haspopup': 'menu' } : null,
          };
        }),
        moreIcon: FLOW_ICONS.more,
        iconBag: { class: 'flow-icon', 'aria-hidden': 'true' },
        add: editor.readonly ? null : { type: 'button', class: 'btn btn-sm btn-outline-secondary flow-outline-add', 'data-flow-outline-add': '', 'aria-haspopup': 'menu', disabled: !hydrated },
        addText: m.add,
        empty: items.length ? null : { class: 'flow-outline-empty' },
        emptyText: query ? m.noMatch : m.empty,
        menu: menu && menuView(menu, `${id}-menu`, m),
      },
    };
  },
  attach: (api) => {
    const { host, signal } = api;
    const editor = () => api.state().editor;
    const stop = follow(api);
    /** The item whose button had the focus; a rebuilt list gives it back by id. */
    let at: string | null = null;
    let want: string | null = null;
    /** An item that the next render moves: a node that moves loses the focus. */
    let moved: string | null = null;
    const itemEl = (id: string) => host.querySelector<HTMLElement>(`[data-flow-item-id="${quoted(id)}"]`);
    const giveFocus = () => {
      const field = host.querySelector<HTMLInputElement>('[data-flow-rename]');
      if (field && !field.dataset['flowReady']) {
        field.dataset['flowReady'] = 'true';
        field.focus();
        field.select();
        return;
      }
      if (want === null || api.state().menu || field) return;
      const target = itemEl(want)?.querySelector<HTMLElement>('[data-flow-go]') ?? host.querySelector<HTMLElement>('[data-flow-go], [data-flow-outline-add]');
      want = null;
      target?.focus();
    };
    const back = () => {
      want = at ?? '';
      giveFocus();
    };
    const menus = new FlowMenus({
      host,
      signal,
      menu: () => api.state().menu,
      setMenu: (menu) => api.setState({ menu }),
      ask: (command) => ask(command),
      resize: (id, width, height) => {
        const r = editor().node(id)?.rect;
        if (r) editor().resize(id, { x: r.x, y: r.y, width, height });
      },
      restore: back,
    });
    const ask = (command: FlowCommand) => {
      const e = editor();
      const id = e.snapshot.selection.blocks[0];
      const r = id ? e.node(id)?.rect : null;
      const menu = api.state().menu;
      if (command.ask === 'size' && r && menu) return menus.openSize(e.messages.size, { block: id, width: r.width, height: r.height }, { x: menu.x, y: menu.y });
      const clipboard = host.ownerDocument.defaultView?.navigator.clipboard;
      if (command.ask === 'paste') {
        clipboard?.readText().then((text) => { if (!signal.aborted) e.paste(text); }, () => e.refuse(e.messages.pasteByKey));
        return;
      }
      const text = e.copy();
      const blocks = e.snapshot.selection.blocks;
      clipboard?.writeText(text).then(() => {
        if (signal.aborted) return;
        if (command.ask === 'cut') e.remove({ blocks, connections: [] }, 'cut');
        else e.say(e.messages.copied(blocks.length));
      }, () => e.refuse(e.messages.copyByKey));
    };
    /** In the list a text is typed in the list, and not in the drawing. */
    const here = (commands: readonly FlowCommand[], of: 'block' | 'group' | 'connection', id: string): FlowCommand[] =>
      commands.map((c) => (c.id === 'text' && of !== 'connection' ? { ...c, run: () => api.setState({ renaming: { of, id } }) } : c.items ? { ...c, items: here(c.items, of, id) } : c));
    const openMenu = (li: Element, button: Element) => {
      const e = editor();
      const id = li.getAttribute('data-flow-item-id')!;
      const box = button.getBoundingClientRect();
      at = id;
      if (li.getAttribute('data-flow-item-of') === 'group') return menus.open(e.sceneFrame(id), here(groupCommands(e, id), 'group', id), { x: box.left, y: box.bottom });
      e.select({ blocks: [id] });
      menus.open(e.node(id)?.text ?? '', here(flowCommands(e, { blocks: [id], connections: [] }, { list: true }), 'block', id), { x: box.left, y: box.bottom });
    };
    const finish = (field: HTMLInputElement, keep: boolean) => {
      const { renaming } = api.state();
      if (!renaming) return;
      const value = field.value.trim();
      api.setState({ renaming: null });
      if (keep && renaming.of === 'group') editor().setGroupLabel(renaming.id, value);
      else if (keep) editor().setText(renaming.id, value);
    };
    host.addEventListener('click', (event) => {
      const target = event.target as Element;
      const li = target.closest('[data-flow-item-id]');
      const id = li?.getAttribute('data-flow-item-id');
      const e = editor();
      if (li && id) at = id;
      const exit = target.closest('[data-flow-exit]')?.getAttribute('data-flow-exit');
      const edge = exit ? e.edge(exit) : null;
      if (edge) {
        e.goTo(edge.target.node);
        at = edge.target.node;
        return back();
      }
      const more = target.closest('[data-flow-more]');
      if (li && more) return openMenu(li, more);
      const add = target.closest('[data-flow-outline-add]');
      if (add) {
        const box = add.getBoundingClientRect();
        menus.open(e.messages.add, flowCommands(e, { blocks: [], connections: [] }).find((c) => c.id === 'add')?.items ?? [], { x: box.left, y: box.bottom });
      } else if (id && target.closest('[data-flow-go]')) e.goTo(id);
    }, { signal });
    host.addEventListener('input', (event) => {
      const field = event.target as HTMLInputElement;
      if (field.matches('.flow-search')) api.setState({ query: field.value });
    }, { signal });
    host.addEventListener('focusout', (event) => {
      const field = event.target as HTMLInputElement;
      if (field.matches('[data-flow-rename]')) finish(field, true);
    }, { signal });
    host.addEventListener('keydown', (event) => {
      const field = event.target as HTMLInputElement;
      if (field.matches('[data-flow-rename]')) {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        finish(field, event.key === 'Enter');
        return back();
      }
      const li = field.closest('[data-flow-item-id]');
      const id = li?.getAttribute('data-flow-item-id');
      if (!li || !id || !field.closest('[data-flow-go]')) return;
      const e = editor();
      const block = li.getAttribute('data-flow-item-of') === 'block';
      at = id;
      if (event.key === 'F2' && !e.readonly) api.setState({ renaming: { of: block && !e.node(id)?.folded ? 'block' : 'group', id } });
      else if ((event.key === 'Delete' || event.key === 'Backspace') && block && !e.readonly) {
        // The focus goes on to the next item of the list.
        const all = [...host.querySelectorAll('[data-flow-item-id]')];
        const next = all[all.indexOf(li) + 1] ?? all[all.indexOf(li) - 1];
        at = next?.getAttribute('data-flow-item-id') ?? null;
        if (e.remove({ blocks: [id], connections: [] })) back();
      } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && block && !e.readonly) {
        at = id;
        if (e.reorder(id, event.key === 'ArrowUp' ? -1 : 1)) moved = id;
        back();
      } else if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) openMenu(li, li);
      else return;
      event.preventDefault();
    }, { signal });
    const rendered = new MutationObserver(() => {
      menus.settle();
      const { activeElement, body } = host.ownerDocument;
      if (moved !== null && (!activeElement || activeElement === body)) want = moved;
      moved = null;
      giveFocus();
    });
    rendered.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-flow-menu'] });
    return () => {
      rendered.disconnect();
      stop();
      api.setState({ menu: null, renaming: null });
    };
  },
  inputsChanged: partInputsChanged,
});

// S2: 500 blocks, 700 connections. Gestures and marks write to the DOM, the end commits the same values (PRD D5, D6).
import { defineCore, type CoreApi, type CoreBag } from '@mintplayer/ui-core/component';

export interface FlowSurfaceInputs {
  cull: boolean;
  memo: boolean;
  /** Changes for another reason than a gesture: forces a render. */
  tick: number;
}
export interface FlowSurfaceBlock {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly text: string;
}
interface Line {
  readonly id: string;
  readonly from: number;
  readonly to: number;
}
interface View {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
export interface FlowSurfaceState {
  blocks: readonly FlowSurfaceBlock[];
  view: View;
  /** What is rendered: the window plus a margin, in chart px. Null: everything (the server). */
  box: Box | null;
}
export interface FlowSurfaceView {
  root: CoreBag;
  scene: CoreBag;
  sceneStyle: Record<string, string>;
  svg: CoreBag;
  lines: { key: string; bag: CoreBag }[];
  blocks: { key: string; bag: CoreBag; style: Record<string, string>; shape: CoreBag; outline: CoreBag; text: CoreBag; block: FlowSurfaceBlock }[];
}

const COLUMNS = 25;
const COUNT = 500;
export const W = 160;
export const H = 60;
const GAP_X = 220;
const GAP_Y = 110;
const MARGIN = 300;

const START: readonly FlowSurfaceBlock[] = Array.from({ length: COUNT }, (_, i) => ({
  id: `b${i}`,
  x: (i % COLUMNS) * GAP_X + 20,
  y: Math.floor(i / COLUMNS) * GAP_Y + 20,
  text: `Set pin ${i} high`,
}));
const LINES: readonly Line[] = [
  ...Array.from({ length: COUNT }, (_, i) => i).filter((i) => i % COLUMNS !== COLUMNS - 1).map((i) => ({ id: `r${i}`, from: i, to: i + 1 })),
  ...Array.from({ length: 220 }, (_, i) => ({ id: `d${i}`, from: i * 2, to: i * 2 + COLUMNS })),
];

const place = (x: number, y: number) => `translate(${x}px, ${y}px)`;
const scene = (v: View) => `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
/** A plain elbow: from the right side to the left, or from the bottom to the top. */
const route = (a: FlowSurfaceBlock, b: FlowSurfaceBlock, down: boolean) => {
  if (down) {
    const mid = (a.y + H + b.y) / 2;
    return `M ${a.x + W / 2} ${a.y + H} V ${mid} H ${b.x + W / 2} V ${b.y}`;
  }
  const mid = (a.x + W + b.x) / 2;
  return `M ${a.x + W} ${a.y + H / 2} H ${mid} V ${b.y + H / 2} H ${b.x}`;
};
const inBox = (b: FlowSurfaceBlock, box: Box) => b.x + W > box.left && b.x < box.right && b.y + H > box.top && b.y < box.bottom;

const itemOf = (b: FlowSurfaceBlock): FlowSurfaceView['blocks'][number] => ({
  key: b.id,
  bag: { class: 'flow-block', 'data-id': b.id, 'aria-label': b.text },
  style: { transform: place(b.x, b.y) },
  shape: { class: 'flow-shape', width: W, height: H },
  outline: { d: `M 0 8 a 8 8 0 0 1 8 -8 H ${W - 8} a 8 8 0 0 1 8 8 V ${H - 8} a 8 8 0 0 1 -8 8 H 8 a 8 8 0 0 1 -8 -8 Z` },
  text: { class: 'flow-text' },
  block: b,
});
const kept = new WeakMap<FlowSurfaceBlock, FlowSurfaceView['blocks'][number]>();
const keptItem = (b: FlowSurfaceBlock) => {
  const known = kept.get(b);
  if (known) return known;
  const made = itemOf(b);
  kept.set(b, made);
  return made;
};

export interface SpikeHandle {
  /** Pan or zoom without the state, as a gesture does; the culled set follows by itself. */
  paintView(view: View): void;
  commitView(): void;
  view(): View;
  startDrag(ids: readonly string[]): void;
  paintDrag(dx: number, dy: number): void;
  endDrag(how: 'commit' | 'cancel' | 'refuse'): void;
  mark(ids: readonly string[]): void;
  setBlocks(patch: (blocks: readonly FlowSurfaceBlock[]) => readonly FlowSurfaceBlock[]): void;
  rendered(): number;
}

export const flowSurfaceCore = defineCore<FlowSurfaceInputs, FlowSurfaceState, { view: FlowSurfaceView }>({
  state: () => ({ blocks: START, view: { x: 0, y: 0, zoom: 1 }, box: null }),
  view: ({ inputs, state, hydrated }) => {
    const box = inputs.cull ? state.box : null;
    const blocks = box ? state.blocks.filter((b) => inBox(b, box)) : state.blocks;
    const shown = box ? new Set(blocks.map((b) => b.id)) : null;
    const lines = shown ? LINES.filter((l) => shown.has(state.blocks[l.from].id) || shown.has(state.blocks[l.to].id)) : LINES;
    return {
      view: {
        root: { class: 'flow-surface', 'data-tick': inputs.tick, 'data-ready': hydrated },
        scene: { class: 'flow-scene' },
        sceneStyle: { transform: scene(state.view) },
        svg: { class: 'flow-lines', width: 1, height: 1, 'aria-hidden': 'true' },
        lines: lines.map((l) => ({ key: l.id, bag: { class: 'flow-line', 'data-line': l.id, d: route(state.blocks[l.from], state.blocks[l.to], l.id[0] === 'd') } })),
        blocks: blocks.map(inputs.memo ? keptItem : itemOf),
      },
    };
  },
  attach: (api: CoreApi<FlowSurfaceInputs, FlowSurfaceState, Record<never, never>>) => {
    const host = api.host;
    const sceneEl = host.querySelector<HTMLElement>('.flow-scene')!;
    let view = api.state().view;
    const blockEl = (id: string) => host.querySelector<HTMLElement>(`.flow-block[data-id="${id}"]`);
    const lineEl = (id: string) => host.querySelector<SVGPathElement>(`.flow-line[data-line="${id}"]`);

    const windowBox = (v: View, margin: number): Box => ({
      left: (-v.x - margin) / v.zoom,
      top: (-v.y - margin) / v.zoom,
      right: (host.clientWidth - v.x + margin) / v.zoom,
      bottom: (host.clientHeight - v.y + margin) / v.zoom,
    });
    const plain = new URLSearchParams(location.search).has('plain');
    /**
     * Change what is rendered only when the window itself leaves the rendered box. Zooming out takes a box for twice
     * the area in each direction at once, so 100% to 25% changes it twice and not at every step.
     */
    let lastZoom = view.zoom;
    const follow = () => {
      const box = api.state().box;
      const need = windowBox(view, 0);
      const out = view.zoom < lastZoom;
      lastZoom = view.zoom;
      if (box && need.left >= box.left && need.top >= box.top && need.right <= box.right && need.bottom <= box.bottom) return;
      const margin = out && !plain ? Math.max(host.clientWidth, host.clientHeight) / 2 : MARGIN;
      api.setState({ box: windowBox(view, margin) });
    };
    /** A layer of its own while the view moves, and none at rest: a layer that stays is not drawn again at a new zoom. */
    let still = 0;
    const moving = () => {
      if (plain || new URLSearchParams(location.search).has('nolayer')) return;
      sceneEl.style.willChange = 'transform';
      clearTimeout(still);
      still = window.setTimeout(() => sceneEl.style.removeProperty('will-change'), 150);
    };

    // --- marks ---
    let marked: readonly string[] = [];
    const mark = (ids: readonly string[]) => {
      marked.filter((id) => !ids.includes(id)).forEach((id) => blockEl(id)?.removeAttribute('data-active'));
      ids.filter((id) => !marked.includes(id)).forEach((id) => blockEl(id)?.setAttribute('data-active', ''));
      marked = ids;
    };

    // --- drag ---
    let drag: { ids: ReadonlySet<string>; lines: readonly Line[]; dx: number; dy: number } | null = null;
    const movedBy = (blocks: readonly FlowSurfaceBlock[], dx: number, dy: number, ids: ReadonlySet<string>) =>
      blocks.map((b) => (ids.has(b.id) ? { ...b, x: b.x + dx, y: b.y + dy } : b));
    const paintDrag = (dx: number, dy: number) => {
      if (!drag) return;
      drag = { ...drag, dx, dy };
      const { ids, lines } = drag;
      const { blocks } = api.state();
      const at = (i: number) => (ids.has(blocks[i].id) ? { ...blocks[i], x: blocks[i].x + dx, y: blocks[i].y + dy } : blocks[i]);
      blocks.filter((b) => ids.has(b.id)).forEach((b) => {
        const el = blockEl(b.id);
        if (!el) return;
        // Compare first: this also runs from the observer that sees these very writes.
        const next = place(b.x + dx, b.y + dy);
        if (el.style.transform !== next) el.style.transform = next;
      });
      lines.forEach((l) => {
        const el = lineEl(l.id);
        const next = route(at(l.from), at(l.to), l.id[0] === 'd');
        if (el && el.getAttribute('d') !== next) el.setAttribute('d', next);
      });
    };
    const startDrag = (ids: readonly string[]) => {
      const set = new Set(ids);
      const { blocks } = api.state();
      drag = { ids: set, lines: LINES.filter((l) => set.has(blocks[l.from].id) || set.has(blocks[l.to].id)), dx: 0, dy: 0 };
    };
    const endDrag = (how: 'commit' | 'cancel' | 'refuse') => {
      if (!drag) return;
      const { ids, dx, dy } = drag;
      if (how === 'commit') {
        // The DOM already shows these values: the render that follows writes what is there.
        api.setState({ blocks: movedBy(api.state().blocks, dx, dy, ids) });
      } else {
        paintDrag(0, 0);
      }
      drag = null;
    };

    // A render during a gesture writes the state's values, on a new element and (Vue, Lit) on a bound style that did not
    // change: paint it again. An observer runs before the next frame is drawn, so nobody sees the step back.
    const rendered = new MutationObserver(() => {
      if (drag) paintDrag(drag.dx, drag.dy);
      const ids = marked;
      ids.forEach((id) => blockEl(id)?.setAttribute('data-active', ''));
    });
    rendered.observe(sceneEl, { childList: true, subtree: true, attributes: true, attributeFilter: plain ? ['data-none'] : ['style', 'd'] });

    // --- real pointer ---
    let from: { x: number; y: number } | null = null;
    const options = { signal: api.signal };
    host.addEventListener('pointerdown', (event) => {
      const id = (event.target as Element).closest('.flow-block')?.getAttribute('data-id');
      if (!id) return;
      from = { x: event.clientX, y: event.clientY };
      host.setPointerCapture(event.pointerId);
      startDrag([id]);
    }, options);
    host.addEventListener('pointermove', (event) => {
      if (from) paintDrag((event.clientX - from.x) / view.zoom, (event.clientY - from.y) / view.zoom);
    }, options);
    host.addEventListener('pointerup', () => {
      from = null;
      endDrag('commit');
    }, options);

    const handle: SpikeHandle = {
      paintView: (next) => {
        view = next;
        moving();
        sceneEl.style.transform = scene(next);
        follow();
      },
      commitView: () => api.setState({ view }),
      view: () => view,
      startDrag,
      paintDrag,
      endDrag,
      mark,
      setBlocks: (patch) => api.setState({ blocks: patch(api.state().blocks) }),
      rendered: () => host.querySelectorAll('.flow-block').length,
    };
    (window as unknown as { flow: SpikeHandle }).flow = handle;
    follow();
    return () => {
      clearTimeout(still);
      rendered.disconnect();
    };
  },
});

export const flowSurfaceScopedStyles = `@layer mp.components {
.flow-surface[data-mps=flow-surface] { display: block; position: relative; overflow: hidden; width: 100%; height: 100%; touch-action: none; }
.flow-scene[data-mps=flow-surface] { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.flow-lines[data-mps=flow-surface] { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
.flow-line[data-mps=flow-surface] { fill: none; stroke: #6c757d; stroke-width: 2; }
.flow-block[data-mps=flow-surface] { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; user-select: none; }
.flow-shape[data-mps=flow-surface] { position: absolute; inset: 0; overflow: visible; }
.flow-shape[data-mps=flow-surface] path { fill: #fff; stroke: #0d6efd; stroke-width: 2; }
.flow-block[data-active] path { stroke: #dc3545; stroke-width: 5; }
.flow-text[data-mps=flow-surface] { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
}`;

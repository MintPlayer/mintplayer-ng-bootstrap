// #498 spike harness: the real dock in one front (?front=lit|react|vue), one scene (?scene=…).
// The page records whether a splitter panel was ever rendered content-sized (`data-size`), the sizes every
// layoutChange reported, and the panels' heights once it settles: `window.probe`.
import '@mintplayer/ui-core/styles/bootstrap.css';
import { showDockPane } from '@mintplayer/ui-core/dock';
import { PANES, TOOLS, type Front } from './shared';

/** Until the dock's size is known: the drawing alone. */
const BARE = { root: { kind: 'stack', panes: ['drawing'] }, floating: [] };
/** Once it is known (a phone): the tools as one stack below the drawing, no sizes. */
const PHONE = {
  root: {
    kind: 'split',
    direction: 'vertical',
    children: [
      { kind: 'stack', panes: ['drawing'] },
      { kind: 'stack', panes: TOOLS, activePane: 'select' },
    ],
  },
  floating: [],
};

type Scene = { start: unknown; echo?: boolean; late?: () => unknown; when?: 'timeout' | 'frame' };
const SCENES: Record<string, Scene> = {
  // Control: the split given at creation.
  initial: { start: PHONE },
  // The issue's sequence: the split once the dock has its size, from a timer (outside the framework's input delivery).
  late: { start: BARE, late: () => PHONE },
  // The same from an animation frame callback, as Mercator's `whenStill` resolves.
  'late-frame': { start: BARE, late: () => PHONE, when: 'frame' },
  // The same with a two-way binding: every layoutChange is given back.
  'late-echo': { start: BARE, late: () => PHONE, echo: true },
  // The split brought to the front with the dock's own helper, as Mercator's unfoldDrawing does.
  helper: { start: BARE, late: () => showDockPane(PHONE as never, 'select', PANES as never) },
  // The split as Mercator's foldSketches rebuilds it.
  weights: { start: BARE, late: () => ({ ...PHONE, root: { ...PHONE.root, sizes: [1, 1] } }) },
};

const query = new URLSearchParams(location.search);
const scene = SCENES[query.get('scene') ?? 'late'];
const probe = { sized: false, reported: [] as unknown[], lateAt: 0, done: false, heights: [] as number[] };
(window as any).probe = probe;

const fronts: Record<string, () => Promise<Front>> = {
  lit: () => import('./front-lit').then((m) => m.front),
  react: () => import('./front-react').then((m) => m.front),
  vue: () => import('./front-vue').then((m) => m.front),
};

const host = document.getElementById('app')!;
new MutationObserver(() => {
  if (host.querySelector('.splitter-pane[data-size]')) probe.sized = true;
}).observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-size'] });

const heights = () => [...host.querySelectorAll<HTMLElement>('.dock-split .splitter-pane')].map((el) => Math.round(el.getBoundingClientRect().height));
const hydrated = () =>
  new Promise<void>((resolve) => {
    const check = () => (host.querySelector('[data-mp-hydrated]') ? resolve() : requestAnimationFrame(check));
    check();
  });

const front = await fronts[query.get('front') ?? 'lit']();
front.mount(host, scene.start, !!scene.echo, (layout) => probe.reported.push(layout?.root?.sizes ?? 'none'));
await hydrated();
await new Promise((resolve) => setTimeout(resolve, 200));
if (scene.late) {
  const give = () => {
    probe.lateAt = performance.now();
    front.setLayout(scene.late!());
  };
  if (scene.when === 'frame') requestAnimationFrame(give);
  else setTimeout(give);
}
await new Promise((resolve) => setTimeout(resolve, 800));
probe.heights = heights();
probe.done = true;

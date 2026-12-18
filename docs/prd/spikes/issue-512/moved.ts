// #512 S6: the dock moves a toolbar whose priority nav has its panel open in the top layer. moved.html?front=lit|react|vue
// What does the browser do with the panel, and which signal tells the core? The panel is made a popover from outside.
import '@mintplayer/ui-core/styles/bootstrap.css';

const front = new URLSearchParams(location.search).get('front') ?? 'react';
const ITEMS = ['New', 'Open', 'Save', 'Undo', 'Redo', 'Share', 'Export', 'Print', 'Import', 'Merge'].map((label, i) => ({ key: label, label, priority: i }));
const PANES = { drawing: { title: 'Drawing', chrome: 'none', closable: false }, bar: { title: 'Bar', kind: 'toolbar' }, other: { title: 'Other', kind: 'toolbar' } };
const layoutOf = (sides: Record<string, string[]>) => ({
  root: { kind: 'stack', panes: ['drawing'] },
  floating: [],
  toolbars: Object.fromEntries(Object.entries(sides).map(([side, panes]) => [side, [{ panes }]])),
});
const START = layoutOf({ top: ['bar'], bottom: ['other'] });
const MOVED = layoutOf({ bottom: ['other', 'bar'] });
const ELSEWHERE = layoutOf({ top: ['bar'], left: ['other'] });

const app = document.getElementById('app')!;
let setLayout: (layout: unknown) => void;
if (front === 'react') {
  const [{ createElement: h, useState }, { createRoot }, { BsDockManager }, { BsPriorityNav }] = await Promise.all([
    import('react'),
    import('react-dom/client'),
    import('@mintplayer/react-bootstrap/dock'),
    import('@mintplayer/react-bootstrap/priority-nav'),
  ]);
  const App = () => {
    const [layout, set] = useState<unknown>(START);
    setLayout = set;
    return h(BsDockManager as never, { className: 'probe-dock', layout, panes: PANES, pane: ({ pane }: { pane: string }) => (pane === 'bar' ? h(BsPriorityNav as never, { items: ITEMS }) : pane) });
  };
  createRoot(app).render(h(App));
} else if (front === 'vue') {
  const [{ createApp, h, shallowRef }, { BsDockManager }, { BsPriorityNav }] = await Promise.all([
    import('vue'),
    import('@mintplayer/vue-bootstrap/dock'),
    import('@mintplayer/vue-bootstrap/priority-nav'),
  ]);
  const layout = shallowRef<unknown>(START);
  setLayout = (next) => (layout.value = next);
  createApp({
    setup: () => () => h(BsDockManager as never, { class: 'probe-dock', layout: layout.value, panes: PANES }, { pane: ({ pane }: { pane: string }) => (pane === 'bar' ? h(BsPriorityNav as never, { items: ITEMS }) : pane) }),
  }).mount(app);
} else {
  await Promise.all([import('@mintplayer/web-components/dock'), import('@mintplayer/web-components/priority-nav')]);
  const nav = Object.assign(document.createElement('mp-priority-nav'), { items: ITEMS });
  const dock = Object.assign(document.createElement('mp-dock-manager') as any, { layout: START, panes: PANES, paneRenderer: ({ pane }: { pane: string }) => (pane === 'bar' ? nav : pane) });
  dock.className = 'probe-dock';
  setLayout = (next) => (dock.layout = next);
  app.append(dock);
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const settle = async (frames = 12) => {
  for (let i = 0; i < frames; i += 1) await frame();
};
const more = () => document.querySelector<HTMLElement>('button.priority-nav-more-toggle');
const panel = () => document.querySelector<HTMLElement>('.priority-nav-overflow')!;

(window as any).run = async (step: 'moved' | 'elsewhere') => {
  while (!more()) await frame();
  await settle();
  more()!.click();
  await settle();
  const el = panel();
  el.setAttribute('popover', 'manual');
  el.showPopover();
  const log: string[] = [];
  const at = performance.now();
  const note = (what: string) => log.push(`${what}@${Math.round(performance.now() - at)}ms`);
  el.addEventListener('toggle', () => note('toggle'));
  await settle();
  log.length = 0;
  let first = true;
  new ResizeObserver(() => (first ? (first = false) : note(`resize(${el.getClientRects().length ? 'shown' : 'no box'}, top layer ${el.matches(':popover-open')})`))).observe(el);
  await settle();
  el.querySelector<HTMLElement>('a, button')?.focus();
  setLayout(step === 'moved' ? MOVED : ELSEWHERE);
  await settle(20);
  const tray = panel().closest('[data-side], .dock-toolbar-tray')?.className;
  return { same: el === panel(), topLayer: panel().matches(':popover-open'), expanded: more()!.getAttribute('aria-expanded'), connected: panel().isConnected, tray, log };
};
(window as any).loaded = true;

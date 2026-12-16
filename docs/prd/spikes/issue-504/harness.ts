// #504 S3 harness: the real dock in one front (?front=lit|react|vue), reusing the #498 fronts. A phone layout arrives
// late, through showDockPane as Mercator's unfoldDrawing hands it over: two documents nested over the tool stack. The
// page records, every frame for a while after: the panes' heights, how many splits the dock renders, and which pane
// hosts moved to another element (a host re-seated loses its content's focus and scroll). `window.probe`.
import '@mintplayer/ui-core/styles/bootstrap.css';
import { showDockPane } from '@mintplayer/ui-core/dock';
import { PANES, TOOLS, type Front } from '../issue-498/shared';

const BARE = { root: { kind: 'stack', panes: ['drawing'] }, floating: [] };
const NEST = {
  root: {
    kind: 'split',
    direction: 'vertical',
    children: [
      { kind: 'split', direction: 'vertical', sizes: [1, 1], children: [{ kind: 'stack', panes: ['drawing'] }, { kind: 'stack', panes: ['sketch'] }] },
      { kind: 'stack', panes: TOOLS, activePane: 'select' },
    ],
  },
  floating: [],
};

// The control: the same three panes in one split without weights, no nest (#493's own fit).
const FLAT = {
  root: {
    kind: 'split',
    direction: 'vertical',
    children: [{ kind: 'stack', panes: ['drawing'] }, { kind: 'stack', panes: ['sketch'] }, { kind: 'stack', panes: TOOLS, activePane: 'select' }],
  },
  floating: [],
};

const query = new URLSearchParams(location.search);
const echo = query.get('echo') === '1';
const scene = query.get('scene') === 'flat' ? FLAT : NEST;
const probe = { frames: [] as string[], splits: [] as number[], reseated: [] as string[], reported: [] as string[], done: false };
(window as any).probe = probe;

const fronts: Record<string, () => Promise<Front>> = {
  lit: () => import('../issue-498/front-lit').then((m) => m.front),
  react: () => import('../issue-498/front-react').then((m) => m.front),
  vue: () => import('../issue-498/front-vue').then((m) => m.front),
};

const host = document.getElementById('app')!;
const paneHost = (pane: string) => host.querySelector<HTMLElement>(`.dock-pane-content[data-pane="${pane}"]`);
const height = (pane: string) => Math.round(paneHost(pane)?.getBoundingClientRect().height ?? 0);
const hydrated = () =>
  new Promise<void>((resolve) => {
    const check = () => (host.querySelector('[data-mp-hydrated]') ? resolve() : requestAnimationFrame(check));
    check();
  });
const shape = (node: any): string =>
  node === null || node === undefined
    ? 'null'
    : node.kind === 'stack'
      ? node.panes.length > 2 ? 'tools' : node.panes.join('+')
      : `${node.direction[0]}${node.sizes ? `[${node.sizes.map((s: number) => +s.toFixed(3)).join(',')}]` : ''}(${node.children.map(shape).join(', ')})`;

let last: unknown = null;
const front = await fronts[query.get('front') ?? 'lit']();
front.mount(host, BARE, echo, (layout) => {
  last = layout;
  probe.reported.push(shape(layout?.root));
});
await hydrated();
await new Promise((resolve) => setTimeout(resolve, 200));
front.setLayout(showDockPane(scene as never, 'drawing', PANES as never));

// Every frame: the heights of the drawing, the sketch and the tools, and the element each host stands in.
const parents = new Map<string, Element | null>();
const watch = async (frames: number, step: string) => {
  for (let i = 0; i < frames; i += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const tuple = `${height('drawing')}/${height('sketch')}/${height('select')}`;
    if (probe.frames.at(-1) !== tuple) probe.frames.push(tuple);
    const splits = host.querySelectorAll('.dock-split').length;
    if (probe.splits.at(-1) !== splits) probe.splits.push(splits);
    ['drawing', 'sketch', 'select'].forEach((pane) => {
      const parent = paneHost(pane)?.parentElement ?? null;
      if (parents.has(pane) && parents.get(pane) !== parent && parent?.hasAttribute('data-dock-pane-body')) probe.reseated.push(`${pane}@${step}${i}`);
      parents.set(pane, parent);
    });
  }
};
await watch(60, 'fit');
probe.frames.push('|');
// Then the app brings the sketch to the front with the helper, from a task (a click), as Mercator does: the nest,
// weighted by its fit, is merged by this layout.
await new Promise((resolve) => setTimeout(resolve));
front.setLayout(showDockPane(last as never, 'sketch', PANES as never));
await watch(40, 'helper');
probe.done = true;

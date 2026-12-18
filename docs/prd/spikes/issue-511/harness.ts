// #511 spike harness: the real dock in one front (?front=lit|react|vue), reusing the #498 fronts. A weighted layout
// is replaced by one without weights whose tool stack (`size: 'auto'`) lands where another panel stood (?scene=…).
// The page records, every frame: the fitted pane's box and its inline size; and at the end the weights the dock
// reported against what the stack's content asks for. `window.probe`.
import '@mintplayer/ui-core/styles/bootstrap.css';
import { PANES, type Front } from '../issue-498/shared';

// The #498 fronts render `drawing` as text and every other pane as a row of four 40px boxes (172px with the gaps).
const doc = { kind: 'document', chrome: 'none', closable: false };
Object.assign(PANES, {
  explorer: { title: 'Explorer', ...doc },
  sheet: { title: 'Sheet', ...doc },
  props: { title: 'Props', ...doc },
  tools: { title: 'T', kind: 'tool', size: 'auto' },
  fixed: { title: 'F', kind: 'tool', size: 320 },
  wrap: { title: 'W', kind: 'tool', size: 'auto' },
});

const stack = (...panes: string[]) => ({ kind: 'stack', panes });
const split = (direction: string, children: unknown[], sizes?: number[]) => ({ kind: 'split', direction, children, ...(sizes ? { sizes } : {}) });
const layout = (root: unknown) => ({ root, floating: [] });

type Scene = { axis: 'width' | 'height'; start: unknown; next: unknown; fitted?: string };
const SCENES: Record<string, Scene> = {
  // Control: nothing stood there before (a stack replaced by the split).
  control: { axis: 'width', start: layout(stack('drawing')), next: layout(split('horizontal', [stack('tools'), stack('drawing'), stack('props')])) },
  // The issue: the panel that stood there was narrower than the tools' content.
  narrower: {
    axis: 'width',
    start: layout(split('horizontal', [stack('explorer'), stack('sheet'), stack('props')], [0.06, 0.71, 0.23])),
    next: layout(split('horizontal', [stack('tools'), stack('drawing'), stack('props')])),
  },
  // The same, the other way round: it was wider.
  wider: {
    axis: 'width',
    start: layout(split('horizontal', [stack('explorer'), stack('sheet'), stack('props')], [0.4, 0.4, 0.2])),
    next: layout(split('horizontal', [stack('tools'), stack('drawing'), stack('props')])),
  },
  vertical: {
    axis: 'height',
    start: layout(split('vertical', [stack('explorer'), stack('sheet'), stack('props')], [0.4, 0.4, 0.2])),
    next: layout(split('vertical', [stack('tools'), stack('drawing'), stack('props')])),
  },
  // The split turns: the inline size is on the other axis, `flex: 0 1 auto` stays.
  turned: {
    axis: 'height',
    start: layout(split('horizontal', [stack('explorer'), stack('sheet'), stack('props')], [0.4, 0.4, 0.2])),
    next: layout(split('vertical', [stack('tools'), stack('drawing'), stack('props')])),
  },
  // A fixed size instead of `auto`: its flex-basis is in the sheet, under the inline `flex: 0 1 auto`.
  fixed: {
    axis: 'width',
    start: layout(split('horizontal', [stack('explorer'), stack('sheet'), stack('props')], [0.1, 0.7, 0.2])),
    next: layout(split('horizontal', [stack('fixed'), stack('drawing'), stack('props')])),
  },
  // The tools at the end: does only the first place suffer?
  last: {
    axis: 'width',
    start: layout(split('horizontal', [stack('explorer'), stack('sheet'), stack('props')], [0.2, 0.4, 0.4])),
    next: layout(split('horizontal', [stack('explorer'), stack('drawing'), stack('tools')])),
  },
  // Another number of panels: the splitter measures afresh, with the old inline sizes still on.
  count: {
    axis: 'width',
    start: layout(split('horizontal', [stack('explorer'), stack('sheet')], [0.4, 0.6])),
    next: layout(split('horizontal', [stack('tools'), stack('drawing'), stack('props')])),
  },
  // Two fits at once (Mercator's right column): a wrapping palette fitted in height, in a column whose width the outer
  // split's fit still has to give. The column stood at 100px before, where the palette needs two rows instead of one.
  nested: {
    axis: 'height',
    fitted: 'wrap',
    start: layout(split('horizontal', [stack('explorer'), stack('sheet'), split('vertical', [stack('props'), stack('drawing')], [0.5, 0.5])], [0.1, 0.8, 0.1])),
    next: layout(split('horizontal', [stack('tools'), stack('sheet'), split('vertical', [stack('wrap'), stack('drawing')])])),
  },
  // The same with nothing there before (a stack alone).
  'nested-control': {
    axis: 'height',
    fitted: 'wrap',
    start: layout(stack('sheet')),
    next: layout(split('horizontal', [stack('tools'), stack('sheet'), split('vertical', [stack('wrap'), stack('drawing')])])),
  },
};

const query = new URLSearchParams(location.search);
const scene = SCENES[query.get('scene') ?? 'narrower'];
const probe = { frames: [] as string[], reported: '', final: 0, natural: 0, screen: '', done: false };
(window as any).probe = probe;

const fronts: Record<string, () => Promise<Front>> = {
  lit: () => import('../issue-498/front-lit').then((m) => m.front),
  react: () => import('../issue-498/front-react').then((m) => m.front),
  vue: () => import('../issue-498/front-vue').then((m) => m.front),
};
const host = document.getElementById('app')!;
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const FITTED = scene.fitted ? [scene.fitted] : ['tools', 'fixed'];
/** The splitter pane that holds the fitted stack. */
const pane = () =>
  FITTED.map((name) => host.querySelector<HTMLElement>(`.dock-pane-content[data-pane="${name}"]`)?.closest<HTMLElement>('.splitter-pane')).find((el) => !!el) ?? null;
const size = (el: HTMLElement) => Math.round(el.getBoundingClientRect()[scene.axis]);

const front = await fronts[query.get('front') ?? 'lit']();
let last: any = null;
front.mount(host, scene.start, query.get('echo') === '1', (next) => (last = next));
while (!host.querySelector('[data-mp-hydrated]')) await frame();
await new Promise((resolve) => setTimeout(resolve, 300));
last = null;
setTimeout(() => front.setLayout(scene.next));
for (let i = 0; i < 45; i += 1) {
  await frame();
  const el = pane();
  const row = el ? `${size(el)}${el.hasAttribute('data-size') ? '*' : ''}${el.style.flex ? `{${el.style.width || el.style.height || 'flex'}}` : ''}` : '-';
  if (probe.frames.at(-1) !== row) probe.frames.push(row);
}
probe.reported = JSON.stringify(((scene.fitted ? last?.root?.children?.at(-1) : last?.root)?.sizes as number[] | undefined)?.map((s) => +s.toFixed(3)) ?? null);
const fitted = pane();
if (fitted) {
  probe.final = size(fitted);
  // What the split shows, as weights: the dock stored `reported`, and the two must agree.
  const boxes = [...fitted.closest('.splitter')!.children].map((panel) => panel.querySelector(':scope > .splitter-pane')!.getBoundingClientRect()[scene.axis]);
  probe.screen = JSON.stringify(boxes.map((px) => +(px / boxes.reduce((sum, b) => sum + b, 0)).toFixed(3)));
  // What the stack asks for: the same pane at its sheet size, without what the splitter wrote.
  const style = fitted.getAttribute('style') ?? '';
  const name = FITTED.find((id) => fitted.querySelector(`.dock-pane-content[data-pane="${id}"]`));
  fitted.setAttribute('style', name === 'fixed' ? 'flex: 0 0 320px' : 'flex: 0 0 auto');
  probe.natural = size(fitted);
  fitted.setAttribute('style', style);
}
probe.done = true;

// Spike harness for #492: the real Lit dock, one floating window per scene, chosen by location.hash.
// A scene name is `<variant>`; `?rule=<name>` in the query adds a candidate stylesheet (see RULES).
import { html } from 'lit';
import '@mintplayer/web-components/dock';

const w = window as any;
const tool = (title: string, more = {}) => ({ title, kind: 'tool', ...more });

/**
 * Content of a given size that cannot be squeezed, as a list of rows cannot: a block the pane host must scroll when it
 * is bigger than the pane. (A plain `height` would let a flex parent shrink it, and nothing would need to scroll.)
 */
const block = (width: string, height: string) => html`<div class="probe-block" style="min-width:${width};min-height:${height}">content</div>`;

/** Candidate rules, added on top of the dock's own sheet by `?rule=`. */
const RULES: Record<string, string> = {
  none: '',
  issue: ".dock-floating[data-auto-height='true'] > .dock-floating__stack > .dock-stack { height: auto; }",
  // Any window, a stack or a split as its root: a stretched flex item instead of a percentage.
  root: '.dock-floating__stack > .dock-stack, .dock-floating__stack > .dock-split { height: auto; }',
};

type Scene = { layout: any; panes: any; content: (pane: string) => unknown };
const docRoot = { kind: 'stack', panes: ['doc'] };
const SCENES: Record<string, Scene> = {
  // An auto-sized tool window whose content is taller than the dock.
  'tall-tool': {
    layout: { root: docRoot, floating: [{ bounds: { left: 40, top: 20 }, root: { kind: 'stack', panes: ['a'] } }] },
    panes: { doc: { title: 'Doc' }, a: tool('Alpha') },
    content: (pane) => (pane === 'a' ? block('160px', '1200px') : 'the document'),
  },
  // The same with a document window: tabs, no tool caption.
  'tall-doc': {
    layout: { root: docRoot, floating: [{ bounds: { left: 40, top: 20 }, root: { kind: 'stack', panes: ['a', 'b'] } }] },
    panes: { doc: { title: 'Doc' }, a: { title: 'Alpha' }, b: { title: 'Beta' } },
    content: (pane) => (pane === 'doc' ? 'the document' : block('160px', '1200px')),
  },
  // An auto-sized window whose content is wider than the dock.
  'wide-tool': {
    layout: { root: docRoot, floating: [{ bounds: { left: 40, top: 20 }, root: { kind: 'stack', panes: ['a'] } }] },
    panes: { doc: { title: 'Doc' }, a: tool('Alpha') },
    content: (pane) => (pane === 'a' ? block('2000px', '80px') : 'the document'),
  },
  // An auto-sized window whose root is a split of two tall stacks.
  'tall-split': {
    layout: {
      root: docRoot,
      floating: [{ bounds: { left: 40, top: 20 }, root: { kind: 'split', direction: 'vertical', children: [{ kind: 'stack', panes: ['a'] }, { kind: 'stack', panes: ['b'] }] } }],
    },
    panes: { doc: { title: 'Doc' }, a: tool('Alpha'), b: tool('Beta') },
    content: (pane) => (pane === 'doc' ? 'the document' : block('160px', '900px')),
  },
  // An auto-sized window with two short tabs, for M then B: the move docks one below the other in the same window.
  'two-tabs': {
    layout: { root: docRoot, floating: [{ bounds: { left: 40, top: 20 }, root: { kind: 'stack', panes: ['a', 'b'] } }] },
    panes: { doc: { title: 'Doc' }, a: { title: 'Alpha' }, b: { title: 'Beta' } },
    content: (pane) => (pane === 'doc' ? 'the document' : block('160px', '120px')),
  },
  // The same with two tool windows as tabs, as Draw and Modify in the demo's palette window.
  'two-tools': {
    layout: { root: docRoot, floating: [{ bounds: { left: 40, top: 20 }, root: { kind: 'stack', panes: ['a', 'b'] } }] },
    panes: { doc: { title: 'Doc' }, a: tool('Alpha'), b: tool('Beta') },
    content: (pane) => (pane === 'doc' ? 'the document' : block('160px', '120px')),
  },
  // The same split in a window with its own size: what the fix must leave alone.
  'fixed-split': {
    layout: {
      root: docRoot,
      floating: [{ bounds: { left: 40, top: 20, width: 220, height: 400 }, root: { kind: 'split', direction: 'vertical', children: [{ kind: 'stack', panes: ['a'] }, { kind: 'stack', panes: ['b'] }] } }],
    },
    panes: { doc: { title: 'Doc' }, a: tool('Alpha'), b: tool('Beta') },
    content: (pane) => (pane === 'doc' ? 'the document' : block('160px', '900px')),
  },
  // Controls: a window with its own size, and an auto window whose content fits.
  'fixed-tool': {
    layout: { root: docRoot, floating: [{ bounds: { left: 40, top: 20, width: 220, height: 300 }, root: { kind: 'stack', panes: ['a'] } }] },
    panes: { doc: { title: 'Doc' }, a: tool('Alpha') },
    content: (pane) => (pane === 'a' ? block('160px', '1200px') : 'the document'),
  },
  'fits-tool': {
    layout: { root: docRoot, floating: [{ bounds: { left: 40, top: 20 }, root: { kind: 'stack', panes: ['a'] } }] },
    panes: { doc: { title: 'Doc' }, a: tool('Alpha') },
    content: (pane) => (pane === 'a' ? block('160px', '120px') : 'the document'),
  },
};

// The scene is in the query, not the hash: a page that only changes its hash is not loaded again.
const query = new URLSearchParams(location.search);
const scene = SCENES[query.get('scene') ?? location.hash.slice(1)];
const rule = RULES[query.get('rule') ?? 'none'] ?? '';
if (rule) document.head.appendChild(document.createElement('style')).textContent = rule;
if (scene) {
  const el = document.createElement('mp-dock-manager') as any;
  Object.assign(el, { layout: scene.layout, panes: scene.panes, paneRenderer: ({ pane }: { pane: string }) => scene.content(pane) });
  el.className = 'probe-dock';
  document.getElementById('app')!.append(el);
  w.dock = el;
}
w.ready = true;

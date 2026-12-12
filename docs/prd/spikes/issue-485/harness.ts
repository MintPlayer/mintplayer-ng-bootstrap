// Spike harness for #485, #486 and #487: the real Lit fronts, four scenes, chosen by location.hash.
import { html, svg } from 'lit';
import '@mintplayer/web-components/dock';
import '@mintplayer/web-components/button-bar';
import { applyButtonBarChange, type ButtonBarChange, type ButtonBarGroup } from '@mintplayer/ui-core/button-bar';
import { reconcileDockLayout } from '@mintplayer/ui-core/dock';

const w = window as any;
w.log = [];
const COMMANDS = ['Copy', 'Paste', 'Rectangle', 'Circle', 'Mirror'].map((label) => ({ id: label.toLowerCase(), label, icon: label[0], note: { Copy: 'In Edit', Mirror: 'In Modify, on the toolbar of the second drawing window' }[label] }));
const icon = () => html`<svg class="probe-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">${svg`<rect x="2" y="2" width="12" height="12" fill="currentColor" />`}</svg>`;

const groups: Record<string, readonly ButtonBarGroup[]> = {
  a: [{ label: 'Draw', buttons: [{ command: 'rectangle' }, { command: 'circle' }] }],
  b: [{ label: 'Modify', buttons: [{ command: 'mirror' }] }],
  c: [{ label: 'Edit', buttons: [{ command: 'copy' }, { command: 'paste' }] }],
};
w.groups = groups;
const bars: Record<string, any> = {};
function bar(name: string) {
  if (bars[name]) return bars[name];
  const el = document.createElement('mp-button-bar') as any;
  el.setAttribute('aria-label', `Bar ${name}`);
  Object.assign(el, { commands: COMMANDS, groups: groups[name], mode: 'customize', display: 'icon', connect: 'probe', iconTemplateRenderer: icon, trackBy: null });
  el.addEventListener('customizechange', (event: CustomEvent<ButtonBarChange>) => {
    w.log.push(['change', event.detail.type]);
    Object.keys(groups).forEach((key) => {
      groups[key] = applyButtonBarChange(groups[key], event.detail);
      if (bars[key]) bars[key].groups = groups[key];
    });
  });
  bars[name] = el;
  return el;
}
w.bars = bars;

function dock(layout: any, panes: any, content: (pane: string) => unknown) {
  const el = document.createElement('mp-dock-manager') as any;
  Object.assign(el, { layout, panes, paneRenderer: ({ pane }: { pane: string }) => content(pane) });
  el.className = 'probe-dock';
  ['paneactivated', 'panesclosed', 'layoutchange'].forEach((type) => el.addEventListener(type, (e: CustomEvent) => w.log.push([type, type === 'layoutchange' ? null : e.detail])));
  document.getElementById('app')!.append(el);
  w.dock = el;
}

const scene = location.hash.slice(1);
const tool = (title: string, more = {}) => ({ title, kind: 'tool', ...more });

if (scene.startsWith('reconcile')) {
  const saved = { root: { kind: 'stack', panes: ['doc'] }, floating: [{ bounds: { left: 1500, top: 40 }, root: { kind: 'stack', panes: ['draw'] } }] };
  const panes = { doc: { title: 'Drawing', closable: false }, draw: tool('Draw', { size: 'auto' }) };
  const { layout } = reconcileDockLayout(saved, { panes: ['doc', 'draw'], paneOptions: panes as any, viewport: { width: 1000, height: 500 } });
  w.reconciled = layout.floating[0].bounds;
  const fixed = html`<div style="width: 220px; height: 120px">fixed 220px</div>`;
  const wrapping = html`<div style="display: flex; flex-wrap: wrap">${COMMANDS.map(() => html`<button style="width: 40px; height: 32px">x</button>`)}</div>`;
  const el = document.createElement('mp-button-bar') as any;
  Object.assign(el, { commands: COMMANDS, groups: groups['a'], display: 'icon', wrap: true, iconTemplateRenderer: icon });
  const oneRow = document.createElement('mp-button-bar') as any;
  Object.assign(oneRow, { commands: COMMANDS, groups: groups['a'], display: 'icon', iconTemplateRenderer: icon });
  const kinds: Record<string, unknown> = { 'reconcile-fixed': fixed, 'reconcile-wrapping': wrapping, 'reconcile-bar': el, 'reconcile-row': oneRow };
  dock(layout, panes, (pane) => (pane === 'draw' ? kinds[scene] : 'the drawing'));
}

const DOCS = { a: { title: 'Alpha' }, b: { title: 'Beta' }, c: { title: 'Gamma' } };
const two = (kind: string, zero: any, one: any) => ({ root: { kind: 'split', direction: kind, sizes: [1, 1], children: [zero, one] } });

if (scene === 'tabs') {
  // Bars a and b are tabs of one stack (b in the background); bar c is a third pane beside them.
  dock(two('horizontal', { kind: 'stack', panes: ['a', 'b'], activePane: 'a' }, { kind: 'stack', panes: ['c'] }), DOCS, (pane) => bar(pane));
}
if (scene === 'captions') {
  const panes = { a: tool('Alpha'), b: tool('Beta', { movable: false }), c: { title: 'Gamma' } };
  dock(two('horizontal', { kind: 'stack', panes: ['a'] }, { kind: 'stack', panes: ['b'] }), panes, (pane) => `content ${pane}`);
}
if (scene === 'strip') {
  const panes = { a: { title: 'Home', closable: false }, b: { title: 'Report' }, c: { title: 'Drawing 12' }, d: tool('Draw'), e: tool('Modify') };
  dock(two('horizontal', { kind: 'stack', panes: ['a', 'b', 'c'], activePane: 'b' }, { kind: 'stack', panes: ['d', 'e'], activePane: 'd' }), panes, (pane) => `content ${pane}`);
}
if (scene === 'floating') {
  const panes = { a: tool('Alpha'), b: tool('Beta', { movable: false }), c: { title: 'Gamma' } };
  const win = (pane: string, left: number) => ({ bounds: { left, top: 40, width: 240, height: 200 }, root: { kind: 'stack', panes: [pane] } });
  dock({ root: { kind: 'stack', panes: ['c'] }, floating: [win('a', 40), win('b', 400)] }, panes, (pane) => `content ${pane}`);
}
if (scene === 'bar') {
  document.getElementById('app')!.append(bar('c'));
}
w.ready = true;

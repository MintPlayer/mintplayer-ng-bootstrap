// #512 spike harness: the real Lit priority nav, in the real dock or another box that clips, at ?place=…, its More panel
// shown by a candidate ?how=… applied here, from outside, once the nav has opened it. `window.spike` has the steps
// probe.mjs drives; nothing in the sources changes.
//   place: plain | clip | dock-top | dock-bottom | dock-left | dock-float | transformed
//   how:   today | fixed (the issue's proposal) | popover (top layer, in place) | body (moved to <body>)
//   rtl=1, items=<n> (more items), room=1 (the panel is capped at the space on the side it opens on)
// Served with PROMOTE=1 (vite.config.mts), an overlay opened over an open popover joins the top layer.
import { html } from 'lit';
import '@mintplayer/ui-core/styles/bootstrap.css';
import '@mintplayer/web-components/dock';
import '@mintplayer/web-components/priority-nav';
import { bsDropdown } from '@mintplayer/web-components/dropdown';
import { createBodyHost, openOverlay, placeBeside } from '@mintplayer/ui-core/overlay';

const query = new URLSearchParams(location.search);
const place = query.get('place') ?? 'dock-top';
const how = query.get('how') ?? 'today';
if (query.get('rtl') === '1') document.documentElement.dir = 'rtl';

// Static children: an element without a shadow root captures its children, so a Lit list straight inside one loses its place.
const MENU = html`<mp-dropdown-menu><mp-dropdown-item><button type="button">One</button></mp-dropdown-item><mp-dropdown-item><button type="button">Two</button></mp-dropdown-item><mp-dropdown-item><button type="button">Three</button></mp-dropdown-item></mp-dropdown-menu>`;
const ITEMS = ['New', 'Open', 'Save', 'Undo', 'Redo', 'Share', 'Menu', 'Export', 'Print', ...Array.from({ length: Number(query.get('items') ?? 0) }, (_, i) => `Extra ${i}`)].map((label, i) => ({ key: label, label, priority: i }));
const nav = document.createElement('mp-priority-nav') as any;
Object.assign(nav, {
  items: ITEMS,
  itemTemplateRenderer: ({ item }: any) =>
    item.label === 'Menu'
      ? html`<button type="button" class="btn btn-sm probe-menu" ${bsDropdown({}, () => MENU)}>Menu</button>`
      : html`<button type="button" class="btn btn-sm">${item.label}</button>`,
});
nav.className = 'probe-nav';

const app = document.getElementById('app')!;
if (place.startsWith('dock')) {
  const side = place.slice(5);
  const dock = document.createElement('mp-dock-manager') as any;
  const toolbars = side === 'float' ? {} : { [side]: [{ panes: ['bar'] }] };
  Object.assign(dock, {
    layout: {
      root: { kind: 'stack', panes: ['drawing'] },
      floating: side === 'float' ? [{ bounds: { left: 60, top: 60, width: 240 }, root: { kind: 'stack', panes: ['bar'] } }] : [],
      toolbars,
    },
    panes: { drawing: { title: 'Drawing', chrome: 'none', closable: false }, bar: { title: 'Bar', kind: 'toolbar' } },
    paneRenderer: ({ pane }: { pane: string }) => (pane === 'bar' ? nav : 'the drawing'),
  });
  dock.className = 'probe-dock';
  app.append(dock);
} else {
  const box = document.createElement('div');
  box.className = `probe-box ${place}`;
  box.append(nav);
  app.append(box);
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const settle = async () => {
  for (let i = 0; i < 6; i += 1) await frame();
};
const panel = () => document.querySelector<HTMLElement>('.priority-nav-overflow')!;
const more = () => nav.querySelector('button.priority-nav-more-toggle') as HTMLElement;

/** How much of `el` can be seen and pressed: the share of a grid of points over its box that hits it. */
const hit = (el: HTMLElement | null) => {
  if (!el) return -1;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return 0;
  const steps = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95];
  const points = steps.flatMap((x) => steps.map((y) => [r.left + r.width * x, r.top + r.height * y]));
  return Math.round((100 * points.filter(([x, y]) => el.contains(document.elementFromPoint(x, y))).length) / points.length);
};

function show() {
  const el = panel();
  if (how === 'today') return;
  if (how === 'body') document.body.append(el);
  if (how === 'popover') {
    el.setAttribute('popover', 'manual');
    el.showPopover();
  }
  Object.assign(el.style, { position: 'fixed', inset: 'auto', margin: '0' });
  if (query.get('room') === '1') {
    const box = nav.getBoundingClientRect();
    Object.assign(el.style, { maxHeight: `${Math.max(innerHeight - box.bottom, box.top) - 10}px`, overflowY: 'auto', boxSizing: 'border-box' });
  }
  placeBeside(nav, el, 'bottom', 2, 8, 'end');
  el.style.left = el.style.getPropertyValue('--mp-anchored-left');
  el.style.top = el.style.getPropertyValue('--mp-anchored-top');
}

(window as any).spike = {
  ready: async () => {
    while (!nav.hasAttribute('data-mp-hydrated') || !more()) await frame();
    await settle();
  },
  inMore: () => [...panel().querySelectorAll('.priority-nav-overflow-item:not(.priority-nav-overflow-hidden)')].length,
  open: async () => {
    more().click();
    await settle();
    show();
    await settle();
  },
  report: () => {
    const p = panel().getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    const rtl = document.documentElement.dir === 'rtl';
    return {
      expanded: more().getAttribute('aria-expanded'),
      hit: hit(panel()),
      // Distance from where the issue wants it: just under (or over) the nav, flush with its end.
      dx: Math.round(rtl ? p.left - n.left : p.right - n.right),
      dy: Math.round(p.top >= n.bottom - 1 ? p.top - n.bottom : p.bottom - n.top),
    };
  },
  focusMore: () => more().focus(),
  focused: () => (panel().contains(document.activeElement) ? 'panel' : nav.contains(document.activeElement) ? 'nav' : document.activeElement === document.body ? 'body' : (document.activeElement?.className ?? '')),
  nested: async () => {
    (panel().querySelector('.probe-menu') as HTMLElement | null)?.click();
    await settle();
    const dropdown = document.querySelector<HTMLElement>('[data-mp-overlay] .dropdown-menu');
    return { hit: hit(dropdown ?? null), expanded: more().getAttribute('aria-expanded') };
  },
};
Object.assign((window as any).spike, {
  /** Where the panel is, against the viewport and the nav. */
  fit: () => {
    const p = panel().getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    return { top: Math.round(p.top), bottom: Math.round(p.bottom), viewport: innerHeight, coversNav: p.top < n.bottom - 1 && p.bottom > n.top + 1, hit: hit(panel()) };
  },
  /** A modal overlay, opened from the app while the panel is open (an item with aria-haspopup=dialog keeps it open). */
  modalOpen: async () => {
    const host = createBodyHost(document, 'probe-modal', null);
    host.innerHTML = '<div style="position: fixed; inset: 0; background: #eee"><button type="button">Close</button></div>';
    panel().style.background = 'red';
    openOverlay(host, { modal: true });
    await settle();
    // Just inside the panel's corner, clear of its items.
    const p = panel().getBoundingClientRect();
    return { x: Math.round(p.left) + 6, y: Math.round(p.top) + 6 };
  },
  /** The nav gets all the room it wants while its panel is open. */
  widen: async () => {
    const box = nav.closest('.probe-box, .probe-dock') as HTMLElement;
    app.style.width = box.style.width = '1600px';
    await settle();
    const r = panel().getBoundingClientRect();
    const left = (window as any).spike.inMore();
    app.style.width = box.style.width = '';
    await settle();
    return { left, width: Math.round(r.width), height: Math.round(r.height), expanded: more().getAttribute('aria-expanded') };
  },
  /** The nav's element moves in the document, as the dock re-seats a pane's content. */
  move: async () => {
    const from = nav.parentElement!;
    const box = document.createElement('div');
    from.after(box);
    box.append(nav);
    await settle();
    return { topLayer: panel().matches(':popover-open'), expanded: more().getAttribute('aria-expanded'), shown: panel().getClientRects().length > 0 };
  },
});
(window as any).loaded = true;

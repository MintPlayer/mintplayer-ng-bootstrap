// #512 S7 and S9: the overlays and popups around the More panel, from the real Lit fronts. popups.html?scene=…&place=…
//   S9  scene: typeahead | navbar          place: plain | clip | dock-top   is its list cut off?
//   S7  scene: filter (a dropdown and a tooltip in a datatable's filter panel) | picker (a modal over an open datepicker)
//              | fade (a modal over an open More panel, closing slowly)
// Served with PROMOTE=1 the overlay stack is patched as in vite.config.mts. `window.spike` has the steps.
import { html } from 'lit';
import '@mintplayer/ui-core/styles/bootstrap.css';
import '@mintplayer/web-components/datatable';
import '@mintplayer/web-components/datepicker';
import '@mintplayer/web-components/dock';
import { bsDropdown } from '@mintplayer/web-components/dropdown';
import '@mintplayer/web-components/modal';
import '@mintplayer/web-components/navbar';
import '@mintplayer/web-components/priority-nav';
import { bsTooltip } from '@mintplayer/web-components/tooltip';
import '@mintplayer/web-components/typeahead';

const query = new URLSearchParams(location.search);
const scene = query.get('scene') ?? 'typeahead';
const place = query.get('place') ?? 'plain';
const app = document.getElementById('app')!;

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const settle = async (frames = 8) => {
  for (let i = 0; i < frames; i += 1) await frame();
};
const hit = (el: Element | null | undefined) => {
  const r = el?.getBoundingClientRect();
  if (!el || !r || r.width === 0 || r.height === 0) return 0;
  const steps = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95];
  const points = steps.flatMap((x) => steps.map((y) => [r.left + r.width * x, r.top + r.height * y]));
  return Math.round((100 * points.filter(([x, y]) => el.contains(document.elementFromPoint(x, y))).length) / points.length);
};

const inPlace = (content: HTMLElement) => {
  if (place === 'dock-top') {
    const dock = document.createElement('mp-dock-manager') as any;
    Object.assign(dock, {
      layout: { root: { kind: 'stack', panes: ['drawing'] }, floating: [], toolbars: { top: [{ panes: ['bar'] }] } },
      panes: { drawing: { title: 'Drawing', chrome: 'none', closable: false }, bar: { title: 'Bar', kind: 'toolbar' } },
      paneRenderer: ({ pane }: { pane: string }) => (pane === 'bar' ? content : 'the drawing'),
    });
    dock.className = 'probe-dock';
    app.append(dock);
    return;
  }
  const box = document.createElement('div');
  box.className = `probe-box ${place}`;
  box.append(content);
  app.append(box);
};

const MENU = html`<mp-dropdown-menu><mp-dropdown-item><button type="button">One</button></mp-dropdown-item><mp-dropdown-item><button type="button">Two</button></mp-dropdown-item></mp-dropdown-menu>`;

const scenes: Record<string, () => Promise<() => Promise<unknown>>> = {
  async typeahead() {
    const el = document.createElement('mp-typeahead') as any;
    Object.assign(el, { provider: async () => ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((text) => ({ text })), debounceMs: 0, inputLabel: 'Find' });
    el.style.width = '200px';
    inPlace(el);
    return async () => {
      const input = el.querySelector('input') as HTMLInputElement;
      input.focus();
      input.value = 'a';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle(20);
      return { list: hit(el.querySelector('[role=listbox]')), options: el.querySelectorAll('[role=option]').length };
    };
  },
  async navbar() {
    const holder = document.createElement('div');
    holder.style.width = '280px';
    holder.innerHTML =
      '<mp-navbar breakpoint="xs"><mp-navbar-nav><mp-dropdown-menu label="Products"><mp-dropdown-item><a href="#a">Widgets</a></mp-dropdown-item><mp-dropdown-item><a href="#b">Gadgets</a></mp-dropdown-item></mp-dropdown-menu></mp-navbar-nav></mp-navbar>';
    inPlace(holder);
    return async () => {
      (holder.querySelector('summary') as HTMLElement).click();
      await settle(20);
      return { list: hit(holder.querySelector('details .dropdown-menu')), open: holder.querySelector('details')!.open };
    };
  },
  async filter() {
    const table = document.createElement('mp-datatable') as any;
    Object.assign(table, {
      columns: [{ name: 'name', label: 'Name', filterable: true, filterMode: 'custom' }],
      data: [{ id: 1, name: 'Alpha' }],
      filterRenderer: () => html`<div class="probe-filter">
        <button type="button" class="probe-menu" ${bsDropdown({}, () => MENU)}>Menu</button>
        <button type="button" class="probe-tip" ${bsTooltip({ position: 'bottom' }, () => html`A long explanation`)}>Tip</button>
      </div>`,
    });
    app.append(table);
    return async () => {
      (table.querySelector('[data-dt-filter-panel="name"]') as HTMLElement).showPopover();
      await settle(20);
      const tip = table.querySelector('.probe-tip') as HTMLElement;
      tip.focus();
      await settle(30);
      const tooltip = hit(document.querySelector('[data-mp-overlay] .tooltip-inner'));
      tip.blur();
      (table.querySelector('.probe-menu') as HTMLElement).click();
      await settle(20);
      return { tooltip, dropdown: hit(document.querySelector('[data-mp-overlay] .dropdown-menu')), panelOpen: !!table.querySelector('[data-dt-filter-panel]:popover-open') };
    };
  },
  async picker() {
    const picker = document.createElement('mp-datepicker') as any;
    const modal = document.createElement('mp-modal') as any;
    modal.innerHTML = '<p style="height: 300px">In the modal</p>';
    app.append(picker, modal);
    return async () => {
      (picker.querySelector('[popover]') as HTMLElement).showPopover();
      await settle();
      [picker.querySelector('[popover]'), ...picker.querySelectorAll('[popover] *')].map((el: HTMLElement) => el.style.setProperty('background', 'rgb(255, 0, 0)', 'important'));
      modal.open = true;
      await settle(40);
      const box = picker.querySelector('[popover]').getBoundingClientRect();
      return { pixel: { x: Math.round(box.left) + 4, y: Math.round(box.top) + 4 }, pickerOpen: !!picker.querySelector(':popover-open') };
    };
  },
  async fade() {
    const nav = document.createElement('mp-priority-nav') as any;
    nav.items = ['New', 'Open', 'Save', 'Undo', 'Redo', 'Share', 'Export'].map((label, i) => ({ key: label, label, priority: i }));
    const modal = document.createElement('mp-modal') as any;
    app.append(nav, modal);
    const style = document.createElement('style');
    // Opens at once. Slowed down only once it is open: the overlay reads the duration when it starts to leave, with
    // `.show` still on it, so a rule that depends on `.show` would end the leave at once.
    const fade = (seconds: number) => `.modal, .modal-dialog, .modal-backdrop { transition-duration: ${seconds}s !important; }`;
    style.textContent = fade(0);
    document.head.append(style);
    return async () => {
      (nav.querySelector('button.priority-nav-more-toggle') as HTMLElement).click();
      await settle();
      const panel = nav.querySelector('.priority-nav-overflow') as HTMLElement;
      // Today's panel opened as the popover it will be.
      panel.setAttribute('popover', 'manual');
      panel.showPopover();
      Object.assign(panel.style, { position: 'fixed', inset: 'auto', left: '10px', top: '10px', margin: '0', background: 'rgb(255, 0, 0)', width: '100px', height: '100px' });
      modal.open = true;
      await settle(40);
      (window as any).spike.close = async () => {
        style.textContent = fade(3);
        await settle();
        modal.open = false;
        await settle(20);
        return { leaving: !!document.querySelector('[data-mp-phase="leaving"]') };
      };
      return { pixel: { x: 14, y: 14 } };
    };
  },
};

const step = await scenes[scene]();
await settle(20);
(window as any).spike = { run: step };
(window as any).loaded = true;

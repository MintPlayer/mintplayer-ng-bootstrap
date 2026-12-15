import { html } from 'lit';
import '@mintplayer/web-components/dock';
import { PANES, type Front } from './shared';

const content = (pane: string) =>
  pane === 'drawing' ? 'the drawing' : html`<div class="probe-row"><span></span><span></span><span></span><span></span></div>`;

let el: any;
export const front: Front = {
  mount(host, layout, echo, reported) {
    el = document.createElement('mp-dock-manager');
    Object.assign(el, { layout, panes: PANES, paneRenderer: ({ pane }: { pane: string }) => content(pane) });
    el.className = 'probe-dock';
    el.addEventListener('layoutchange', (event: CustomEvent) => {
      reported(event.detail);
      if (echo) el.layout = event.detail;
    });
    host.append(el);
  },
  setLayout(layout) {
    el.layout = layout;
  },
};

import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BsDockManager } from '@mintplayer/react-bootstrap/dock';
import { PANES, type Front } from './shared';

const content = (pane: string) =>
  pane === 'drawing' ? 'the drawing' : h('div', { className: 'probe-row' }, h('span'), h('span'), h('span'), h('span'));

let set: (layout: unknown) => void = () => undefined;
export const front: Front = {
  mount(host, start, echo, reported) {
    function App() {
      const [layout, setLayout] = useState<unknown>(start);
      set = setLayout;
      return h(BsDockManager as never, {
        className: 'probe-dock',
        layout,
        panes: PANES,
        onLayoutChange: (next: unknown) => {
          reported(next);
          if (echo) setLayout(next);
        },
        pane: ({ pane }: { pane: string }) => content(pane),
      });
    }
    createRoot(host).render(h(App));
  },
  setLayout(layout) {
    set(layout);
  },
};

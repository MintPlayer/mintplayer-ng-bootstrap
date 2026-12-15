import { createApp, defineComponent, h, shallowRef } from 'vue';
import { BsDockManager } from '@mintplayer/vue-bootstrap/dock';
import { PANES, type Front } from './shared';

const content = (pane: string) => (pane === 'drawing' ? 'the drawing' : h('div', { class: 'probe-row' }, [h('span'), h('span'), h('span'), h('span')]));

const layout = shallowRef<unknown>(null);
export const front: Front = {
  mount(host, start, echo, reported) {
    layout.value = start;
    const App = defineComponent({
      setup: () => () =>
        h(
          BsDockManager as never,
          {
            class: 'probe-dock',
            layout: layout.value,
            panes: PANES,
            'onUpdate:layout': (next: unknown) => {
              reported(next);
              if (echo) layout.value = next;
            },
          },
          { pane: ({ pane }: { pane: string }) => content(pane) },
        ),
    });
    createApp(App).mount(host);
  },
  setLayout(next) {
    layout.value = next;
  },
};

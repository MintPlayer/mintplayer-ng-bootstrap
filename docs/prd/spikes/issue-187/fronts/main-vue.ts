import { createApp, defineComponent, h, ref } from 'vue';
import { BsFlowSurface } from './gen/vue/flow-surface/src/generated';
import { BsFlowSvg } from './gen/vue/flow-svg/src/generated';

const query = new URLSearchParams(location.search);
const tick = ref(0);
const extra = ref(false);
Object.assign(window, { setTick: (n: number) => (tick.value = n), setExtra: () => (extra.value = true) });
createApp(
  defineComponent({
    setup: () => () =>
      query.has('svg')
        ? h(BsFlowSvg as never, { extra: extra.value })
        : h(
            BsFlowSurface as never,
            { cull: query.get('cull') !== '0', memo: query.get('memo') === '1', tick: tick.value },
            { block: ({ block }: { block: { text: string } }) => h('b', block.text) },
          ),
  }),
).mount('#app');

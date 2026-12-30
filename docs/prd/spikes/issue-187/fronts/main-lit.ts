import { html } from 'lit';
import './gen/lit/flow-surface/src/generated';
import './gen/lit/flow-svg/src/generated';

const query = new URLSearchParams(location.search);
const el = document.createElement(query.has('svg') ? 'mp-flow-svg' : 'mp-flow-surface') as any;
if (!query.has('svg')) {
  Object.assign(el, {
    cull: query.get('cull') !== '0',
    memo: query.get('memo') === '1',
    blockRenderer: ({ block }: { block: { text: string } }) => html`<b>${block.text}</b>`,
  });
}
Object.assign(window, { setTick: (n: number) => (el.tick = n), setExtra: () => (el.extra = true) });
document.getElementById('app')!.append(el);

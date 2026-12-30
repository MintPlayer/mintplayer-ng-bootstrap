import { defineCore, type CoreBag } from '@mintplayer/ui-core/component';

export interface FlowSvgInputs {
  extra: boolean;
}
export interface FlowSvgLine {
  key: string;
  bag: CoreBag;
  path: CoreBag;
  text: CoreBag;
  label: string | null;
}
export interface FlowSvgView {
  root: CoreBag;
  svg: CoreBag;
  lines: FlowSvgLine[];
}

const line = (n: number, label: string | null): FlowSvgLine => ({
  key: `l${n}`,
  bag: { class: 'line' },
  path: { d: `M 10 ${n * 30} H 200`, stroke: 'black', 'stroke-width': 4 },
  text: { x: 210, y: n * 30 },
  label,
});

export const flowSvgCore = defineCore<FlowSvgInputs, Record<never, never>, { view: FlowSvgView }>({
  state: () => ({}),
  view: ({ inputs }) => ({
    view: {
      root: { class: 'flow-svg' },
      svg: { viewBox: '0 0 300 200', width: 300, height: 200 },
      // The third line and the second label come later: nodes created on an update.
      lines: [line(1, 'yes'), line(2, inputs.extra ? 'no' : null), ...(inputs.extra ? [line(3, 'later')] : [])],
    },
  }),
});

export const flowSvgScopedStyles = '@layer mp.components { .flow-svg[data-mps=flow-svg] { display: block; } }';

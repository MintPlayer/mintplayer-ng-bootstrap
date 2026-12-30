import type { ComponentGroup } from '@mintplayer/ui-core/component';

export default {
  group: 'flow-svg',
  style: { scope: 'flow-svg' },
  components: {
    'flow-svg': {
      core: 'flowSvgCore',
      doc: 'S1: SVG partials.',
      inputs: { type: 'FlowSvgInputs', fields: { extra: { default: 'false', kind: 'boolean' } } },
    },
  },
} satisfies ComponentGroup;

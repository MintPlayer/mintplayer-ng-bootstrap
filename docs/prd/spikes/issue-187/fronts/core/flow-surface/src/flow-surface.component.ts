import type { ComponentGroup } from '@mintplayer/ui-core/component';

export default {
  group: 'flow-surface',
  style: { scope: 'flow-surface' },
  components: {
    'flow-surface': {
      core: 'flowSurfaceCore',
      doc: 'S2: the surface.',
      inputs: {
        type: 'FlowSurfaceInputs',
        fields: {
          cull: { default: 'true', kind: 'boolean' },
          memo: { default: 'false', kind: 'boolean' },
          tick: { default: '0', kind: 'number' },
        },
      },
    },
  },
} satisfies ComponentGroup;

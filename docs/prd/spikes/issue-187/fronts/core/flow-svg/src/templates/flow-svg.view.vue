<script setup lang="ts">
import FlowLine from './flow-line.view.vue';
import type { FlowSvgView } from '@spike/core/flow-svg';

defineProps<{ view: FlowSvgView }>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <svg v-bind="view.svg">
      <template v-for="l in view.lines" :key="l.key">
        <FlowLine :line="l" />
      </template>
    </svg>
  </div>
</template>

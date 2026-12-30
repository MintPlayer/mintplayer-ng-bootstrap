<script setup lang="ts">
// The whole chart, small (#187).
import type { FlowchartMinimapView } from '@mintplayer/ui-core/flowchart';

defineProps<{ view: FlowchartMinimapView }>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <svg v-bind="view.svg">
      <rect v-for="b in view.blocks" :key="b.key" v-bind="b.bag"></rect>
      <rect v-bind="view.window"></rect>
    </svg>
  </div>
</template>

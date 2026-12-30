<script setup lang="ts">
// The kinds of block to add (#187).
import type { FlowchartPaletteView } from '@mintplayer/ui-core/flowchart';

defineProps<{ view: FlowchartPaletteView }>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <button v-for="k in view.kinds" :key="k.key" v-bind="k.bag">
      <svg v-bind="k.svg"><path v-bind="k.path"></path></svg>
      <span v-bind="k.text">{{ k.label }}</span>
    </button>
  </div>
</template>

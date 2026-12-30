<script setup lang="ts">
// One connection: the line, its arrowhead and its label.
import type { FlowLineView } from '@mintplayer/ui-core/flowchart';

defineProps<{ line: FlowLineView }>();
</script>

<template>
  <g v-bind="line.bag">
    <path v-bind="line.path"></path>
    <path v-bind="line.head"></path>
    <text v-if="line.label" v-bind="line.label">{{ line.text }}</text>
  </g>
</template>

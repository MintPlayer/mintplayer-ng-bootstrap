<script setup lang="ts">
import type { FlowSvgLine } from '@spike/core/flow-svg';

defineProps<{ line: FlowSvgLine }>();
</script>

<template>
  <g v-bind="line.bag">
    <path v-bind="line.path"></path>
    <text v-if="line.label" v-bind="line.text">{{ line.label }}</text>
  </g>
</template>

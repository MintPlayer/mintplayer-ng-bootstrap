<script setup lang="ts">
import type { FlowSurfaceBlock, FlowSurfaceView } from '@spike/core/flow-surface';

defineProps<{ view: FlowSurfaceView }>();
defineSlots<{ block?: (args: { block: FlowSurfaceBlock }) => unknown }>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <div v-bind="view.scene" :style="view.sceneStyle">
      <svg v-bind="view.svg">
        <path v-for="l in view.lines" :key="l.key" v-bind="l.bag"></path>
      </svg>
      <div v-for="b in view.blocks" :key="b.key" v-bind="b.bag" :style="b.style">
        <svg v-bind="b.shape"><path v-bind="b.outline"></path></svg>
        <span v-bind="b.text"><slot name="block" :block="b.block" /></span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// The menu of the surface and of the outline, or the form for a block's size.
import type { FlowMenuView } from '@mintplayer/ui-core/flowchart';

defineProps<{ menu: FlowMenuView }>();
</script>

<template>
  <div v-bind="menu.holder">
    <div v-bind="menu.bag" :style="menu.style">
      <button v-for="i in menu.items" :key="i.key" v-bind="i.bag">
        <span>{{ i.text }}</span>
        <span v-if="i.keys" v-bind="i.keysBag">{{ i.keys }}</span>
      </button>
      <div v-if="menu.size" v-bind="menu.size.bag">
        <template v-for="f in menu.size.fields" :key="f.key">
          <label v-bind="f.label">{{ f.text }}</label>
          <input v-bind="f.input" :value.prop="f.value" />
        </template>
        <button v-bind="menu.size.done">{{ menu.size.doneText }}</button>
      </div>
    </div>
  </div>
</template>

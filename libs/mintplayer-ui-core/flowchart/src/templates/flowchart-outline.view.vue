<script setup lang="ts">
// The chart as a list (#187).
import type { FlowchartOutlineView } from '@mintplayer/ui-core/flowchart';
import FlowMenu from './flow-menu.view.vue';

defineProps<{ view: FlowchartOutlineView }>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <input v-bind="view.search" :value.prop="view.found" />
    <ul v-bind="view.list">
      <li v-for="i in view.items" :key="i.key" v-bind="i.li" :style="i.style">
        <button v-if="i.go" v-bind="i.go">
          <span>{{ i.text }}</span>
          <span v-bind="i.kind">{{ i.kindText }}</span>
        </button>
        <input v-else-if="i.rename" v-bind="i.rename" :value.prop="i.text" />
        <button v-if="i.more" v-bind="i.more"><span v-bind="view.iconBag" v-html="view.moreIcon"></span></button>
        <ul v-if="i.exitList" v-bind="i.exitList">
          <li v-for="e in i.exits" :key="e.key"><button v-bind="e.bag">{{ e.text }}</button></li>
        </ul>
      </li>
    </ul>
    <p v-if="view.empty" v-bind="view.empty">{{ view.emptyText }}</p>
    <button v-if="view.add" v-bind="view.add">{{ view.addText }}</button>
    <FlowMenu v-if="view.menu" :menu="view.menu" />
  </div>
</template>

<script setup lang="ts">
// One toolbar tray (#474 D10): its rows, from the dock's edge inwards, each a
// single line of toolbars. A partial of dock-manager.view.vue; an empty tray
// renders no rows and takes no space. A toolbar is a thumb that moves it and
// a body the core seats the toolbar's content in, as a stack's panel is.
import type { DockTrayView } from '@mintplayer/ui-core/dock';

defineProps<{ tray: DockTrayView }>();
</script>

<template>
  <div v-bind="tray.bag">
    <div v-for="r in tray.rows" :key="r.key" v-bind="r.bag">
      <div v-for="b in r.toolbars" :key="b.key" v-bind="b.bag" :style="b.style">
        <button v-bind="b.thumb"></button>
        <div v-bind="b.body"></div>
      </div>
    </div>
  </div>
</template>

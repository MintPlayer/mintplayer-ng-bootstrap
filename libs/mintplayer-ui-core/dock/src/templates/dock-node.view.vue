<script setup lang="ts">
// One node of the dock's layout tree, and its children through itself: a
// recursive partial of dock-manager.view.vue. A split composes a splitter,
// whose panels take the size and limits the panes give them (#474 D14). A
// stack is a tablist over one panel, rendered empty: the core seats the active
// pane's host in it, so the pane's content survives every relayout. A tool
// stack adds a caption bar and moves its tabs below the panel (#474 D8).
import type { DockNodeView } from '@mintplayer/ui-core/dock';

defineProps<{ node: DockNodeView }>();
</script>

<template>
  <div v-bind="node.bag">
    <mp-splitter
      v-if="node.split"
      :orientation="node.direction"
      :minPanelSize="node.minPaneSize"
      @resizeEnd="node.onResizeEnd"
      @resizing="node.onResizing"
    >
      <mp-splitter-panel v-for="c in node.children" :key="c.key" :size="c.size" :minSize="c.minSize" :maxSize="c.maxSize">
        <DockNode :node="c.node" />
      </mp-splitter-panel>
    </mp-splitter>
    <template v-if="node.stack">
      <div v-if="node.stack.caption" v-bind="node.stack.caption.bag">
        <button v-bind="node.stack.caption.title">{{ node.stack.caption.titleText }}</button>
        <button v-if="node.stack.caption.close" v-bind="node.stack.caption.close">×</button>
      </div>
      <div v-if="node.stack.tabbed" v-bind="node.stack.strip">
        <template v-for="t in node.stack.tabs" :key="t.key">
          <span v-if="t.placeholder" v-bind="t.bag" :style="t.style">{{ t.title }}</span>
          <button v-else v-bind="t.bag">{{ t.title }}</button>
        </template>
      </div>
      <div v-bind="node.stack.body">{{ node.stack.empty }}</div>
    </template>
  </div>
</template>

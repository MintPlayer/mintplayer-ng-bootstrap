<script setup lang="ts">
// One node of the dock's layout tree, and its children through itself: a
// recursive partial of dock-manager.view.vue. A split composes a splitter,
// whose panels take the size and limits the panes give them (#474 D14). A
// stack is a strip of tabs over one panel, rendered empty: the core seats the
// active pane's host in it, so the pane's content survives every relayout. The
// tablist owns the tabs by id and stands beside them, because a tab's × may not
// be inside it (#487). A tool stack adds a caption bar and moves its tabs below
// the panel (#474 D8). A document stack's maximise button ends the tab row,
// outside the strip, so it never scrolls away (#507 Q2).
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
        <button v-if="node.stack.caption.maximize" v-bind="node.stack.caption.maximize"></button>
        <button v-if="node.stack.caption.pin" v-bind="node.stack.caption.pin"></button>
        <button v-if="node.stack.caption.close" v-bind="node.stack.caption.close">×</button>
      </div>
      <div v-if="node.stack.tabbed" v-bind="node.stack.strip">
        <div v-bind="node.stack.tablist"></div>
        <template v-for="t in node.stack.tabs" :key="t.key">
          <span v-if="t.placeholder" v-bind="t.bag" :style="t.style">{{ t.title }}</span>
          <div v-else v-bind="t.item">
            <button v-bind="t.bag">{{ t.title }}</button>
            <button v-if="t.close" v-bind="t.close">×</button>
          </div>
        </template>
      </div>
      <button v-if="node.stack.maximize" v-bind="node.stack.maximize"></button>
      <div v-bind="node.stack.body">{{ node.stack.empty }}</div>
    </template>
  </div>
</template>

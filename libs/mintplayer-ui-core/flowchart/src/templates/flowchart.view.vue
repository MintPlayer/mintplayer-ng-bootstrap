<script setup lang="ts">
// The flowchart (#187): the toolbar, the way back from a sub-chart, and the surface. In it one scene that moves and scales:
// lanes, groups, one svg with every line, the blocks as HTML, and an svg for what a gesture shows, which the core writes.
import type { FlowBlock, FlowchartView } from '@mintplayer/ui-core/flowchart';
import FlowLine from './flow-line.view.vue';
import FlowMenu from './flow-menu.view.vue';

defineProps<{ view: FlowchartView }>();
defineSlots<{ block?: (args: { block: FlowBlock }) => unknown }>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <div v-if="view.toolbar" v-bind="view.toolbar">
      <div v-for="g in view.groups" :key="g.key" v-bind="g.bag">
        <button v-for="b in g.buttons" :key="b.key" v-bind="b.bag"><span v-bind="view.iconBag" v-html="b.icon"></span><span v-if="b.text">{{ b.text }}</span></button>
      </div>
    </div>
    <nav v-if="view.levels" v-bind="view.levels">
      <button v-for="c in view.crumbs" :key="c.key" v-bind="c.bag">{{ c.text }}</button>
    </nav>
    <div mp-attrs v-bind="view.surface">
      <div v-bind="view.scene" :style="view.sceneStyle">
        <div v-for="f in view.bands" :key="f.key" v-bind="f.bag" :style="f.style"><div v-bind="f.head">{{ f.label }}</div></div>
        <div v-for="f in view.frames" :key="f.key" v-bind="f.bag" :style="f.style">
          <button v-if="f.fold" v-bind="f.fold"></button>
          <div v-bind="f.head">{{ f.label }}</div>
        </div>
        <svg v-bind="view.svg">
          <FlowLine v-for="l in view.lines" :key="l.key" :line="l" />
        </svg>
        <div v-for="b in view.blocks" :key="b.key" v-bind="b.bag" :style="b.style">
          <svg v-bind="b.shape">
            <path v-bind="b.outline"></path>
            <path v-bind="b.ports"></path>
          </svg>
          <div v-bind="b.textBag" :style="b.textStyle">
            <slot v-if="b.block" name="block" :block="b.block"><span v-bind="b.words">{{ b.text }}</span></slot>
            <span v-else v-bind="b.words">{{ b.text }}</span>
          </div>
          <span v-bind="b.mark"></span>
          <span v-if="b.nested" v-bind="b.nested"></span>
        </div>
        <button v-for="a in view.adds" :key="a.key" v-bind="a.bag" :style="a.style"></button>
        <span v-for="g in view.grips" :key="g.key" v-bind="g.bag" :style="g.style"></span>
        <svg v-bind="view.overlay">
          <path v-bind="view.guides"></path>
          <path v-bind="view.draft"></path>
          <path v-bind="view.target"></path>
          <path v-bind="view.ghost"></path>
          <path v-bind="view.rubber"></path>
        </svg>
        <template v-if="view.editing">
          <textarea :key="view.editing.key" v-bind="view.editing.bag" :style="view.editing.style" :value.prop="view.editing.value"></textarea>
        </template>
      </div>
      <p v-if="view.empty" v-bind="view.empty">{{ view.emptyText }}</p>
    </div>
    <div v-if="view.notice" v-bind="view.notice">
      <span>{{ view.noticeText }}</span>
      <button v-if="view.cancel" v-bind="view.cancel">{{ view.cancelText }}</button>
    </div>
    <FlowMenu v-if="view.menu" :menu="view.menu" />
    <div v-bind="view.help">{{ view.helpText }}</div>
    <div v-bind="view.markText"></div>
    <div v-bind="view.live">{{ view.said }}</div>
  </div>
</template>

<script setup lang="ts">
// The dock manager's markup, compiled into the Angular, React, Vue and Lit
// fronts (PRD #437 D10). `view` comes from connectDock(). The root is a grid:
// the four toolbar trays around the docked area (#474 D10). The docked tree
// and every floating window render through the DockNode partial; each pane's
// content is teleported into the host element the core made for it, and the
// core seats that host in the panel (or toolbar) showing the pane.
import type { DockView } from '@mintplayer/ui-core/dock';
import DockNode from './dock-node.view.vue';
import DockTray from './dock-tray.view.vue';

defineProps<{ view: DockView }>();
defineSlots<{
  /**
   * One pane's content, by the pane name the layout uses (#474 D18): its kind,
   * whether it floats, whether it is shown, the orientation to lay it out in,
   * and whether a toolbar is shrunk in a full row.
   */
  pane?: (args: {
    pane: string;
    kind: 'document' | 'tool' | 'toolbar';
    floating: boolean;
    active: boolean;
    orientation: 'horizontal' | 'vertical';
    overflowing: boolean;
  }) => unknown;
}>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <DockTray v-for="t in view.traysBefore" :key="t.key" :tray="t" />
    <div v-bind="view.docked">
      <DockNode v-if="view.dockedNode" :node="view.dockedNode" />
    </div>
    <DockTray v-for="t in view.traysAfter" :key="t.key" :tray="t" />
    <div v-bind="view.floatingLayer">
      <div v-for="f in view.floating" :key="f.key" v-bind="f.bag" :style="f.style">
        <div v-bind="f.chrome">
          <button v-if="f.titleButton" v-bind="f.title">{{ f.titleText }}</button>
          <div v-else v-bind="f.title">{{ f.titleText }}</div>
          <button v-if="f.close" v-bind="f.close">×</button>
        </div>
        <div v-bind="f.content">
          <DockNode v-if="f.node" :node="f.node" />
          <div v-if="f.toolbar" v-bind="f.toolbar.bag" :style="f.toolbar.style">
            <button v-bind="f.toolbar.thumb"></button>
            <div v-bind="f.toolbar.body"></div>
          </div>
        </div>
        <div v-for="r in f.resizers" :key="r.key" v-bind="r.bag"></div>
      </div>
    </div>
    <div v-bind="view.edgeLayer">
      <button v-for="g in view.edgeGuides" :key="g.key" v-bind="g.bag">{{ g.glyph }}</button>
    </div>
    <div v-bind="view.intersectionLayer">
      <div v-for="h in view.intersections" :key="h.key" v-bind="h.bag" :style="h.style"></div>
    </div>
    <div v-bind="view.indicator" :style="view.indicatorStyle"></div>
    <div v-bind="view.joystick" :style="view.joystickStyle">
      <template v-for="c in view.joystickCells" :key="c.key">
        <button v-if="c.button" v-bind="c.bag">{{ c.glyph }}</button>
        <span v-else v-bind="c.bag"></span>
      </template>
    </div>
    <div v-bind="view.live">{{ view.announcement }}</div>
    <div v-bind="view.parking"></div>
    <template v-for="p in view.panes" :key="p.name">
      <teleport :to="p.host">
        <slot
          name="pane"
          :pane="p.name"
          :kind="p.kind"
          :floating="p.floating"
          :active="p.active"
          :orientation="p.orientation"
          :overflowing="p.overflowing"
        ></slot>
      </teleport>
    </template>
  </div>
</template>

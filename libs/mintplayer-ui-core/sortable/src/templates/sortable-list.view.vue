<script setup lang="ts">
// A sortable list (#483 D4): every item through the itemTemplate slot, with a handle once hydrated.
import type { SortableListView } from '@mintplayer/ui-core/sortable';

defineProps<{ view: SortableListView }>();
defineSlots<{
  itemTemplate?: (props: { item: unknown; index: number }) => unknown;
}>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <ul mp-attrs v-bind="view.list">
      <li v-for="row in view.rows" :key="row.key" v-bind="row.root">
        <button v-if="row.handle" v-bind="row.handle"><span class="sortable-grip" aria-hidden="true"></span></button>
        <div class="sortable-list-content"><slot name="itemTemplate" :item="row.item" :index="row.index">{{ row.label }}</slot></div>
      </li>
    </ul>
    <span v-if="view.help" v-bind="view.help">{{ view.helpText }}</span>
  </div>
</template>

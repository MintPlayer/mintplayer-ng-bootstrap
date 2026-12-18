<script setup lang="ts">
// The button bar (#483 D6, D7): the measure copy once hydrated, the strip of groups, "More", the
// customize-mode controls, and one body panel for the open menu or the "Add command" picker.
// Every icon renders through the iconTemplate slot, or as its text without one.
import type { ButtonBarCommand, ButtonBarView } from '@mintplayer/ui-core/button-bar';

defineProps<{ view: ButtonBarView }>();
defineSlots<{
  iconTemplate?: (props: { command: ButtonBarCommand }) => unknown;
}>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <div v-if="view.measure" v-bind="view.measure">
      <div class="button-bar-measure btn-toolbar">
        <div v-for="group in view.measureGroups" :key="group.key" v-bind="group.root">
          <span v-if="group.separator" v-bind="group.separator"></span>
          <div v-bind="group.box">
            <button v-for="button in group.buttons" :key="button.key" v-bind="button.root"><span v-if="button.iconBox" v-bind="button.iconBox"><slot name="iconTemplate" :command="button.command">{{ button.icon }}</slot></span><span v-if="button.text" v-bind="button.text">{{ button.label }}</span></button>
          </div>
        </div>
        <div class="btn-group">
          <button v-if="view.measureMore" v-bind="view.measureMore">{{ view.moreText }}</button>
        </div>
      </div>
    </div>
    <div v-bind="view.strip">
      <div v-for="group in view.groups" :key="group.key" v-bind="group.root">
        <span v-if="group.separator" v-bind="group.separator"></span>
        <div v-if="group.header" v-bind="group.header">
          <button v-if="group.headerButton" v-bind="group.headerButton">{{ group.label }}</button>
          <input v-if="group.rename" v-bind="group.rename" />
          <div v-if="group.renameError" v-bind="group.renameError.attrs">{{ group.renameError.text }}</div>
          <div v-if="group.confirm" v-bind="group.confirm.root">
            <span class="button-bar-confirm-text">{{ group.confirm.text }}</span>
            <button v-bind="group.confirm.yes">{{ view.texts.confirm }}</button>
            <button v-bind="group.confirm.no">{{ view.texts.cancel }}</button>
          </div>
        </div>
        <div v-bind="group.box">
          <template v-for="button in group.buttons" :key="button.key">
            <div v-if="button.flyout" v-bind="button.flyout.root">
              <button v-bind="button.flyout.options"></button>
              <div v-bind="button.flyout.box">
                <button v-for="item in button.flyout.buttons" :key="item.key" v-bind="item.root"><span v-if="item.iconBox" v-bind="item.iconBox"><slot name="iconTemplate" :command="item.command">{{ item.icon }}</slot></span><span v-if="item.text" v-bind="item.text">{{ item.label }}</span></button>
              </div>
              <button v-bind="button.flyout.add"><span aria-hidden="true">+</span></button>
            </div>
            <button v-else v-bind="button.root"><span v-if="button.iconBox" v-bind="button.iconBox"><slot name="iconTemplate" :command="button.command">{{ button.icon }}</slot></span><span v-if="button.text" v-bind="button.text">{{ button.label }}</span></button>
          </template>
        </div>
        <button v-if="group.add" v-bind="group.add"><span aria-hidden="true">+</span></button>
      </div>
      <div v-if="view.moreBox" v-bind="view.moreBox">
        <button v-if="view.more" v-bind="view.more">{{ view.moreText }}</button>
      </div>
      <div v-if="view.tail" class="button-bar-tail">
        <button v-if="view.tail.addGroup" v-bind="view.tail.addGroup">{{ view.texts.addGroup }}</button>
        <input v-if="view.tail.addInput" v-bind="view.tail.addInput" />
        <div v-if="view.tail.addError" v-bind="view.tail.addError.attrs">{{ view.tail.addError.text }}</div>
        <button v-if="view.tail.reset" v-bind="view.tail.reset">{{ view.texts.reset }}</button>
        <div v-if="view.tail.confirm" v-bind="view.tail.confirm.root">
          <span class="button-bar-confirm-text">{{ view.tail.confirm.text }}</span>
          <button v-bind="view.tail.confirm.yes">{{ view.texts.reset }}</button>
          <button v-bind="view.tail.confirm.no">{{ view.texts.cancel }}</button>
        </div>
        <button v-bind="view.tail.done">{{ view.texts.done }}</button>
      </div>
    </div>
    <span v-if="view.help" v-bind="view.help">{{ view.helpText }}</span>
    <teleport to="body">
      <div v-if="view.panel" v-bind="view.panel">
        <div v-if="view.menu" v-bind="view.menu">
          <div v-for="entry in view.entries" :key="entry.key" v-bind="entry.root"><span v-if="entry.icon" class="button-bar-icon me-2" aria-hidden="true"><slot name="iconTemplate" :command="entry.icon.command">{{ entry.icon.glyph }}</slot></span>{{ entry.text }}</div>
        </div>
        <div v-if="view.picker" v-bind="view.picker.root">
          <input v-bind="view.picker.input" />
          <div v-bind="view.picker.listbox">
            <div v-for="category in view.picker.categories" :key="category.key" v-bind="category.root">
              <div v-bind="category.header">{{ category.label }}</div>
              <div v-for="option in category.options" :key="option.key" v-bind="option.root"><span v-if="option.icon" class="button-bar-icon me-2" aria-hidden="true"><slot name="iconTemplate" :command="option.command">{{ option.icon }}</slot></span>{{ option.label }} <span v-if="option.note" class="button-bar-note">{{ option.note }}</span></div>
            </div>
          </div>
          <div v-if="view.picker.empty" v-bind="view.picker.empty">{{ view.picker.emptyText }}</div>
        </div>
      </div>
    </teleport>
  </div>
</template>

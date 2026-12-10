<script setup lang="ts">
// The file manager's markup, compiled into the Angular, React, Vue and Lit
// fronts (PRD #437 D10, #479, #481). `view` comes from fileManagerCore: the bags from
// connectFileManager() plus the handlers and model bindings of the composed
// breadcrumb, splitter, treeview, datatable, progress bar and popover panel (a
// refused rename's message, in a body host). The datatable's `cell` slot
// reads the core's row by `rowIndex`: the core sorts the rows itself (autoSort
// off), so the datatable's index is the index into `view.rows`. The consumer's
// `cellTemplate` renders the cells of its own column objects (`row.custom`).
import type { DatatableColumnDef } from '@mintplayer/ui-core/datatable';
import type { FileManagerTemplateView, FileSystemNode } from '@mintplayer/ui-core/file-manager';

defineProps<{ view: FileManagerTemplateView }>();
defineSlots<{ cellTemplate?: (props: { node: FileSystemNode; column: DatatableColumnDef; text: string }) => unknown }>();
</script>

<template>
  <div mp-host ref="root" v-bind="view.root">
    <div v-bind="view.live">{{ view.announcement }}</div>
    <div v-bind="view.alert">{{ view.alertText }}</div>
    <div v-bind="view.toolbar">
      <button v-for="a in view.actions" :key="a.key" v-bind="a.bag">
        <span v-if="a.icon" v-bind="view.glyph" v-html="a.icon"></span>
        <span v-else-if="a.glyph" v-bind="view.glyph">{{ a.glyph }}</span>
        {{ a.label }}
      </button>
      <span v-bind="view.spacer"></span>
      <input v-bind="view.search" />
      <div v-bind="view.viewToggle">
        <button v-bind="view.listToggle"><span v-bind="view.toggleIcon" v-html="view.listIcon"></span></button>
        <button v-bind="view.iconsToggle"><span v-bind="view.toggleIcon" v-html="view.gridIcon"></span></button>
      </div>
    </div>
    <div v-bind="view.breadcrumb">
      <button v-bind="view.foldersToggle">
        <span v-if="view.foldersIcon" v-bind="view.glyph" v-html="view.foldersIcon"></span>
        {{ view.foldersLabel }}
      </button>
      <mp-breadcrumb :label="view.breadcrumbLabel">
        <mp-breadcrumb-item v-for="c in view.crumbs" :key="c.key" :active="c.active">
          <button v-bind="c.bag">{{ c.label }}</button>
        </mp-breadcrumb-item>
      </mp-breadcrumb>
    </div>
    <div v-bind="view.splitArea">
      <mp-splitter :orientation="'horizontal'" :minPanelSize="120" :touchMode="view.touchMode" @resizeEnd="view.onSplitterResizeEnd">
        <mp-splitter-panel :initialSize="view.treeSize">
          <div v-bind="view.treePane">
            <mp-treeview
              :items="view.tree.items"
              v-model:expandedIds="view.treeExpanded"
              :selectedIds="view.tree.selected"
              :selectionMode="'single'"
              :hideBorders="true"
              :iconResolver="view.tree.icon"
              :loadChildren="view.treeLoad"
              :inputLabel="view.tree.label"
              @nodeSelect="view.onTreeSelect"
            ></mp-treeview>
          </div>
        </mp-splitter-panel>
        <mp-splitter-panel>
          <div v-bind="view.contentPane">
            <div v-bind="view.contentBody">
              <mp-datatable
                v-if="view.list"
                :columns="view.columns"
                :data="view.data"
                :rowKey="view.rowKey"
                :selectionMode="view.selectionMode"
                v-model:selectedIds="view.selection"
                v-model:sortColumns="view.sort"
                :autoSort="false"
                :cutIds="view.cutIds"
                :virtualScroll="true"
                :itemSize="40"
                :fill="true"
                :emptyMessage="view.emptyMessage"
                :inputLabel="view.listLabel"
                @rowDblClick="view.onRowDblClick"
                @rowContextMenu="view.onRowContextMenu"
              >
                <template #cell="{ column, rowIndex }">
                  <span v-if="column.name === 'name' && view.rows[rowIndex]" v-bind="view.rows[rowIndex].cell">
                    <span v-bind="view.rowIcon" v-html="view.rows[rowIndex].icon"></span>
                    <input v-if="view.rows[rowIndex].renameInput" v-bind="view.rows[rowIndex].renameInput" />
                    <a v-else-if="view.rows[rowIndex].nameLink && view.rows[rowIndex].href" v-bind="view.rows[rowIndex].nameLink" :href="view.rows[rowIndex].href">{{ view.rows[rowIndex].name }}</a>
                    <span v-else v-bind="view.rowName">{{ view.rows[rowIndex].name }}</span>
                  </span>
                  <slot
                    v-else-if="view.rows[rowIndex] && view.rows[rowIndex].custom[column.name] && $slots.cellTemplate"
                    name="cellTemplate"
                    :node="view.rows[rowIndex].node"
                    :column="column"
                    :text="view.rows[rowIndex].texts[column.name]"
                  ></slot>
                  <span v-else-if="view.rows[rowIndex]" v-bind="view.cellText">{{ view.rows[rowIndex].texts[column.name] }}</span>
                </template>
              </mp-datatable>
              <div v-else v-bind="view.grid">
                <template v-for="r in view.rows" :key="r.id">
                  <a v-if="r.href" v-bind="r.card" :href="r.href">
                    <span v-bind="view.cardIcon" v-html="r.icon"></span>
                    <span v-bind="view.cardName">{{ r.name }}</span>
                  </a>
                  <button v-else v-bind="r.card">
                    <span v-bind="view.cardIcon" v-html="r.icon"></span>
                    <span v-bind="view.cardName">{{ r.name }}</span>
                  </button>
                </template>
              </div>
            </div>
            <div v-if="view.uploadsPanel" v-bind="view.uploadsPanel.region">
              <details v-bind="view.uploadsPanel.details">
                <summary v-bind="view.uploadsPanel.summary">{{ view.uploadsPanel.summaryText }}</summary>
                <div v-bind="view.uploadsPanel.actions">
                  <button v-bind="view.uploadsPanel.dismissAll">{{ view.uploadsPanel.dismissAllLabel }}</button>
                </div>
                <ul v-bind="view.uploadsPanel.list">
                  <li v-for="u in view.uploadsPanel.items" :key="u.key" v-bind="u.item">
                    <span v-bind="view.uploadName">{{ u.name }}</span>
                    <button v-if="u.cancel" v-bind="u.cancel"><span v-bind="view.uploadActionGlyph">✕</span></button>
                    <button v-if="u.dismiss" v-bind="u.dismiss"><span v-bind="view.uploadActionGlyph">✕</span></button>
                    <div v-bind="view.uploadBar">
                      <mp-progress :indeterminate="u.indeterminate" :label="u.name">
                        <mp-progress-bar :value="u.progress" :label="u.name"></mp-progress-bar>
                      </mp-progress>
                    </div>
                    <span v-if="u.phase" v-bind="view.uploadStatus">{{ u.phase }}</span>
                    <span v-else v-bind="view.uploadStatus">{{ u.statusText }}</span>
                    <span v-if="u.error" v-bind="view.uploadError">{{ u.error }}</span>
                  </li>
                </ul>
              </details>
            </div>
            <div v-bind="view.overlay">{{ view.dropText }}</div>
          </div>
        </mp-splitter-panel>
      </mp-splitter>
    </div>
    <ul v-if="view.menu" v-bind="view.menu.list" :style="view.menu.style">
      <li v-for="i in view.menu.items" :key="i.key" v-bind="i.li">
        <button v-if="i.button" v-bind="i.button">
          <span v-if="i.icon" v-bind="view.menuIcon" v-html="i.icon"></span>
          {{ i.label }}
        </button>
      </li>
    </ul>
    <div v-if="view.dragGhost" v-bind="view.dragGhost">{{ view.dragGhostText }}</div>
    <template v-if="view.renameMessage">
      <teleport to="body">
        <mp-popover-panel
          :overlayId="view.renameMessage.id"
          :side="view.renameMessage.side"
          :phase="'shown'"
          :heading="null"
          :triggerId="null"
          :dialog="false"
          :tone="'danger'"
        >{{ view.renameMessage?.text }}</mp-popover-panel>
      </teleport>
    </template>
  </div>
</template>

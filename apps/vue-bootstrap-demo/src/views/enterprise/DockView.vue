<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import {
  BsDockManager,
  autoHideAllDockPanes,
  closeDockPane,
  dockOpenPanes,
  isDockPaneOpen,
  openDockPane,
  reconcileDockLayout,
  showDockPane,
} from '@mintplayer/vue-bootstrap/dock';
import {
  applyButtonBarChange,
  BsButtonBar,
  type ButtonBarChange,
  type ButtonBarCommand,
  type ButtonBarGroup,
  type ButtonBarMode,
} from '@mintplayer/vue-bootstrap/button-bar';
import { BsCodeSnippet } from '@mintplayer/vue-bootstrap/code-snippet';
import { BsPriorityNav, type PriorityNavItem } from '@mintplayer/vue-bootstrap/priority-nav';
import type { DockLayoutInput, DockPanesOptions } from '@mintplayer/vue-bootstrap/dock';

const INITIAL_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 2],
    children: [
      { kind: 'stack', panes: ['panel-1', 'panel-2'], activePane: 'panel-1' },
      { kind: 'stack', panes: ['panel-3'] },
    ],
  },
  floating: [],
};
const layout = ref<DockLayoutInput>(INITIAL_LAYOUT);
const dock = ref<InstanceType<typeof BsDockManager> | null>(null);
/** Which way Back and Forward lead somewhere (#487); the dock says when it changes. */
const history = ref({ back: false, forward: false });

/** Titles and kinds live beside the layout, never in it (#474). */
const panes: DockPanesOptions = {
  'panel-1': { title: 'Panel 1', closable: false },
  'panel-2': { title: 'Panel 2' },
  // A maximise button at the end of its tab strip (#507); every other stack maximises by the gestures.
  'panel-3': { title: 'Panel 3', maximizeButton: true },
};

/* ----- a CAD-like shell: trays, palettes, a locked drawing (#474) ----- */

const cadPanes: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  draw: { title: 'Draw', kind: 'tool', size: 'auto', maximizeButton: true },
  modify: { title: 'Modify', kind: 'tool', size: 'auto' },
  properties: { title: 'Properties', kind: 'tool' },
  standard: { title: 'Standard', kind: 'toolbar' },
  status: { title: 'Status bar', kind: 'toolbar', closable: false },
};

// No `sizes`: the dock fits Draw to its content once, then it resizes like any other (#493).
// Properties starts auto-hidden on the right (#494): a tab on the strip slides it out.
const cadLayout = ref<DockLayoutInput>({
  root: {
    kind: 'split',
    direction: 'horizontal',
    children: [
      { kind: 'stack', panes: ['draw'] },
      { kind: 'stack', panes: ['drawing'] },
    ],
  },
  floating: [{ bounds: { left: 420, top: 64 }, root: { kind: 'stack', panes: ['modify'] } }],
  autoHidden: [{ side: 'right', panes: ['properties'], at: [], share: 0.22 }],
  toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
});

const cadProperties = [
  { name: 'Layer', value: '0' },
  { name: 'Colour', value: 'ByLayer' },
  { name: 'Line type', value: 'Continuous' },
  { name: 'Line weight', value: '0.25 mm' },
];

/** Every palette beside the drawing goes to its strip (#494). */
function autoHideAll(): void {
  cadLayout.value = autoHideAllDockPanes(cadLayout.value, cadPanes);
}

const drawTools = [
  { name: 'Line', glyph: '╱' },
  { name: 'Rectangle', glyph: '▭' },
  { name: 'Circle', glyph: '◯' },
  { name: 'Polygon', glyph: '⬠' },
];
const modifyTools = [
  { name: 'Move', glyph: '✥' },
  { name: 'Rotate', glyph: '⟳' },
  { name: 'Mirror', glyph: '⇋' },
];
/** The Standard toolbar is a button bar: what does not fit moves into its More menu (#483 D10). */
const cadCommands: ButtonBarCommand[] = [
  { id: 'new', label: 'New', category: 'File' },
  { id: 'open', label: 'Open', category: 'File' },
  { id: 'save', label: 'Save', category: 'File' },
  { id: 'undo', label: 'Undo', category: 'Edit' },
  { id: 'redo', label: 'Redo', category: 'Edit' },
  { id: 'cut', label: 'Cut', category: 'Edit' },
  { id: 'copy', label: 'Copy', category: 'Edit' },
  { id: 'paste', label: 'Paste', category: 'Edit' },
  { id: 'zoom-in', label: 'Zoom in', category: 'View' },
  { id: 'zoom-out', label: 'Zoom out', category: 'View' },
  { id: 'zoom-fit', label: 'Zoom to fit', category: 'View' },
];

/** The Standard toolbar's preset: what Reset goes back to. */
const STANDARD_GROUPS: ButtonBarGroup[] = [
  { label: 'File', buttons: [{ command: 'new' }, { command: 'open' }, { command: 'save', priority: 1 }] },
  { label: 'Edit', buttons: [{ command: 'undo', priority: 1 }, { command: 'redo', priority: 2 }, { command: 'cut' }, { command: 'copy' }, { command: 'paste' }] },
  { label: 'View', buttons: [{ command: 'zoom-in' }, { command: 'zoom-out' }, { command: 'zoom-fit' }] },
];
// Shallow: a deep ref would hand out a proxy that never equals the preset.
const standardGroups = shallowRef<readonly ButtonBarGroup[]>(STANDARD_GROUPS);
const standardChanged = computed(() => standardGroups.value !== STANDARD_GROUPS);
const standardMode = ref<ButtonBarMode>('use');
const lastCommand = ref<string | null>(null);

/** Two layouts of one app (#511). To read: the widths the app chose. */
const READ_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 8, 1],
    children: [
      { kind: 'stack', panes: ['sheets'] },
      { kind: 'stack', panes: ['drawing'] },
      { kind: 'split', direction: 'vertical', sizes: [1, 1], children: [{ kind: 'stack', panes: ['notes'] }, { kind: 'stack', panes: ['scale'] }] },
    ],
  },
  toolbars: { top: [{ panes: ['actions'] }] },
};

/** To draw: palettes where the other panes stood. No `sizes`: the dock fits each palette to its content. */
const DRAW_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    children: [
      { kind: 'stack', panes: ['draw'] },
      { kind: 'stack', panes: ['drawing'] },
      { kind: 'split', direction: 'vertical', children: [{ kind: 'stack', panes: ['modify'] }, { kind: 'stack', panes: ['properties'] }] },
    ],
  },
  toolbars: { top: [{ panes: ['actions'] }] },
};

const taskPanes: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  sheets: { title: 'Sheets', kind: 'tool' },
  notes: { title: 'Notes', kind: 'tool' },
  scale: { title: 'Scale', kind: 'tool' },
  properties: { title: 'Properties', kind: 'tool' },
  draw: { title: 'Draw', kind: 'tool', size: 'auto' },
  modify: { title: 'Modify', kind: 'tool', size: 'auto' },
  actions: { title: 'Actions', kind: 'toolbar' },
};
const taskActions: PriorityNavItem[] = ['New', 'Open', 'Save', 'Print', 'Undo', 'Redo', 'Zoom in', 'Zoom out', 'Zoom to fit', 'Layers', 'Measure', 'Comments', 'Share', 'Export'].map((label) => ({ key: label, label }));
const drawing = ref(false);
const taskLayout = shallowRef<DockLayoutInput>(READ_LAYOUT);
const lastAction = ref<string | null>(null);

function switchTask() {
  drawing.value = !drawing.value;
  taskLayout.value = drawing.value ? DRAW_LAYOUT : READ_LAYOUT;
}

const TASK_SOURCE = `<!-- One layout per task. Where a split has no sizes, the dock fits the panes with a size to their content. -->
<BsDockManager v-model:layout="layout" :panes="panes">
  <template #pane="{ pane }">
    <BsPriorityNav v-if="pane === 'actions'" label="Actions" :items="actions">
      <template #itemTemplate="{ item }">
        <button type="button" class="btn btn-sm btn-light" @click="run(item)">{{ item.label }}</button>
      </template>
    </BsPriorityNav>
    …
  </template>
</BsDockManager>`;

function onStandardChange(change: ButtonBarChange): void {
  standardGroups.value = change.type === 'reset' ? STANDARD_GROUPS : applyButtonBarChange(standardGroups.value, change);
}

/** Opens a closed pane where it stood, or brings an open one to the front (a floating one is raised, an auto-hidden one slides out). */
function showWindow(pane: string): void {
  cadLayout.value = showDockPane(cadLayout.value, pane, cadPanes);
}

/** A layout saved by an older version of the app: it has a Layers palette, and no Modify palette yet. */
const STALE_CAD_LAYOUT = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 5],
    children: [
      { kind: 'stack', panes: ['draw', 'layers'] },
      { kind: 'stack', panes: ['drawing'] },
    ],
  },
  toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
};
const reconcileReport = ref<{ dropped: string[]; added: string[] } | null>(null);

function restoreStaleLayout(): void {
  const result = reconcileDockLayout(STALE_CAD_LAYOUT, {
    panes: Object.keys(cadPanes),
    paneOptions: cadPanes,
    place: (pane) =>
      pane === 'modify' ? { kind: 'floating', bounds: { left: 420, top: 64 } } : pane === 'properties' ? { kind: 'autoHidden', side: 'right' } : 'closed',
  });
  cadLayout.value = result.layout;
  reconcileReport.value = { dropped: result.dropped, added: result.added };
}

const SHOW_SOURCE = `import { reconcileDockLayout, showDockPane } from '@mintplayer/vue-bootstrap/dock';

// "Show Draw": open it where it stood, or bring it to the front.
layout.value = showDockPane(layout.value, 'draw', panes);

// A layout saved by an older version of the app.
const { layout: restored, dropped, added } = reconcileDockLayout(saved, {
  panes: Object.keys(panes),   // every pane the app has now
  paneOptions: panes,
  place: (pane) => pane === 'modify' ? { kind: 'floating', bounds: { left: 420, top: 64 } } : 'closed',
});`;

/** The Windows menu: one toggle per pane that can close, pressed while it is open. */
const windows = computed(() => {
  const open = new Set(dockOpenPanes(cadLayout.value));
  return ['draw', 'modify', 'properties', 'standard'].map((pane) => ({ pane, title: cadPanes[pane]?.title ?? pane, open: open.has(pane) }));
});

function toggleWindow(pane: string): void {
  const current = cadLayout.value;
  cadLayout.value = isDockPaneOpen(current, pane) ? closeDockPane(current, pane, cadPanes) : openDockPane(current, pane, cadPanes);
}

const SOURCE = `<!-- dock: a template ref; history: ref({ back: false, forward: false }) -->
<!-- aria-disabled, not disabled: a disabled button would drop the focus at the end of the way back -->
<button type="button" :aria-disabled="!history.back" @click="dock?.goBack()">Back</button>
<button type="button" :aria-disabled="!history.forward" @click="dock?.goForward()">Forward</button>

<!-- panes: { 'panel-1': { title: 'Panel 1', closable: false }, … } has no ×: the user cannot close it -->
<BsDockManager ref="dock" v-model:layout="layout" :panes="panes"
  @history-change="(ways) => (history = ways)" @pane-activated="({ pane }) => (active = pane)" @panes-closed="({ panes }) => closed(panes)">
  <template #pane="{ pane }">
    <div v-if="pane === 'panel-1'" class="p-3">…</div>
    <div v-else-if="pane === 'panel-2'" class="p-3">…</div>
    <div v-else class="p-3">…</div>
  </template>
</BsDockManager>`;

const TOOLS_SOURCE = `<!-- panes: { draw: { title: 'Draw', kind: 'tool', size: 'auto', maximizeButton: true }, (starts at its content's size; resizable; a maximise button in its caption)
            properties: { title: 'Properties', kind: 'tool' }, (beside the documents: a pin button auto-hides it)
            standard: { title: 'Standard', kind: 'toolbar' }, … } -->
<!-- layout: { …, autoHidden: [{ side: 'right', panes: ['properties'], at: [], share: 0.22 }] }: a tab on the right strip -->
<!-- every palette beside the documents to its strip: layout.value = autoHideAllDockPanes(layout.value, panes) -->
<BsDockManager v-model:layout="layout" :panes="panes">
  <!-- 'vertical' beside the drawing, 'horizontal' above or below it, or floating -->
  <template #pane="{ pane, orientation }">
    <MyPalette v-if="pane === 'draw'" :orientation="orientation" />
    <!-- a button bar moves what does not fit into its More menu -->
    <BsButtonBar v-else-if="pane === 'standard'" aria-label="Standard commands" :commands="commands" :groups="groups" :orientation="orientation" />
  </template>
</BsDockManager>

// A Windows menu: pure functions over the layout, in every framework.
layout.value = isDockPaneOpen(layout.value, pane)
  ? closeDockPane(layout.value, pane, panes)
  : openDockPane(layout.value, pane, panes); // back where it stood`;
</script>

<template>
  <div class="demo-page">
    <h1>Dock manager</h1>
    <p class="text-body-secondary">
      IDE-style dockable workspace built on splitters and tab stacks.
      Panes can be dragged between stacks, torn off into floating
      windows, and the arrangement is round-trippable as a JSON
      <code>DockLayoutSnapshot</code>.
    </p>

    <details class="mb-2">
      <summary>Keyboard shortcuts</summary>
      <ul class="mb-0">
        <li><kbd>Tab</kbd> / <kbd>Shift</kbd> + <kbd>Tab</kbd> — move focus through tab strips, splitter dividers, intersection handles, and floating-pane close buttons</li>
        <li>On a tab strip: <kbd>←</kbd> / <kbd>→</kbd> move between tabs, <kbd>Home</kbd> / <kbd>End</kbd> jump to the first / last one, <kbd>Enter</kbd> / <kbd>Space</kbd> activate the focused tab</li>
        <li><kbd>Delete</kbd> on a tab, its ×, or a middle click — close its pane. The tab you used before it comes forward, with the focus. A pane with <code>closable: false</code> stays.</li>
        <li>On a splitter divider: <kbd>←</kbd> / <kbd>→</kbd> (or <kbd>↑</kbd> / <kbd>↓</kbd> for a vertical split) resize by 10% — <kbd>Shift</kbd> makes it 1% — and <kbd>Home</kbd> / <kbd>End</kbd> drive it to its limits</li>
        <li>On an intersection handle (the glyph where two splits cross): <kbd>←</kbd> / <kbd>→</kbd> drive the vertical divider and <kbd>↑</kbd> / <kbd>↓</kbd> the horizontal one; <kbd>Home</kbd> / <kbd>End</kbd> drive the vertical one; <kbd>Shift</kbd> is again the 1% fine step</li>
        <li>On a floating pane's edge or corner handle: arrows resize along that handle's axis (10px per step, <kbd>Shift</kbd> for 1px)</li>
        <li>Floating-pane close button — <kbd>Enter</kbd> / <kbd>Space</kbd> closes the window</li>
        <li><kbd>M</kbd> on a focused tab — arm pane move mode. Only the bare key arms it; <kbd>Ctrl</kbd>/<kbd>Alt</kbd>/<kbd>⌘</kbd> + <kbd>M</kbd> is left to the browser or the app.</li>
        <li><kbd>Enter</kbd> / <kbd>Space</kbd> / <kbd>M</kbd> on a tool window's title — arm move mode for that pane; its × closes the pane.</li>
        <li>In move mode: <kbd>T</kbd> / <kbd>R</kbd> / <kbd>B</kbd> / <kbd>L</kbd> dock the pane to the top / right / bottom / left of the current stack · <kbd>Shift</kbd> with <kbd>T</kbd> / <kbd>R</kbd> / <kbd>B</kbd> / <kbd>L</kbd> docks it along that outer edge of the whole dock · <kbd>F</kbd> tears it off into a floating window · <kbd>Esc</kbd> cancels</li>
        <li>In move mode, to reach a stack other than the current one: <kbd>→</kbd> / <kbd>↓</kbd> and <kbd>←</kbd> / <kbd>↑</kbd> cycle forward and backward through every drop target — the middle (join it as a tab) and the four sides of each other stack, docked ones first, then those of the floating windows, then “float” — announcing “<em>Center</em> or <em>side</em> of <em>pane names</em>, option N of M” and outlining the target. <kbd>Enter</kbd> commits the highlighted target; it lands exactly where the equivalent mouse drop would.</li>
        <li>Move mode stays armed while focus moves around inside the dock and cancels once focus leaves it; the commit always applies to the pane that was focused when <kbd>M</kbd> was pressed. Letters typed into an <code>input</code>, <code>textarea</code>, <code>select</code> or <code>contenteditable</code> inside a pane stay text and commit nothing.</li>
        <li>Maximise: double-click a tab or a window's caption, or press <kbd>Shift+Alt+Enter</kbd> with the focus in a pane. The stack, or the window, fills the dock; the same again restores it. Panel 3's stack has a button for it at the end of its tabs.</li>
        <li>The pane menu: right-click a tab or a caption, or press <kbd>Shift+F10</kbd> (or the menu key) on it. It holds Maximize or Restore, Move, Float, Auto-hide and Close, where the pane allows them. <kbd>↑</kbd> / <kbd>↓</kbd> / <kbd>Home</kbd> / <kbd>End</kbd> move through it, <kbd>Esc</kbd> closes it.</li>
        <li>While dragging a pane or a window, four edge guides appear at the dock's edges: dropping on one docks it along that whole edge.</li>
      </ul>
    </details>

    <section>
      <h2>Basic usage</h2>
      <p>
        A document's tab has a ×. Panel 1 has <code>closable: false</code>, so it has none and stays. Back and Forward walk
        through the panes you were in, also from one stack to another.
      </p>
      <div class="dock-demo__windows" role="group" aria-label="History">
        <button type="button" :class="['btn btn-secondary', { disabled: !history.back }]" :aria-disabled="!history.back" @click="dock?.goBack()">Back</button>
        <button type="button" :class="['btn btn-secondary', { disabled: !history.forward }]" :aria-disabled="!history.forward" @click="dock?.goForward()">Forward</button>
        <button type="button" class="btn btn-secondary" @click="layout = INITIAL_LAYOUT">Reset the layout</button>
      </div>
      <BsDockManager
        ref="dock"
        v-model:layout="layout"
        class="dock-demo__basic"
        :panes="panes"
        @history-change="(ways) => (history = ways)"
      >
        <template #pane="{ pane }">
          <div v-if="pane === 'panel-1'" class="p-3"><h3>Panel 1</h3><p>Every pane is rendered by one scoped slot, switched on the pane's name.</p></div>
          <div v-else-if="pane === 'panel-2'" class="p-3"><h3>Panel 2</h3><p>Drag this tab to dock it elsewhere.</p></div>
          <div v-else-if="pane === 'panel-3'" class="p-3"><h3>Panel 3</h3><p>Press <kbd>M</kbd> on a focused tab to enter move mode.</p></div>
        </template>
      </BsDockManager>
    </section>

    <section>
      <h2>Captured layout</h2>
      <BsCodeSnippet :code="JSON.stringify(layout, null, 2)" language="json" />
    </section>

    <section>
      <h2>Source</h2>
      <BsCodeSnippet :code="SOURCE" language="html" />
    </section>

    <section>
      <h2>Tool windows and toolbars</h2>
      <p>
        A CAD-like shell. Toolbars live in trays along the edges (drag one by its dotted thumb, or out of
        every tray to float it); tool palettes get a caption and lay out in a column beside the drawing and
        in a row above or below it. The drawing cannot be moved or closed. The Windows buttons close a pane
        and reopen it where it stood; the Show buttons open it or bring it to the front.
      </p>
      <p>
        A toolbar does not scroll: its content gets the toolbar's width, and what does not fit is cut off. The Standard
        toolbar holds a button bar, so there the extra buttons move into a More menu instead, and the user can customize it.
      </p>
      <details class="mb-2">
        <summary>Keyboard shortcuts</summary>
        <ul class="mb-0">
          <li><kbd>Enter</kbd> / <kbd>Space</kbd> / <kbd>M</kbd> on a toolbar's thumb — arm toolbar move mode.</li>
          <li>In toolbar move mode: <kbd>T</kbd> / <kbd>B</kbd> / <kbd>L</kbd> / <kbd>R</kbd> moves it to the top / bottom / left / right tray · <kbd>←</kbd> / <kbd>→</kbd> along its row (<kbd>↑</kbd> / <kbd>↓</kbd> in a side tray) · the other two arrows to the next row in or out · <kbd>F</kbd> floats it · <kbd>Enter</kbd> finishes · <kbd>Esc</kbd> puts it back.</li>
          <li><kbd>Enter</kbd> / <kbd>Space</kbd> / <kbd>M</kbd> on a palette's caption title — arm pane move mode, with the keys above.</li>
          <li>Double-click a floating toolbar's caption to put it back in its tray.</li>
          <li>The Standard toolbar is a button bar: <kbd>←</kbd> / <kbd>→</kbd> between its buttons (<kbd>↑</kbd> / <kbd>↓</kbd> in a side tray), <kbd>Home</kbd> / <kbd>End</kbd> to either end, <kbd>Enter</kbd> on More opens it.</li>
          <li>Auto-hide: the pin button in a palette's caption sends the palette to the strip on its side. Only a palette beside the drawing has one.</li>
          <li>On a strip: <kbd>Tab</kbd> reaches it once, <kbd>↑</kbd> / <kbd>↓</kbd> (<kbd>←</kbd> / <kbd>→</kbd> on a top or bottom strip) and <kbd>Home</kbd> / <kbd>End</kbd> move along its tabs, <kbd>Enter</kbd> / <kbd>Space</kbd> slides the pane out and moves the focus into it, and the same keys on that tab slide it back. <kbd>Shift</kbd> + click pins the pane.</li>
          <li>In the slide-out: <kbd>Esc</kbd> slides it back and returns to its tab, and so does moving the focus or pressing outside it. Its pin button puts the palette back where it stood. On its inner edge, the arrow keys resize it (<kbd>Shift</kbd>: bigger steps), and <kbd>Home</kbd> / <kbd>End</kbd> go to its limits.</li>
          <li>Maximise: the button in Draw's caption, a double-click on a palette's caption or on Modify's window, <kbd>Shift+Alt+Enter</kbd>, or the pane menu (right-click, <kbd>Shift+F10</kbd>). A maximised palette fills the space beside the strips; a maximised window covers the strips too, never the toolbars. Drag a maximised window's caption to restore it under the pointer.</li>
        </ul>
      </details>
      <div class="dock-demo__windows" role="group" aria-label="Windows">
        <button
          v-for="w in windows"
          :key="w.pane"
          type="button"
          class="btn btn-secondary"
          :aria-pressed="w.open"
          @click="toggleWindow(w.pane)"
        >{{ w.title }}</button>
      </div>
      <div class="dock-demo__windows" role="group" aria-label="Show">
        <button v-for="w in windows" :key="w.pane" type="button" class="btn btn-secondary" @click="showWindow(w.pane)">Show {{ w.title }}</button>
        <button
          type="button"
          class="btn btn-secondary"
          :aria-pressed="standardMode === 'customize'"
          @click="standardMode = standardMode === 'customize' ? 'use' : 'customize'"
        >Customize the Standard toolbar</button>
        <button type="button" class="btn btn-secondary" @click="restoreStaleLayout">Restore a stale layout</button>
        <button type="button" class="btn btn-secondary" @click="autoHideAll">Auto-hide palettes</button>
      </div>
      <p v-if="reconcileReport" class="small" data-testid="reconcile-report">
        Dropped: {{ reconcileReport.dropped.join(', ') || 'none' }} · Added: {{ reconcileReport.added.join(', ') || 'none' }}
      </p>
      <p v-if="lastCommand" class="small" data-testid="last-command">Last command: {{ lastCommand }}</p>
      <BsDockManager v-model:layout="cadLayout" :panes="cadPanes" aria-label="Drawing workspace" class="dock-demo__cad">
        <template #pane="{ pane, orientation }">
          <div v-if="pane === 'drawing'" class="cad-drawing" role="img" aria-label="Drawing canvas"></div>
          <div
            v-else-if="pane === 'draw' || pane === 'modify'"
            :class="['cad-palette', { 'cad-palette--vertical': orientation === 'vertical' }]"
            role="group"
            :aria-label="pane === 'draw' ? 'Draw tools' : 'Modify tools'"
          >
            <button
              v-for="tool in pane === 'draw' ? drawTools : modifyTools"
              :key="tool.name"
              type="button"
              class="cad-tool"
              :aria-label="tool.name"
              :title="tool.name"
            >{{ tool.glyph }}</button>
          </div>
          <dl v-else-if="pane === 'properties'" class="cad-properties">
            <template v-for="property in cadProperties" :key="property.name">
              <dt>{{ property.name }}</dt>
              <dd>{{ property.value }}</dd>
            </template>
          </dl>
          <BsButtonBar
            v-else-if="pane === 'standard'"
            v-model:mode="standardMode"
            aria-label="Standard commands"
            display="text"
            variant="light"
            :commands="cadCommands"
            :groups="standardGroups"
            :changed="standardChanged"
            :orientation="orientation"
            @button-click="(click) => (lastCommand = click.command.label)"
            @customize-change="onStandardChange"
          />
          <div v-else-if="pane === 'status'" :class="['cad-status', { 'cad-status--vertical': orientation === 'vertical' }]">Ready · Snap: on · Grid: 10 mm</div>
        </template>
      </BsDockManager>
      <BsCodeSnippet :code="TOOLS_SOURCE" language="html" />
    </section>

    <section>
      <h2>A layout that replaces another</h2>
      <p>
        An app can have a layout per task, and swap it while the dock is on screen. Here the panes to read by have the widths
        the app chose, and the palettes to draw with take their place without <code>sizes</code>: each is fitted to its own
        content, whatever stood there before. Modify stands in a split inside another, where the pane before it was narrow, and
        its tools wrap: one row where the column is wide enough.
      </p>
      <p>
        The toolbar holds a priority nav. What does not fit moves into More, and its panel opens over the dock, where neither
        the toolbar nor the dock cuts it off. Drag the toolbar to the bottom edge: the panel opens upwards.
      </p>
      <div class="dock-demo__windows" role="group" aria-label="Task">
        <button type="button" class="btn btn-secondary" @click="switchTask">{{ drawing ? 'Switch to reading' : 'Switch to drawing' }}</button>
      </div>
      <p v-if="lastAction" class="small" data-testid="last-action">Last action: {{ lastAction }}</p>
      <BsDockManager v-model:layout="taskLayout" class="dock-demo__task" aria-label="Task workspace" :panes="taskPanes">
        <template #pane="{ pane, orientation }">
          <div v-if="pane === 'drawing'" class="cad-drawing" role="img" aria-label="Drawing canvas"></div>
          <div
            v-else-if="pane === 'draw' || pane === 'modify'"
            :class="['cad-palette', { 'cad-palette--vertical': pane === 'draw' && orientation === 'vertical' }]"
            role="group"
            :aria-label="pane === 'draw' ? 'Draw tools' : 'Modify tools'"
          >
            <button
              v-for="tool in pane === 'draw' ? drawTools : modifyTools"
              :key="tool.name"
              type="button"
              class="cad-tool"
              :aria-label="tool.name"
              :title="tool.name"
            >{{ tool.glyph }}</button>
          </div>
          <dl v-else-if="pane === 'properties'" class="cad-properties">
            <template v-for="property in cadProperties" :key="property.name">
              <dt>{{ property.name }}</dt>
              <dd>{{ property.value }}</dd>
            </template>
          </dl>
          <p v-else-if="pane === 'sheets'" class="p-2 mb-0 small">Plan, cut, roof</p>
          <p v-else-if="pane === 'scale'" class="p-2 mb-0 small">1 : 50</p>
          <p v-else-if="pane === 'notes'" class="p-2 mb-0 small">Check the north wall.</p>
          <BsPriorityNav v-else-if="pane === 'actions'" label="Actions" :items="taskActions">
            <template #itemTemplate="{ item }">
              <button type="button" class="btn btn-sm btn-light" @click="lastAction = item.label ?? null">{{ item.label }}</button>
            </template>
          </BsPriorityNav>
        </template>
      </BsDockManager>
      <BsCodeSnippet :code="TASK_SOURCE" language="html" />
    </section>

    <section>
      <h2>Show a pane, restore a stale layout</h2>
      <p>
        <code>showDockPane</code> opens a closed pane where it stood, or brings an open one to the front. An auto-hidden
        one slides out, and stays auto-hidden.
        <code>reconcileDockLayout</code> takes a layout an older version of the app saved: panes the app no longer has
        are dropped, and new ones are placed (or recorded as closed).
      </p>
      <BsCodeSnippet :code="SHOW_SOURCE" language="ts" />
    </section>
  </div>
</template>

<style scoped>
.dock-demo__basic {
  height: 30rem;
}

/* The "Tool windows and toolbars" section (#474): a CAD-like shell. */

.dock-demo__windows {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.dock-demo__windows button[aria-pressed='false'] {
  opacity: 0.65;
}

.dock-demo__cad {
  height: 28rem;
  border: 1px solid var(--bs-border-color-translucent);
  border-radius: 0.5rem;
  overflow: hidden;
}

/* Two layouts in one dock (#511), narrow enough that its toolbar has a More (#512). */
.dock-demo__task {
  width: min(100%, 36rem);
  height: 24rem;
  border: 1px solid var(--bs-border-color-translucent);
  border-radius: 0.5rem;
  overflow: hidden;
}

.cad-drawing {
  min-width: 12rem;
  min-height: 8rem;
  height: 100%;
  background-color: var(--bs-body-bg);
  background-image:
    linear-gradient(var(--bs-border-color-translucent) 1px, transparent 1px),
    linear-gradient(90deg, var(--bs-border-color-translucent) 1px, transparent 1px);
  background-size: 1.25rem 1.25rem;
}

.cad-palette {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding: 0.25rem;
}

.cad-palette--vertical {
  flex-direction: column;
  flex-wrap: nowrap;
}

.cad-tool {
  appearance: none;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 1px solid var(--bs-border-color);
  border-radius: 0.25rem;
  background: var(--bs-body-bg);
  color: var(--bs-body-color);
  font: inherit;
  line-height: 1;
  cursor: pointer;
}

.cad-tool:hover {
  background: var(--bs-secondary-bg);
}

.cad-tool:focus-visible {
  outline: 2px solid var(--bs-primary);
  outline-offset: 1px;
}

/* The Properties palette: names and values in two columns. */
.cad-properties {
  display: grid;
  grid-template-columns: max-content 1fr;
  /* the pane is taller than the list: keep the rows at the top instead of spreading them */
  align-content: start;
  gap: 0.25rem 0.75rem;
  margin: 0;
  padding: 0.5rem;
  font-size: 0.875rem;
}

.cad-properties dt {
  font-weight: 500;
}

.cad-properties dd {
  margin: 0;
}

.cad-status {
  padding: 0.125rem 0.5rem;
  font-size: 0.875rem;
  color: var(--bs-secondary-color);
  white-space: nowrap;
}

/* In a side tray the status line runs top to bottom. */
.cad-status--vertical {
  writing-mode: vertical-rl;
  padding: 0.5rem 0.125rem;
}
</style>

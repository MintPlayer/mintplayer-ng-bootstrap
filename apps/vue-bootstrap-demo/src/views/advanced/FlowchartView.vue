<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import { BsCodeSnippet } from '@mintplayer/vue-bootstrap/code-snippet';
import { BsFlowchart, BsFlowchartMinimap, BsFlowchartOutline, BsFlowchartPalette, FlowEditor, type FlowChart } from '@mintplayer/vue-bootstrap/flowchart';
import { downloadFlowChart, printFlowChart, toPng, toSvg } from '@mintplayer/ui-core/flowchart-export';
import { layeredLayout } from '@mintplayer/ui-core/flowchart-layout';
import { parseMermaid, toMermaid } from '@mintplayer/ui-core/flowchart-mermaid';
import { BLINK, detailOf, FAN, PIN_KINDS } from './flowchart.data';

// Plain constants: a `ref` would make a proxy of an editor.
const editor = new FlowEditor({ chart: FAN, layout: layeredLayout });
const running = ref(false);
const program = new FlowEditor({ chart: BLINK, kinds: PIN_KINDS, layout: layeredLayout, canChange: () => !running.value || 'Stop the program first.' });

const chart = shallowRef<FlowChart | null>(FAN);
const viewOnly = ref(true);
const mermaid = ref('');
const notes = ref<readonly string[]>([]);

function write(): void {
  mermaid.value = toMermaid(editor.chart);
  notes.value = [];
}
function read(): void {
  const result = parseMermaid(mermaid.value);
  notes.value = result.notes.map((n) => `Line ${n.line}: ${n.text}`);
  if (!result.chart) return;
  editor.replace(result.chart, { arrange: true });
  editor.fit();
}
const svg = () => downloadFlowChart(toSvg(editor), 'flowchart.svg');
const png = async () => downloadFlowChart(await toPng(editor), 'flowchart.png');
const print = () => void printFlowChart(editor, { title: 'Flowchart' });

let timer: ReturnType<typeof setInterval> | undefined;
/** Marks go straight to the blocks: no edit, no undo step and no render. */
function run(): void {
  running.value = !running.value;
  clearInterval(timer);
  if (!running.value) return program.mark({ active: [] });
  let at = 0;
  const step = () => program.mark({ active: [BLINK.blocks[at++ % BLINK.blocks.length].id] });
  step();
  timer = setInterval(step, 800);
}
onBeforeUnmount(() => clearInterval(timer));

const SOURCE = `<!-- All it takes: a chart, two-way. Give it a height. -->
<BsFlowchart v-model:chart="chart" aria-label="Fan" />

<!-- With a palette, a minimap and an outline: one editor for all. -->
<BsFlowchartPalette :editor="editor" />
<BsFlowchart :editor="editor" aria-label="Fan" />
<BsFlowchartMinimap :editor="editor" />
<BsFlowchartOutline :editor="editor" />`;
const TS_SOURCE = `// A plain constant: a ref would make a proxy of it.
const editor = new FlowEditor({
  chart: saved,
  layout: layeredLayout, // from @mintplayer/ui-core/flowchart-layout; gives a Reflow button
  canConnect: (from, to) => from.block.kind !== 'terminator' || 'Nothing comes after the end.',
});`;
const MARKS_SOURCE = `<BsFlowchart :editor="program" aria-label="Blink">
  <template #block="{ block }">{{ block.text }} <small>{{ block.data.detail }}</small></template>
</BsFlowchart>`;
const MARKS_TS_SOURCE = `program.mark({ active: ['long'], errors: { high: 'Pin 13 is in use.' } });`;
</script>

<template>
  <div class="container py-4">
    <h1 class="text-center">Flowchart</h1>
    <p class="lead">Draw, connect and type, with a mouse, with taps alone, or with the keyboard. The chart is plain JSON; the outline beside it does everything the drawing does, for a screen reader.</p>

    <details class="mb-3">
      <summary>Keyboard and touch</summary>
      <ul class="mb-2">
        <li><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>: the nearest block in that direction</li>
        <li><kbd>Alt</kbd>+arrow: move the selected blocks, or a selected bend; with <kbd>Shift</kbd> five steps at once</li>
        <li><kbd>Shift</kbd>+arrow: add the next block to the selection</li>
        <li><kbd>Space</kbd>: add the block to the selection, or take it out</li>
        <li><kbd>Enter</kbd> or <kbd>F2</kbd>: type the text (or unfold a group)</li>
        <li><kbd>+</kbd>: add a block after this one, connected</li>
        <li><kbd>C</kbd>: connect: arrows choose the other block, <kbd>Enter</kbd> connects, <kbd>Escape</kbd> stops</li>
        <li><kbd>N</kbd> / <kbd>P</kbd>: along the connections, to the next or the previous block</li>
        <li><kbd>Shift</kbd>+<kbd>F10</kbd> or the menu key: everything that can be done here</li>
        <li><kbd>Delete</kbd>: delete</li>
        <li><kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd>: undo, redo</li>
        <li><kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>X</kbd> / <kbd>V</kbd> / <kbd>D</kbd>: copy, cut, paste, duplicate</li>
        <li><kbd>Ctrl</kbd>+<kbd>+</kbd> / <kbd>−</kbd> / <kbd>0</kbd>: zoom in, zoom out, show everything; <kbd>Ctrl</kbd>+arrow moves the view</li>
      </ul>
      <p class="mb-0">With a finger: tap a block to select it and tap <strong>+</strong> to add the next one; tap a kind in the palette and then a place; drag a selected block to move it, or anywhere else to pan; pinch to zoom; hold for the menu.</p>
    </details>

    <section class="mb-5">
      <h2>An editor</h2>
      <div class="flowchart-demo mb-2" data-testid="editor">
        <div class="flowchart-demo__side"><BsFlowchartPalette :editor="editor" /></div>
        <BsFlowchart :editor="editor" aria-label="Fan" />
        <div class="flowchart-demo__side">
          <BsFlowchartMinimap :editor="editor" />
          <BsFlowchartOutline :editor="editor" />
        </div>
      </div>
      <p class="d-flex gap-2 align-items-center">
        Export:
        <button type="button" class="btn btn-outline-secondary btn-sm" @click="svg">SVG</button>
        <button type="button" class="btn btn-outline-secondary btn-sm" @click="png">PNG</button>
        <button type="button" class="btn btn-outline-secondary btn-sm" @click="print">Print</button>
      </p>
      <BsCodeSnippet :code="SOURCE" language="html" />
      <BsCodeSnippet :code="TS_SOURCE" language="ts" />
    </section>

    <section class="mb-5">
      <h2>Mermaid, in and out</h2>
      <label class="d-block mb-2">
        Mermaid text
        <textarea v-model="mermaid" class="d-block w-100 font-monospace" rows="8" data-testid="mermaid"></textarea>
      </label>
      <p class="d-flex gap-2">
        <button type="button" class="btn btn-outline-primary btn-sm" @click="write">Write the chart above</button>
        <button type="button" class="btn btn-outline-primary btn-sm" @click="read">Read into the chart above</button>
      </p>
      <ul v-if="notes.length" data-testid="notes">
        <li v-for="note in notes" :key="note">{{ note }}</li>
      </ul>
    </section>

    <section class="mb-5">
      <h2>A program that runs</h2>
      <p>
        The blocks are kinds of the app's own, drawn by a scoped slot. While it runs, the active block is marked, and changes are
        refused with a reason.
      </p>
      <p><button type="button" class="btn btn-primary btn-sm" @click="run">{{ running ? 'Stop' : 'Run' }}</button></p>
      <div class="flowchart-demo__small mb-2" data-testid="program">
        <BsFlowchart :editor="program" aria-label="Blink">
          <template #block="{ block }"><span>{{ block.text }} <small class="flowchart-demo__detail">{{ detailOf(block.data) }}</small></span></template>
        </BsFlowchart>
      </div>
      <BsCodeSnippet :code="MARKS_SOURCE" language="html" />
      <BsCodeSnippet :code="MARKS_TS_SOURCE" language="ts" />
    </section>

    <section>
      <h2>View only</h2>
      <p><label><input v-model="viewOnly" type="checkbox" /> View only</label></p>
      <div class="flowchart-demo__small" data-testid="view-only">
        <BsFlowchart v-model:chart="chart" :layout="layeredLayout" :view-only="viewOnly" aria-label="Fan, to look at" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.flowchart-demo {
  display: grid;
  grid-template-columns: 11rem minmax(0, 1fr) 17rem;
  gap: 0.75rem;
  height: 40rem;
}

.flowchart-demo__side {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-height: 0;
  overflow: auto;
}

.flowchart-demo__small {
  height: 28rem;
}

.flowchart-demo__detail {
  display: block;
  font-size: 0.75rem;
}

@media (max-width: 62rem) {
  .flowchart-demo {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 9rem 30rem auto;
    height: auto;
  }
}
</style>

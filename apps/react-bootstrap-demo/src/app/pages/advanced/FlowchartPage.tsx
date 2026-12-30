import { useEffect, useRef, useState } from 'react';
import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
import { BsFlowchart, BsFlowchartMinimap, BsFlowchartOutline, BsFlowchartPalette, FlowEditor, type FlowChart } from '@mintplayer/react-bootstrap/flowchart';
import { downloadFlowChart, printFlowChart, toPng, toSvg } from '@mintplayer/ui-core/flowchart-export';
import { layeredLayout } from '@mintplayer/ui-core/flowchart-layout';
import { parseMermaid, toMermaid } from '@mintplayer/ui-core/flowchart-mermaid';
import { BLINK, detailOf, FAN, PIN_KINDS } from './flowchart.data';
import './FlowchartPage.css';

const SOURCE = `// All it takes: a chart, two-way. Give it a height.
<BsFlowchart chart={chart} onChartChange={setChart} aria-label="Fan" />

// With a palette, a minimap and an outline: one editor for all.
const [editor] = useState(() => new FlowEditor({
  chart: saved,
  layout: layeredLayout, // from @mintplayer/ui-core/flowchart-layout; gives a Reflow button
  canConnect: (from, to) => from.block.kind !== 'terminator' || 'Nothing comes after the end.',
}));

<BsFlowchartPalette editor={editor} />
<BsFlowchart editor={editor} aria-label="Fan" />
<BsFlowchartMinimap editor={editor} />
<BsFlowchartOutline editor={editor} />`;

const MARKS_SOURCE = `<BsFlowchart editor={program} aria-label="Blink"
  block={({ block }) => <span>{block.text} <small>{block.data.detail}</small></span>} />

program.mark({ active: ['long'], errors: { high: 'Pin 13 is in use.' } });`;

export function FlowchartPage() {
  const [editor] = useState(() => new FlowEditor({ chart: FAN, layout: layeredLayout }));
  const [mermaid, setMermaid] = useState('');
  const [notes, setNotes] = useState<readonly string[]>([]);
  const [chart, setChart] = useState<FlowChart | null>(FAN);
  const [viewOnly, setViewOnly] = useState(true);

  const [running, setRunning] = useState(false);
  const isRunning = useRef(false);
  const [program] = useState(() => new FlowEditor({ chart: BLINK, kinds: PIN_KINDS, layout: layeredLayout, canChange: () => !isRunning.current || 'Stop the program first.' }));
  // Marks go straight to the blocks: no edit, no undo step and no render.
  useEffect(() => {
    isRunning.current = running;
    if (!running) return;
    let at = 0;
    const step = () => program.mark({ active: [BLINK.blocks[at++ % BLINK.blocks.length].id] });
    step();
    const timer = setInterval(step, 800);
    return () => {
      clearInterval(timer);
      program.mark({ active: [] });
    };
  }, [running, program]);

  const read = () => {
    const result = parseMermaid(mermaid);
    setNotes(result.notes.map((n) => `Line ${n.line}: ${n.text}`));
    if (!result.chart) return;
    editor.replace(result.chart, { arrange: true });
    editor.fit();
  };

  return (
    <div className="container py-4">
      <h1 className="text-center">Flowchart</h1>
      <p className="lead">Draw, connect and type, with a mouse, with taps alone, or with the keyboard. The chart is plain JSON; the outline beside it does everything the drawing does, for a screen reader.</p>

      <details className="mb-3">
        <summary>Keyboard and touch</summary>
        <ul className="mb-2">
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
        <p className="mb-0">With a finger: tap a block to select it and tap <strong>+</strong> to add the next one; tap a kind in the palette and then a place; drag a selected block to move it, or anywhere else to pan; pinch to zoom; hold for the menu.</p>
      </details>

      <section className="mb-5">
        <h2>An editor</h2>
        <div className="flowchart-demo mb-2" data-testid="editor">
          <div className="flowchart-demo__side"><BsFlowchartPalette editor={editor} /></div>
          <BsFlowchart editor={editor} aria-label="Fan" />
          <div className="flowchart-demo__side">
            <BsFlowchartMinimap editor={editor} />
            <BsFlowchartOutline editor={editor} />
          </div>
        </div>
        <p className="d-flex gap-2 align-items-center">
          Export:
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => downloadFlowChart(toSvg(editor), 'flowchart.svg')}>SVG</button>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={async () => downloadFlowChart(await toPng(editor), 'flowchart.png')}>PNG</button>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => void printFlowChart(editor, { title: 'Flowchart' })}>Print</button>
        </p>
        <BsCodeSnippet code={SOURCE} language="tsx" />
      </section>

      <section className="mb-5">
        <h2>Mermaid, in and out</h2>
        <label className="d-block mb-2">
          Mermaid text
          <textarea className="d-block w-100 font-monospace" rows={8} data-testid="mermaid" value={mermaid} onChange={(event) => setMermaid(event.target.value)} />
        </label>
        <p className="d-flex gap-2">
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => { setMermaid(toMermaid(editor.chart)); setNotes([]); }}>Write the chart above</button>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={read}>Read into the chart above</button>
        </p>
        {notes.length > 0 && <ul data-testid="notes">{notes.map((note) => <li key={note}>{note}</li>)}</ul>}
      </section>

      <section className="mb-5">
        <h2>A program that runs</h2>
        <p>
          The blocks are kinds of the app's own, drawn by a render prop. While it runs, the active block is marked, and changes
          are refused with a reason.
        </p>
        <p><button type="button" className="btn btn-primary btn-sm" onClick={() => setRunning((r) => !r)}>{running ? 'Stop' : 'Run'}</button></p>
        <div className="flowchart-demo__small mb-2" data-testid="program">
          <BsFlowchart
            editor={program}
            aria-label="Blink"
            block={({ block }) => <span>{block.text} <small className="flowchart-demo__detail">{detailOf(block.data)}</small></span>}
          />
        </div>
        <BsCodeSnippet code={MARKS_SOURCE} language="tsx" />
      </section>

      <section>
        <h2>View only</h2>
        <p><label><input type="checkbox" checked={viewOnly} onChange={(event) => setViewOnly(event.target.checked)} /> View only</label></p>
        <div className="flowchart-demo__small" data-testid="view-only">
          <BsFlowchart chart={chart} onChartChange={setChart} layout={layeredLayout} viewOnly={viewOnly} aria-label="Fan, to look at" />
        </div>
      </section>
    </div>
  );
}

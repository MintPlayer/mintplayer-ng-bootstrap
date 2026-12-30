import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { BsCodeSnippetComponent } from '@mintplayer/ng-bootstrap/code-snippet';
import {
  BsFlowchartBlockDirective,
  BsFlowchartComponent,
  BsFlowchartMinimapComponent,
  BsFlowchartOutlineComponent,
  BsFlowchartPaletteComponent,
  FlowEditor,
  type FlowChart,
} from '@mintplayer/ng-bootstrap/flowchart';
import { downloadFlowChart, printFlowChart, toPng, toSvg } from '@mintplayer/ui-core/flowchart-export';
import { layeredLayout } from '@mintplayer/ui-core/flowchart-layout';
import { parseMermaid, toMermaid } from '@mintplayer/ui-core/flowchart-mermaid';
import { dedent } from 'ts-dedent';
import { BLINK, detailOf, FAN, PIN_KINDS } from './flowchart.data';

@Component({
  selector: 'demo-flowchart',
  templateUrl: './flowchart.component.html',
  styleUrls: ['./flowchart.component.scss'],
  imports: [
    BsCodeSnippetComponent,
    BsFlowchartBlockDirective,
    BsFlowchartComponent,
    BsFlowchartMinimapComponent,
    BsFlowchartOutlineComponent,
    BsFlowchartPaletteComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlowchartComponent {
  protected readonly editor = new FlowEditor({ chart: FAN, layout: layeredLayout });
  protected readonly mermaid = signal('');
  protected readonly notes = signal<readonly string[]>([]);

  protected readonly program = new FlowEditor({
    chart: BLINK,
    kinds: PIN_KINDS,
    layout: layeredLayout,
    canChange: () => !this.running() || 'Stop the program first.',
  });
  protected readonly running = signal(false);
  protected readonly detailOf = detailOf;
  private timer: ReturnType<typeof setInterval> | undefined;

  protected readonly chart = signal<FlowChart | null>(FAN);
  protected readonly viewOnly = signal(true);
  protected readonly layout = layeredLayout;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected toMermaid(): void {
    this.mermaid.set(toMermaid(this.editor.chart));
    this.notes.set([]);
  }

  protected fromMermaid(): void {
    const { chart, notes } = parseMermaid(this.mermaid());
    this.notes.set(notes.map((n) => `Line ${n.line}: ${n.text}`));
    if (!chart) return;
    this.editor.replace(chart, { arrange: true });
    this.editor.fit();
  }

  protected svg(): void {
    downloadFlowChart(toSvg(this.editor), 'flowchart.svg');
  }
  protected async png(): Promise<void> {
    downloadFlowChart(await toPng(this.editor), 'flowchart.png');
  }
  protected print(): void {
    void printFlowChart(this.editor, { title: 'Flowchart' });
  }

  /** Marks go straight to the blocks: no edit, no undo step and no render. */
  protected run(): void {
    this.running.update((r) => !r);
    clearInterval(this.timer);
    if (!this.running()) return this.program.mark({ active: [] });
    let at = 0;
    const step = () => this.program.mark({ active: [BLINK.blocks[at++ % BLINK.blocks.length].id] });
    step();
    this.timer = setInterval(step, 800);
  }

  protected readonly snippetHtml = dedent`
    <!-- All it takes: a chart, two-way. Give it a height. -->
    <bs-flowchart [(chart)]="chart" aria-label="Fan" />

    <!-- With a palette, a minimap and an outline: one editor for all. -->
    <bs-flowchart-palette [editor]="editor" />
    <bs-flowchart [editor]="editor" aria-label="Fan" />
    <bs-flowchart-minimap [editor]="editor" />
    <bs-flowchart-outline [editor]="editor" />
  `;
  protected readonly snippetTs = dedent`
    readonly editor = new FlowEditor({
      chart: saved,
      layout: layeredLayout, // from @mintplayer/ui-core/flowchart-layout; gives a Reflow button
      canConnect: (from, to) => from.block.kind !== 'terminator' || 'Nothing comes after the end.',
    });
  `;
  protected readonly snippetMarksHtml = dedent`
    <bs-flowchart [editor]="program" aria-label="Blink">
      <span *bsFlowchartBlock="let block = block">{{ block.text }} <small>{{ block.data.detail }}</small></span>
    </bs-flowchart>
  `;
  protected readonly snippetMarksTs = dedent`
    program.mark({ active: ['long'], errors: { high: 'Pin 13 is in use.' } });
  `;
}

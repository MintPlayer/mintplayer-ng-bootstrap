import { defineCore } from '@mintplayer/ui-core/component';
import type { Area } from '@mintplayer/ui-core/pan-zoom';
import { FlowEditor, type FlowEditorOptions, type FlowLayout, type FlowSelection, type FlowState } from './editor';
import type { FlowMenuState } from './menu';
import type { FlowMessages } from './messages';
import { FlowSurface, type FlowchartApi } from './surface';
import type { FlowChart, FlowEdit, FlowKind } from './types';
import { flowchartView, type FlowchartView } from './view';

/**
 * The flowchart (PRD #187): blocks and connections that are drawn, moved, connected and typed in, with the pointer, by
 * taps alone, and with the keyboard.
 *
 *   <div class="flowchart">                         (the host in Angular and Lit)
 *     toolbar · levels · notice
 *     <div class="flow-surface" role=application>   pans and zooms the scene
 *       <div class="flow-scene">                    lanes, groups, one <svg> with all lines, the blocks as HTML
 *     the live region · the menu
 *
 * No-JS: tier 2. The server renders the whole chart, readable, in a surface that scrolls; it can't be changed until hydrated.
 */
export interface FlowchartInputs {
  /** Two-way. Without an `editor` the component makes one round it. */
  chart: FlowChart | null;
  /** The app's own editor: then the inputs from `chart` to `messages` are not used. */
  editor: FlowEditor | null;
  kinds: readonly FlowKind[] | null;
  layout: FlowLayout | null;
  viewOnly: boolean;
  messages: Partial<FlowMessages>;
  /** `focus`: a plain wheel scrolls the page until the chart has the focus. `always`: it moves the chart. */
  wheel: 'focus' | 'always';
  /** The toolbar. */
  controls: boolean;
}

export interface FlowchartState {
  readonly editor: FlowEditor;
  readonly chart: FlowChart | null;
  readonly snapshot: FlowState;
  readonly said: string;
  readonly box: Area | null;
  readonly menu: FlowMenuState | null;
}

export interface FlowchartEvents {
  /** A change that was made, undo and redo included. */
  chartEdit: FlowEdit;
  selectChange: FlowSelection;
}

const optionsOf = (inputs: Readonly<FlowchartInputs>): Omit<FlowEditorOptions, 'chart'> => ({
  kinds: inputs.kinds ?? undefined,
  layout: inputs.layout ?? undefined,
  readonly: inputs.viewOnly,
  messages: inputs.messages,
});

const surfaces = new WeakMap<FlowchartApi, FlowSurface>();

export const flowchartCore = defineCore<FlowchartInputs, FlowchartState, { view: FlowchartView }, FlowchartEvents>({
  state: (inputs) => {
    const editor = inputs.editor ?? new FlowEditor({ ...optionsOf(inputs), ...(inputs.chart && { chart: inputs.chart }) });
    return { editor, chart: inputs.chart, snapshot: editor.snapshot, said: '', box: null, menu: null };
  },
  view: ({ inputs, state, id, hydrated, label }) => ({
    view: flowchartView({ editor: state.editor, snapshot: state.snapshot, said: state.said, box: state.box, menu: state.menu, controls: inputs.controls, label, id, hydrated }),
  }),
  attach: (api) => {
    const surface = new FlowSurface(api);
    surfaces.set(api, surface);
    return () => surface.dispose();
  },
  inputsChanged: (api, prev) => {
    const inputs = api.inputs();
    if (inputs.editor !== prev.editor) {
      const editor = inputs.editor ?? new FlowEditor({ ...optionsOf(inputs), ...(inputs.chart && { chart: inputs.chart }) });
      api.setState({ editor, snapshot: editor.snapshot, box: null, menu: null });
      surfaces.get(api)?.bind();
      return;
    }
    const { editor } = api.state();
    if (inputs.editor) return;
    if (inputs.kinds !== prev.kinds || inputs.layout !== prev.layout || inputs.viewOnly !== prev.viewOnly || inputs.messages !== prev.messages) editor.configure(optionsOf(inputs));
    // What the component wrote itself comes back as the same object. Anything else is another document.
    if (inputs.chart !== prev.chart && inputs.chart !== editor.chart) editor.load(inputs.chart ?? { version: 1, blocks: [], connections: [] });
  },
});

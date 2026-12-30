import type { ComponentGroup } from '@mintplayer/ui-core/component';

/**
 * The flowchart's manifest (#187): the chart, and three companions that show the same `FlowEditor`. A simple app needs only
 * `<bs-flowchart [(chart)]="chart" />`.
 */
export default {
  group: 'flowchart',
  style: { scope: 'flowchart', bootstrap: ['dropdown', 'forms'] },
  components: {
    flowchart: {
      core: 'flowchartCore',
      doc: [
        'A flowchart editor: blocks and connections, drawn, moved, connected and typed in with the pointer, by taps alone, and',
        'with the keyboard. Bind `chart` two-way, or make a `FlowEditor` and share it with the palette, the minimap and the',
        'outline. The `block` slot draws the content of a block; without it a block shows its text. Give the element a height.',
      ].join('\n'),
      inputs: {
        type: 'FlowchartInputs',
        fields: {
          chart: { default: 'null', kind: false, model: true, doc: 'The document, plain JSON. Another one than the component wrote itself clears the undo history.' },
          editor: { default: 'null', kind: false, doc: "The app's own `FlowEditor`. Then `chart`, `kinds`, `layout`, `viewOnly` and `messages` are not used: the editor has them." },
          kinds: { default: 'null', kind: false, doc: 'The kinds of block; default the symbols of ISO 5807.' },
          layout: { default: 'null', kind: false, doc: '`layeredLayout` from `@mintplayer/ui-core/flowchart-layout`: gives an "Arrange" button.' },
          viewOnly: { default: 'false', doc: 'Pan, zoom, select and open, but no changes.' },
          messages: { default: '{}', kind: false, doc: 'Texts to replace, for a translation.' },
          wheel: { default: "'focus'", kind: 'string', doc: '`focus`: a plain wheel scrolls the page until the chart has the focus. `always`: it always moves the chart.' },
          controls: { default: 'true', doc: 'Show the toolbar.' },
        },
      },
      outputs: {
        chartEdit: { type: 'FlowEdit', doc: 'A change that was made, undo and redo included.' },
        selectChange: { type: 'FlowSelection', doc: 'The blocks and connections that are selected.' },
      },
    },
    'flowchart-palette': {
      core: 'flowchartPaletteCore',
      doc: 'The kinds of block to add: drag one into the chart, tap it and then a place, or press Enter.',
      inputs: { type: 'FlowPartInputs', fields: { editor: { default: 'null', kind: false, doc: 'The same `FlowEditor` as the chart.' } } },
    },
    'flowchart-minimap': {
      core: 'flowchartMinimapCore',
      doc: 'The whole chart, small, with the part that is in the window. A tap or a drag goes there.',
      inputs: { type: 'FlowPartInputs', fields: { editor: { default: 'null', kind: false, doc: 'The same `FlowEditor` as the chart.' } } },
    },
    'flowchart-outline': {
      core: 'flowchartOutlineCore',
      doc: 'The chart as a list in which each block and connection can be added, renamed, connected, moved and deleted: the full alternative for a screen reader.',
      inputs: { type: 'FlowPartInputs', fields: { editor: { default: 'null', kind: false, doc: 'The same `FlowEditor` as the chart.' } } },
    },
  },
} satisfies ComponentGroup;

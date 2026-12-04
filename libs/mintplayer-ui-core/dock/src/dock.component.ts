import type { ComponentGroup } from '@mintplayer/ui-core/component';

/**
 * The dock manager's manifest (PRD #437 D10): `@mintplayer/nx-component-compiler`
 * generates `bs-dock-manager` (Angular), `BsDockManager` (React, Vue) and
 * `mp-dock-manager` (Lit) from it, the core in `dock.core.ts` and the
 * templates in `templates/`. It composes the splitter.
 */
export default {
  group: 'dock',
  style: { scope: 'dock' },
  components: {
    'dock-manager': {
      core: 'dockCore',
      doc: [
        'A docking layout (#437, #474): panes in tabbed stacks, split side by side, torn off into floating',
        'windows and docked along the outer edges; toolbars in trays along the four edges. By pointer, touch',
        'long-press or the keyboard (M on a tab, a caption or a toolbar thumb). `layout` is two-way; `panes`',
        'gives each pane its title, kind and options; the `pane` slot renders each pane by name. Strings come',
        'from `labels`.',
      ].join('\n'),
      inputs: {
        type: 'DockInputs',
        fields: {
          layout: { default: 'null', kind: false, model: true },
          panes: { default: 'null', kind: false },
          minPaneSize: { default: '48', kind: 'number' },
          debugLayoutIntegrity: { default: 'false', kind: 'boolean' },
          labels: { default: 'null', kind: false },
        },
      },
      outputs: {
        paneActivated: { type: 'DockPaneActivatedEventDetail', doc: 'A tab was activated.' },
        panesClosed: { type: 'DockPanesClosedEventDetail', doc: 'The user closed panes: every pane name one close removed.' },
      },
      methods: {
        type: 'DockMethods',
        fields: {
          captureLayout: { doc: 'A copy of the current layout snapshot.' },
        },
      },
    },
  },
} satisfies ComponentGroup;

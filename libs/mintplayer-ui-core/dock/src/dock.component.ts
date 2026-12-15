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
        'windows and docked along the outer edges; toolbars in trays along the four edges; tool stacks auto-hidden',
        'on strips around the docked area (#494). By pointer, touch',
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
          autoHideOutsidePress: {
            default: "'through'",
            kind: 'string',
            doc: 'A press outside an open slide-out closes it (#494 D11): `through` lets the press reach what it landed on, `consume` stops it there.',
          },
        },
      },
      outputs: {
        paneActivated: {
          type: 'DockPaneActivatedEventDetail',
          doc: 'The user made this pane the active one: by its tab or caption, by closing the tab in front of it, or by going back or forward.',
        },
        panesClosed: { type: 'DockPanesClosedEventDetail', doc: 'The user closed panes: every pane name one close removed.' },
        historyChange: {
          type: 'DockHistoryChangeEventDetail',
          doc: 'Whether `goBack` and `goForward` lead somewhere changed. Both start out false.',
        },
      },
      methods: {
        type: 'DockMethods',
        fields: {
          captureLayout: { doc: 'A copy of the current layout snapshot.' },
          goBack: { doc: 'Back to the pane the user was in before, over all stacks; a closed one is passed over.' },
          goForward: { doc: 'Forward again, after `goBack`.' },
        },
      },
    },
  },
} satisfies ComponentGroup;

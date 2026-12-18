import type { ComponentGroup } from '@mintplayer/ui-core/component';

/**
 * The button bar's manifest (#483 D6, D7): `bs-button-bar` (Angular), `BsButtonBar` (React, Vue) and
 * `mp-button-bar` (Lit). Commands and groups are data; the `iconTemplate` slot renders a command's
 * icon (`<ng-template bsButtonBarIconTemplate let-command>` in Angular).
 */
export default {
  group: 'button-bar',
  style: { scope: 'button-bar', bootstrap: ['button-group', 'dropdown', 'forms'] },
  components: {
    'button-bar': {
      core: 'buttonBarCore',
      doc: [
        'A toolbar drawn from data. Buttons that do not fit move into a "More" menu, least important first; in',
        'customize mode the user adds commands from your catalog, removes, moves and regroups them. A flyout holds',
        'several commands behind one button, and the groups of a `stack` bar can fold under their names. The bar applies',
        'nothing itself: it reports every change (`customizeChange`) for `applyButtonBarChange`. Name it with `aria-label`.',
      ].join('\n'),
      inputs: {
        type: 'ButtonBarInputs',
        fields: {
          commands: { default: '[]', kind: false, doc: 'Every command the bar may show: the catalog "Add command" lists.' },
          groups: { default: '[]', kind: false, doc: 'The groups, each a label and its buttons (placements of a command).' },
          mode: { default: "'use'", kind: 'string', model: true, doc: '`use` or `customize`; "Done" sets it back to `use`.' },
          variant: { default: "'outline-secondary'", kind: 'string', doc: 'The Bootstrap button variant of every button.' },
          display: { default: "'icon-text'", kind: 'string', doc: '`icon`, `text` or `icon-text`. The label is the accessible name either way.' },
          orientation: { default: "'horizontal'", kind: 'string', doc: '`horizontal` or `vertical`.' },
          wrap: { default: 'false', doc: 'Wrap onto more lines instead of moving buttons into "More".' },
          stack: { default: 'false', doc: 'Wrap, with each group on a line of its own and a rule between them. A vertical bar only wraps.' },
          connect: { default: 'null', kind: 'string', doc: 'Bars with the same key exchange groups and buttons; default this bar alone.' },
          changed: { default: 'true', kind: 'boolean', doc: 'Do the groups differ from your preset? "Reset" asks first while they do; pass `false` when they do not.' },
          trackBy: { default: 'null', kind: false, doc: "A key per group or placement, like Angular's `@for` track; default object identity." },
          messages: { default: 'null', kind: false, doc: 'Strings over the English defaults (`DEFAULT_BUTTON_BAR_MESSAGES`).' },
        },
      },
      outputs: {
        buttonClick: { type: 'ButtonBarClick', doc: 'A press on an enabled command: `{ command, button, group }`.' },
        groupFold: { type: 'ButtonBarFold', doc: "A press on the name of a group that folds: `{ group, folded }`. Set the group's `folded` to it." },
        customizeChange: { type: 'ButtonBarChange', doc: 'A change made in customize mode. Apply it to every connected bar with `applyButtonBarChange`.' },
      },
    },
  },
} satisfies ComponentGroup;

import type { CoreBag } from '@mintplayer/ui-core/component';
import { errorFeedback } from '@mintplayer/ui-core/forms';
import { isKept, phaseBag, type PresenceState } from '@mintplayer/ui-core/overlay';
import { SORTABLE_HELP_CLASS, sortableKeys } from '@mintplayer/ui-core/sortable';
import { hydratedAttr } from '@mintplayer/ui-core/store';
import { buttonBarMessages } from './messages';
import type { ButtonBarButton, ButtonBarCommand, ButtonBarDisplay, ButtonBarGroup, ButtonBarList, ButtonBarMessages, ButtonBarMode } from './types';

/**
 * The button bar's view (#483 D6, D7): pure, from the inputs and the state.
 *
 *   <div class="button-bar" role="toolbar">                       (role once hydrated: it needs the roving keys)
 *     <div class="button-bar-measure-wrapper" aria-hidden inert>    (every button on one line, hydrated only)
 *     <div class="button-bar-strip btn-toolbar">
 *       <div class="button-bar-group" role="group" aria-label>     (one per group with a visible button)
 *         <span class="button-bar-separator">                       (before every group but the first)
 *         <div class="button-bar-group-header">                     (the name that folds a `stack` bar's group)
 *         <div class="btn-group">  <button class="btn">…            (only the buttons that fit, S5; a flyout is one button)
 *       <div class="btn-group"> <button aria-haspopup="menu">More   (once something overflows)
 *   <div data-mp-overlay> <div class="button-bar-panel"> <div class="dropdown-menu">  (the open menu, at the end of body)
 *
 * In customize mode the bar wraps, nothing overflows, every group gets a header (its options menu,
 * the rename editor or the remove confirmation) and an "Add command" button, and the bar ends with
 * "Add group", "Reset" (or its confirmation) and "Done". Groups and their buttons are sortable lists there, and
 * a flyout is a sortable list among its group's buttons, with its options button before it.
 */

export const BUTTON_BAR_GROUP_ATTR = 'data-bb-group';
export const BUTTON_BAR_BUTTON_ATTR = 'data-bb-button';
/** The place in a flyout, of the placement at `BUTTON_BAR_BUTTON_ATTR`. */
export const BUTTON_BAR_ITEM_ATTR = 'data-bb-item';
/** On a use-mode button whose list a right click opens. */
export const BUTTON_BAR_FLYOUT_ATTR = 'data-bb-flyout';
export const BUTTON_BAR_ACTION_ATTR = 'data-bb-action';
export const BUTTON_BAR_STOP_ATTR = 'data-bb-stop';
export const BUTTON_BAR_MEASURE_ATTR = 'data-bb-measure';
export const BUTTON_BAR_PANEL_ATTR = 'data-bb-panel';

/** `flyout` is the list of a flyout's commands, `flyout-options` what customize mode offers for one. */
export type ButtonBarMenuKind = 'more' | 'button' | 'group' | 'picker' | 'flyout' | 'flyout-options';

export interface ButtonBarInputs {
  /** Every command the bar may show: the catalog the "Add command" picker lists. */
  commands: readonly ButtonBarCommand[];
  groups: readonly ButtonBarGroup[];
  /** Two-way: "Done" ends customize mode. */
  mode: ButtonBarMode;
  /** The Bootstrap button variant, e.g. `outline-secondary` (Q8). */
  variant: string;
  display: ButtonBarDisplay;
  orientation: 'horizontal' | 'vertical';
  /** Wrap instead of moving what does not fit into "More". */
  wrap: boolean;
  /** Wrap, with each group on a line of its own and a rule between them. A vertical bar's groups are stacked already: it only wraps. */
  stack: boolean;
  /** Bars with the same key exchange groups and buttons, and offer each other's groups in "Move to". */
  connect: string | null;
  /** Do the groups differ from the consumer's preset, which the bar does not know? "Reset" asks first while they do (Q19). */
  changed: boolean;
  /** A key per group or placement, like Angular's `@for` track; default object identity (Q11). */
  trackBy: ((item: ButtonBarGroup | ButtonBarButton, index: number) => unknown) | null;
  messages: Partial<ButtonBarMessages> | null;
}

/** A "Move to" entry the open menu offers (the lists themselves stay in the attachment). */
export interface ButtonBarTarget {
  readonly label: string;
  readonly bar: string | null;
}

/** Where a group's buttons break into lines: rows, or the columns of a vertical bar. */
export interface ButtonBarLines {
  readonly group: number;
  /** The last button of the first line. */
  readonly firstEnd: number;
  /** The first button of the last line. */
  readonly lastStart: number;
}

export interface ButtonBarState extends PresenceState {
  mode: ButtonBarMode;
  /** The placements that do not fit, as `group:button` positions. */
  overflow: readonly string[];
  /** The groups of a wrapping bar that take several lines. */
  lines: readonly ButtonBarLines[];
  /** The roving tab stop. */
  active: string | null;
  /** The open (or last opened) menu and what it is for. */
  menu: { readonly kind: ButtonBarMenuKind; readonly group: number; readonly button: number; readonly item?: number } | null;
  targets: readonly ButtonBarTarget[];
  renaming: number | null;
  renameInvalid: boolean;
  confirming: number | null;
  /** "Reset" waits for its confirmation. */
  confirmingReset: boolean;
  adding: boolean;
  addInvalid: boolean;
  filter: string;
  /** The highlighted option of the picker, an index into its filtered commands. */
  option: number;
}

export const INITIAL_STATE: ButtonBarState = {
  phase: 'closed',
  kept: false,
  mode: 'use',
  overflow: [],
  lines: [],
  active: null,
  menu: null,
  targets: [],
  renaming: null,
  renameInvalid: false,
  confirming: null,
  confirmingReset: false,
  adding: false,
  addInvalid: false,
  filter: '',
  option: 0,
};

export interface ButtonBarButtonView {
  readonly key: string;
  readonly command: ButtonBarCommand;
  readonly label: string;
  readonly icon: string | null;
  readonly root: CoreBag;
  /** The icon's box; null when the button shows no icon. */
  readonly iconBox: CoreBag | null;
  /** The label's box; null when only the icon shows. */
  readonly text: CoreBag | null;
  /** In customize mode a flyout shows this in place of its button. */
  readonly flyout: ButtonBarFlyoutView | null;
}

/** A flyout in customize mode: its options button, the buttons in it, and "Add command". */
export interface ButtonBarFlyoutView {
  readonly root: CoreBag;
  readonly options: CoreBag;
  readonly box: CoreBag;
  readonly buttons: readonly ButtonBarButtonView[];
  readonly add: CoreBag;
}

/** A question asked in place of the control that raised it, with the focus on `no`. */
export interface ButtonBarConfirm {
  readonly root: CoreBag;
  readonly text: string;
  readonly yes: CoreBag;
  readonly no: CoreBag;
}

export interface ButtonBarGroupView {
  readonly key: string;
  readonly index: number;
  readonly label: string;
  readonly root: CoreBag;
  readonly separator: CoreBag | null;
  readonly header: CoreBag | null;
  readonly headerButton: CoreBag | null;
  readonly rename: CoreBag | null;
  readonly renameError: { readonly attrs: CoreBag; readonly text: string } | null;
  readonly confirm: ButtonBarConfirm | null;
  readonly box: CoreBag;
  readonly buttons: readonly ButtonBarButtonView[];
  readonly add: CoreBag | null;
}

export interface ButtonBarEntry {
  readonly key: string;
  readonly root: CoreBag;
  readonly text: string;
  /** The entry's command, when it shows one with an icon. */
  readonly icon: { readonly glyph: string; readonly command: ButtonBarCommand } | null;
}

export interface ButtonBarPickerView {
  readonly root: CoreBag;
  readonly input: CoreBag;
  readonly filter: string;
  readonly listbox: CoreBag;
  readonly categories: readonly {
    readonly key: string;
    readonly label: string;
    readonly root: CoreBag;
    readonly header: CoreBag;
    readonly options: readonly { readonly key: string; readonly label: string; readonly note: string | null; readonly icon: string | null; readonly command: ButtonBarCommand; readonly root: CoreBag }[];
  }[];
  readonly empty: CoreBag | null;
  readonly emptyText: string;
}

export interface ButtonBarTail {
  readonly addGroup: CoreBag | null;
  readonly addInput: CoreBag | null;
  readonly addError: { readonly attrs: CoreBag; readonly text: string } | null;
  /** Null while `confirm` takes its place. */
  readonly reset: CoreBag | null;
  readonly confirm: ButtonBarConfirm | null;
  readonly done: CoreBag;
}

export interface ButtonBarView {
  readonly root: CoreBag;
  readonly measure: CoreBag | null;
  readonly measureGroups: readonly ButtonBarGroupView[];
  readonly measureMore: CoreBag | null;
  readonly strip: CoreBag;
  readonly groups: readonly ButtonBarGroupView[];
  readonly moreBox: CoreBag | null;
  readonly more: CoreBag | null;
  readonly moreText: string;
  readonly tail: ButtonBarTail | null;
  readonly help: CoreBag | null;
  readonly helpText: string;
  readonly panel: CoreBag | null;
  readonly menu: CoreBag | null;
  readonly entries: readonly ButtonBarEntry[];
  readonly picker: ButtonBarPickerView | null;
  readonly texts: {
    readonly addGroup: string;
    readonly reset: string;
    readonly done: string;
    readonly confirm: string;
    readonly cancel: string;
  };
}

export const positionKey = (group: number, button: number, item = -1): string => (item < 0 ? `${group}:${button}` : `${group}:${button}:${item}`);

/** The placements a list holds: a group's buttons, or a flyout's. */
export const placementsOf = (list: ButtonBarList): readonly ButtonBarButton[] => ('buttons' in list ? list.buttons : (list.flyout ?? []));

/** The command a press runs: a flyout's first one. */
export const commandIdOf = (button: ButtonBarButton): string => button.flyout?.[0]?.command ?? button.command;

/** Is there more than one command behind the button? */
const isFlyout = (button: ButtonBarButton): boolean => (button.flyout?.length ?? 0) > 1;
/** An empty flyout has nothing to press: only customize mode shows it. */
const isPlaced = (button: ButtonBarButton): boolean => button.flyout?.length !== 0;

/** The commands the picker lists for `filter`, in catalog order. */
export function filterCommands(commands: readonly ButtonBarCommand[], filter: string): ButtonBarCommand[] {
  const words = filter.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return commands.filter((command) => {
    const text = `${command.label} ${command.category ?? ''}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Does the bar take more lines, rather than moving what does not fit into "More"? */
export const wraps = (inputs: ButtonBarInputs): boolean => inputs.wrap || inputs.stack;

const classes = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

export function connectButtonBar(inputs: ButtonBarInputs, state: ButtonBarState, id: string, hydrated: boolean, label: string | null): ButtonBarView {
  const m = buttonBarMessages(inputs.messages);
  const customize = hydrated && state.mode === 'customize';
  const measuring = hydrated && !customize && !wraps(inputs);
  const vertical = inputs.orientation === 'vertical';
  const commands = new Map(inputs.commands.map((command) => [command.id, command]));
  const overflow = new Set(measuring ? state.overflow : []);
  const lines = new Map((hydrated && !measuring ? state.lines : []).map((group) => [group.group, group]));
  // CSS cannot see where a group's lines break, and only the outer corners of its block are round.
  const corners = (g: number, b: number, count: number): (string | false)[] => {
    const at = b < 0 ? undefined : lines.get(g);
    if (!at) return [];
    return [
      b === 0 && 'button-bar-corner-ss',
      b === (vertical ? at.lastStart : at.firstEnd) && 'button-bar-corner-se',
      b === (vertical ? at.firstEnd : at.lastStart) && 'button-bar-corner-es',
      b === count - 1 && 'button-bar-corner-ee',
    ];
  };
  const groupKeys = sortableKeys(inputs.groups, inputs.trackBy);
  const helpId = `${id}-help`;
  const panelId = `${id}-panel`;
  const open = state.phase !== 'closed';
  const opened = (kind: ButtonBarMenuKind, group = -1, button = -1, item = -1) =>
    open && state.menu?.kind === kind && state.menu.group === group && state.menu.button === button && (state.menu.item ?? -1) === item;
  const commandOf = (placement: ButtonBarButton): ButtonBarCommand => {
    const command = commandIdOf(placement);
    return commands.get(command) ?? { id: command, label: command };
  };
  /** Does the group's name fold it? Only where every group has a line of its own. */
  const folds = (group: ButtonBarGroup) => !customize && inputs.stack && !vertical && typeof group.folded === 'boolean';
  const isFolded = (group: ButtonBarGroup) => folds(group) && group.folded === true;
  const placed = (group: ButtonBarGroup) => group.buttons.map((placement, b) => ({ placement, b })).filter(({ placement }) => customize || isPlaced(placement));
  // The roving stops, in document order. The chosen one holds the tab; when it is gone (its button
  // was removed or overflowed) the first one does, so the bar can always be tabbed into.
  const stops = customize
    ? [
        ...inputs.groups.flatMap((group, g) => [
          ...(state.renaming === g || state.confirming === g ? [] : [`h:${g}`]),
          ...group.buttons.flatMap((placement, b) =>
            placement.flyout ? [`f:${positionKey(g, b)}`, ...placement.flyout.map((_, i) => `b:${positionKey(g, b, i)}`), `a:${positionKey(g, b)}`] : [`b:${positionKey(g, b)}`],
          ),
          `a:${g}`,
        ]),
        ...(state.adding ? [] : ['add-group']),
        ...(state.confirmingReset ? [] : ['reset']),
        'done',
      ]
    : [
        ...inputs.groups.flatMap((group, g) => [
          ...(folds(group) && placed(group).length > 0 ? [`h:${g}`] : []),
          ...(isFolded(group) ? [] : placed(group).map(({ b }) => positionKey(g, b)).filter((key) => !overflow.has(key)).map((key) => `b:${key}`)),
        ]),
        ...(measuring && state.overflow.length > 0 ? ['more'] : []),
      ];
  const tabStop = state.active && stops.includes(state.active) ? state.active : stops[0];
  const stop = (key: string): CoreBag => (hydrated ? { [BUTTON_BAR_STOP_ATTR]: key, tabindex: key === tabStop ? '0' : '-1' } : {});

  interface Place {
    readonly g: number;
    readonly b: number;
    /** Its place in a flyout; -1 in the group itself. */
    readonly i: number;
    /** Its place among the buttons the group shows, for the corners; -1 for none. */
    readonly at: number;
    readonly count: number;
  }
  const buttonView = (placement: ButtonBarButton, { g, b, i, at, count }: Place, key: string, measure: boolean): ButtonBarButtonView => {
    const command = commandOf(placement);
    const icon = command.icon ?? null;
    const showIcon = !!icon && inputs.display !== 'text';
    const showText = inputs.display !== 'icon' || !icon;
    const toggle = command.pressed === true || command.pressed === false;
    const flyout = !customize && isFlyout(placement);
    // The button stands for all of its list, so it looks pressed while any of it is; `mixed` says it is another one.
    const other = flyout && command.pressed !== true && (placement.flyout ?? []).some((item) => commandOf(item).pressed === true);
    const title = command.title || (showText ? null : command.label);
    const listed = opened('flyout', g, b);
    const position = { [BUTTON_BAR_GROUP_ATTR]: String(g), [BUTTON_BAR_BUTTON_ATTR]: String(b), ...(i < 0 ? {} : { [BUTTON_BAR_ITEM_ATTR]: String(i) }) };
    const root: CoreBag = measure
      ? { type: 'button', class: classes('btn', `btn-${inputs.variant}`), tabindex: '-1', [BUTTON_BAR_MEASURE_ATTR]: positionKey(g, b) }
      : {
          type: 'button',
          class: classes('btn', `btn-${inputs.variant}`, (command.pressed === true || other) && 'active', command.disabled && !customize && 'disabled', flyout && 'button-bar-flyout', ...corners(g, at, count)),
          ...position,
          [BUTTON_BAR_ACTION_ATTR]: customize ? 'button-menu' : 'command',
          // Tier 2: a command needs script, so no button works before hydration (Q16).
          disabled: !hydrated,
          'aria-disabled': hydrated && command.disabled && !customize ? 'true' : null,
          'aria-pressed': customize ? null : other ? 'mixed' : toggle ? String(command.pressed) : null,
          'aria-label': showText ? null : command.label,
          title: flyout ? [title, m.flyoutHint].filter(Boolean).join('\n') : title,
          'aria-haspopup': customize || flyout ? 'menu' : null,
          'aria-expanded': customize ? String(opened('button', g, b, i)) : flyout ? String(listed) : null,
          'aria-controls': (customize && opened('button', g, b, i)) || listed ? `${panelId}-menu` : null,
          'aria-describedby': customize ? helpId : null,
          ...(customize ? { 'data-sortable-item': true } : {}),
          ...(flyout && hydrated ? { [BUTTON_BAR_FLYOUT_ATTR]: true } : {}),
          ...stop(`b:${positionKey(g, b, i)}`),
        };
    return {
      key,
      command,
      label: command.label,
      icon,
      root,
      iconBox: showIcon ? { class: 'button-bar-icon', 'aria-hidden': 'true' } : null,
      text: showText ? { class: classes('button-bar-text', showIcon && 'ms-1') } : null,
      flyout: customize && i < 0 && placement.flyout ? flyoutView(placement.flyout, m.flyoutName(command.label), g, b) : null,
    };
  };

  /** Customize mode: the flyout as a list of its own among the group's buttons. */
  const flyoutView = (items: readonly ButtonBarButton[], label: string, g: number, b: number): ButtonBarFlyoutView => {
    const keys = sortableKeys(items, inputs.trackBy);
    const position = { [BUTTON_BAR_GROUP_ATTR]: String(g), [BUTTON_BAR_BUTTON_ATTR]: String(b) };
    return {
      root: { class: classes('button-bar-flyout-box', vertical && 'button-bar-flyout-box-vertical'), role: 'group', 'aria-label': label, 'data-sortable-item': true, ...position },
      options: {
        type: 'button',
        class: 'btn btn-sm btn-link button-bar-group-button button-bar-flyout-options',
        ...position,
        [BUTTON_BAR_ACTION_ATTR]: 'flyout-menu',
        'aria-label': label,
        title: label,
        'aria-haspopup': 'menu',
        'aria-expanded': String(opened('flyout-options', g, b)),
        'aria-controls': opened('flyout-options', g, b) ? `${panelId}-menu` : null,
        'aria-describedby': helpId,
        ...stop(`f:${positionKey(g, b)}`),
      },
      box: { class: classes(vertical ? 'btn-group-vertical' : 'btn-group', 'button-bar-buttons'), 'data-sortable': true, 'data-orientation': vertical ? 'vertical' : 'wrap', ...position },
      buttons: items.map((item, i) => buttonView(item, { g, b, i, at: -1, count: 0 }, keys[i], false)),
      add: {
        type: 'button',
        class: 'btn btn-sm btn-outline-primary button-bar-add',
        ...position,
        [BUTTON_BAR_ACTION_ATTR]: 'add-command',
        'aria-label': m.addCommand(label),
        title: m.addCommand(label),
        'aria-haspopup': 'dialog',
        'aria-expanded': String(opened('picker', g, b)),
        ...stop(`a:${positionKey(g, b)}`),
      },
    };
  };

  const groupView = (group: ButtonBarGroup, g: number, first: boolean, measure: boolean): ButtonBarGroupView => {
    const buttonKeys = sortableKeys(group.buttons, inputs.trackBy);
    const folding = folds(group);
    const buttons = (isFolded(group) ? [] : placed(group))
      .filter(({ b }) => measure || !overflow.has(positionKey(g, b)))
      .map(({ placement, b }, at, all) => buttonView(placement, { g, b, i: -1, at, count: all.length }, buttonKeys[b], measure));
    const boxId = `${id}-group-${g}`;
    const renaming = customize && !measure && state.renaming === g;
    const confirming = customize && !measure && state.confirming === g;
    const feedback = errorFeedback(`${id}-rename-error`, m.emptyName, renaming && state.renameInvalid);
    return {
      key: groupKeys[g],
      index: g,
      label: group.label,
      root: {
        class: classes('button-bar-group', vertical && 'button-bar-group-vertical'),
        role: measure ? null : 'group',
        'aria-label': measure ? null : group.label,
        [BUTTON_BAR_GROUP_ATTR]: String(g),
        ...(customize && !measure ? { 'data-sortable-item': true } : {}),
      },
      separator: first || customize ? null : { class: 'button-bar-separator', 'aria-hidden': 'true' },
      header: (customize && !measure) || folding ? { class: 'button-bar-group-header' } : null,
      headerButton: folding
        ? {
            type: 'button',
            class: 'btn btn-sm btn-link button-bar-group-button button-bar-fold',
            [BUTTON_BAR_GROUP_ATTR]: String(g),
            [BUTTON_BAR_ACTION_ATTR]: 'fold',
            disabled: !hydrated,
            'aria-expanded': String(!isFolded(group)),
            'aria-controls': boxId,
            ...stop(`h:${g}`),
          }
        : customize && !measure && !renaming && !confirming
          ? {
              type: 'button',
              class: 'btn btn-sm btn-link button-bar-group-button',
              [BUTTON_BAR_GROUP_ATTR]: String(g),
              [BUTTON_BAR_ACTION_ATTR]: 'group-menu',
              'aria-haspopup': 'menu',
              'aria-expanded': String(opened('group', g)),
              'aria-controls': opened('group', g) ? `${panelId}-menu` : null,
              'aria-describedby': helpId,
              ...stop(`h:${g}`),
            }
          : null,
      rename: renaming
        ? {
            type: 'text',
            class: 'form-control form-control-sm button-bar-rename',
            [BUTTON_BAR_GROUP_ATTR]: String(g),
            [BUTTON_BAR_ACTION_ATTR]: 'rename',
            'aria-label': m.groupName,
            ...feedback.control,
          }
        : null,
      renameError: feedback.message,
      confirm: confirming
        ? {
            root: { class: 'button-bar-confirm', role: 'group', 'aria-label': m.removeGroup },
            text: m.confirmRemoveGroup(group.label, group.buttons.length),
            yes: { type: 'button', class: 'btn btn-sm btn-danger', [BUTTON_BAR_GROUP_ATTR]: String(g), [BUTTON_BAR_ACTION_ATTR]: 'confirm-remove' },
            no: { type: 'button', class: 'btn btn-sm btn-secondary', [BUTTON_BAR_GROUP_ATTR]: String(g), [BUTTON_BAR_ACTION_ATTR]: 'cancel-remove' },
          }
        : null,
      box: {
        class: classes(vertical ? 'btn-group-vertical' : 'btn-group', 'button-bar-buttons', !measure && lines.has(g) && 'button-bar-lines'),
        ...(folding ? { id: boxId, hidden: isFolded(group) } : {}),
        ...(customize && !measure ? { 'data-sortable': true, 'data-orientation': vertical ? 'vertical' : 'wrap', [BUTTON_BAR_GROUP_ATTR]: String(g) } : {}),
      },
      buttons,
      add: customize && !measure
        ? {
            type: 'button',
            class: 'btn btn-sm btn-outline-primary button-bar-add',
            [BUTTON_BAR_GROUP_ATTR]: String(g),
            [BUTTON_BAR_ACTION_ATTR]: 'add-command',
            'aria-label': m.addCommand(group.label),
            title: m.addCommand(group.label),
            'aria-haspopup': 'dialog',
            'aria-expanded': String(opened('picker', g)),
            ...stop(`a:${g}`),
          }
        : null,
    };
  };

  const shown = inputs.groups
    .map((group, g) => ({ group, g }))
    .filter(({ group, g }) => customize || placed(group).some(({ b }) => !overflow.has(positionKey(g, b))));
  const groups = shown.map(({ group, g }, i) => groupView(group, g, i === 0, false));
  const overflowing = measuring && state.overflow.length > 0;
  const moreOpen = opened('more');

  const addFeedback = errorFeedback(`${id}-add-error`, m.emptyName, state.adding && state.addInvalid);
  const tail: ButtonBarTail | null = customize
    ? {
        addGroup: state.adding ? null : { type: 'button', class: 'btn btn-sm btn-outline-primary', [BUTTON_BAR_ACTION_ATTR]: 'add-group', ...stop('add-group') },
        addInput: state.adding
          ? { type: 'text', class: 'form-control form-control-sm button-bar-rename', [BUTTON_BAR_ACTION_ATTR]: 'add-group-name', 'aria-label': m.groupName, ...addFeedback.control }
          : null,
        addError: addFeedback.message,
        reset: state.confirmingReset ? null : { type: 'button', class: 'btn btn-sm btn-outline-secondary', [BUTTON_BAR_ACTION_ATTR]: 'reset', ...stop('reset') },
        confirm: state.confirmingReset
          ? {
              root: { class: 'button-bar-confirm', role: 'group', 'aria-label': m.confirmReset },
              text: m.confirmReset,
              yes: { type: 'button', class: 'btn btn-sm btn-danger', [BUTTON_BAR_ACTION_ATTR]: 'confirm-reset' },
              no: { type: 'button', class: 'btn btn-sm btn-secondary', [BUTTON_BAR_ACTION_ATTR]: 'cancel-reset' },
            }
          : null,
        done: { type: 'button', class: 'btn btn-sm btn-primary', [BUTTON_BAR_ACTION_ATTR]: 'done', ...stop('done') },
      }
    : null;

  return {
    root: {
      // Before hydration a bar that will have "More" shows one clipped row, the height it keeps (Q20).
      class: classes(
        'button-bar',
        customize && 'button-bar-customize',
        vertical && 'button-bar-vertical',
        (wraps(inputs) || state.mode === 'customize') && 'button-bar-wrap',
        inputs.stack && !vertical && 'button-bar-stack',
      ),
      role: hydrated ? 'toolbar' : null,
      'aria-label': label,
      'aria-orientation': hydrated && vertical ? 'vertical' : null,
      'data-mode': customize ? 'customize' : 'use',
      // The attachment finds its panel (and its own instance key) from here: it is not given the id.
      [BUTTON_BAR_PANEL_ATTR]: panelId,
      ...hydratedAttr(hydrated),
    },
    measure: measuring ? { class: 'button-bar-measure-wrapper', 'aria-hidden': 'true', inert: true } : null,
    // Empty groups are left out, so a gap measured across two groups is never across three.
    measureGroups: measuring
      ? inputs.groups
          .map((group, g) => ({ group, g }))
          .filter(({ group }) => placed(group).length > 0)
          .map(({ group, g }, i) => groupView(group, g, i === 0, true))
      : [],
    measureMore: measuring ? { type: 'button', class: classes('btn', `btn-${inputs.variant}`, 'dropdown-toggle'), tabindex: '-1', [BUTTON_BAR_MEASURE_ATTR]: 'more' } : null,
    strip: {
      class: classes('button-bar-strip', 'btn-toolbar'),
      ...(customize ? { 'data-sortable': true, 'data-orientation': vertical ? 'vertical' : 'wrap' } : {}),
    },
    groups,
    moreBox: overflowing ? { class: 'btn-group button-bar-more' } : null,
    more: overflowing
      ? {
          type: 'button',
          class: classes('btn', `btn-${inputs.variant}`, 'dropdown-toggle'),
          [BUTTON_BAR_ACTION_ATTR]: 'more',
          'aria-haspopup': 'menu',
          'aria-expanded': String(moreOpen),
          'aria-controls': moreOpen ? `${panelId}-menu` : null,
          ...stop('more'),
        }
      : null,
    moreText: m.more,
    tail,
    help: customize ? { id: helpId, class: SORTABLE_HELP_CLASS, popover: 'manual' } : null,
    helpText: m.instructions,
    ...panelView(inputs, state, m, id, commandOf),
    texts: { addGroup: m.addGroup, reset: m.reset, done: m.done, confirm: m.confirm, cancel: m.cancel },
  };
}

/** The overlay: the open menu's entries, or the "Add command" picker. Kept after the first open (#465). */
function panelView(
  inputs: ButtonBarInputs,
  state: ButtonBarState,
  m: ButtonBarMessages,
  id: string,
  commandOf: (placement: ButtonBarButton) => ButtonBarCommand,
): Pick<ButtonBarView, 'panel' | 'menu' | 'entries' | 'picker'> {
  const menu = state.menu;
  if (!isKept(state) || !menu) return { panel: null, menu: null, entries: [], picker: null };
  const panel: CoreBag = { class: 'button-bar-panel', id: `${id}-panel`, ...phaseBag(state.phase) };
  const within = inputs.groups[menu.group]?.buttons[menu.button];
  /** What the menu is for: the button, or the one in a flyout. */
  const about = within?.flyout?.[menu.item ?? -1] ?? within;
  const flyoutName = within ? m.flyoutName(commandOf(within).label) : '';
  if (menu.kind === 'picker') return { panel, menu: null, entries: [], picker: pickerView(inputs, state, m, id, within ? flyoutName : (inputs.groups[menu.group]?.label ?? '')) };

  const item = (key: string, text: string, action: string, extra: CoreBag = {}, command: ButtonBarCommand | null = null): ButtonBarEntry => ({
    key,
    text,
    icon: command?.icon ? { glyph: command.icon, command } : null,
    root: { class: classes('dropdown-item', extra['aria-disabled'] === 'true' && 'disabled'), role: 'menuitem', tabindex: '-1', [BUTTON_BAR_ACTION_ATTR]: action, ...extra },
  });
  const header = (key: string, text: string): ButtonBarEntry => ({ key, text, icon: null, root: { class: 'dropdown-header', role: 'presentation' } });
  const divider = (key: string): ButtonBarEntry => ({ key, text: '', icon: null, root: { class: 'dropdown-divider', role: 'separator' } });
  /** A command to run: in More, and in a flyout's list. */
  const choice = (placement: ButtonBarButton, g: number, b: number, i: number): ButtonBarEntry => {
    const command = commandOf(placement);
    const toggle = command.pressed === true || command.pressed === false;
    return item(
      `b${positionKey(g, b, i)}`,
      command.label,
      'command',
      {
        [BUTTON_BAR_GROUP_ATTR]: String(g),
        [BUTTON_BAR_BUTTON_ATTR]: String(b),
        ...(i < 0 ? {} : { [BUTTON_BAR_ITEM_ATTR]: String(i) }),
        role: toggle ? 'menuitemcheckbox' : 'menuitem',
        title: command.title || null,
        'aria-checked': toggle ? String(command.pressed) : null,
        'aria-disabled': command.disabled ? 'true' : null,
      },
      command,
    );
  };
  const choices = (placement: ButtonBarButton, g: number, b: number): ButtonBarEntry[] =>
    placement.flyout ? placement.flyout.map((item, i) => choice(item, g, b, i)) : [choice(placement, g, b, -1)];
  const targets = state.targets.map((target, i) =>
    item(`t${i}`, m.moveTo(target.label, target.bar), menu.kind === 'group' ? 'move-group-to' : 'move-to', { 'data-bb-target': String(i) }),
  );

  let entries: ButtonBarEntry[] = [];
  if (menu.kind === 'more') {
    const overflow = new Set(state.overflow);
    entries = inputs.groups
      .map((group, g) => ({ group, g, buttons: group.buttons.map((placement, b) => ({ placement, b })).filter(({ b }) => overflow.has(positionKey(g, b))) }))
      .filter(({ buttons }) => buttons.length > 0)
      .flatMap(({ group, g, buttons }, i) => [
        ...(i > 0 ? [divider(`d${g}`)] : []),
        header(`h${g}`, group.label),
        ...buttons.flatMap(({ placement, b }) => choices(placement, g, b)),
      ]);
  } else if (menu.kind === 'flyout') {
    entries = within ? choices(within, menu.group, menu.button) : [];
  } else if (menu.kind === 'button') {
    entries = [
      ...targets,
      ...(targets.length ? [divider('d1')] : []),
      item('pick', m.moveWithKeys, 'pick-up'),
      ...((menu.item ?? -1) < 0 ? [item('flyout', m.makeFlyout, 'make-flyout')] : []),
      item('remove', m.remove, 'remove-button'),
    ];
  } else if (menu.kind === 'flyout-options') {
    entries = [...targets, ...(targets.length ? [divider('d1')] : []), item('pick', m.moveWithKeys, 'pick-up'), item('apart', m.removeFlyout, 'remove-flyout')];
  } else if (menu.kind === 'group') {
    entries = [item('rename', m.rename, 'rename-group'), item('pick', m.moveWithKeys, 'pick-up-group'), ...targets, divider('d1'), item('remove', m.removeGroup, 'remove-group')];
  }
  const labelled =
    menu.kind === 'more'
      ? m.more
      : menu.kind === 'group'
        ? (inputs.groups[menu.group]?.label ?? '')
        : menu.kind === 'button'
          ? about
            ? commandOf(about).label
            : ''
          : flyoutName;
  return {
    panel,
    menu: { class: 'dropdown-menu show', id: `${id}-panel-menu`, role: 'menu', 'aria-label': labelled },
    entries,
    picker: null,
  };
}

function pickerView(inputs: ButtonBarInputs, state: ButtonBarState, m: ButtonBarMessages, id: string, into: string): ButtonBarPickerView {
  const matches = filterCommands(inputs.commands, state.filter);
  const active = Math.min(state.option, matches.length - 1);
  const categories = [...new Set(matches.map((command) => command.category || m.uncategorized))];
  const listbox = `${id}-picker-list`;
  const optionId = (index: number) => `${id}-option-${index}`;
  return {
    // A `.dropdown-menu` box: Bootstrap defines the item padding and the hover and active colours there.
    root: { class: 'dropdown-menu show button-bar-picker', role: 'dialog', 'aria-label': m.addCommand(into) },
    input: {
      type: 'search',
      class: 'form-control form-control-sm',
      role: 'combobox',
      'aria-label': m.filter,
      placeholder: m.filter,
      autocomplete: 'off',
      'aria-autocomplete': 'list',
      'aria-expanded': 'true',
      'aria-controls': listbox,
      'aria-activedescendant': active >= 0 ? optionId(active) : null,
      [BUTTON_BAR_ACTION_ATTR]: 'filter',
    },
    filter: state.filter,
    listbox: { class: 'button-bar-options', id: listbox, role: 'listbox', 'aria-label': m.filter },
    categories: categories.map((category, c) => ({
      key: category,
      label: category,
      root: { role: 'group', 'aria-labelledby': `${id}-category-${c}` },
      header: { id: `${id}-category-${c}`, class: 'dropdown-header', role: 'presentation' },
      options: matches
        .map((command, index) => ({ command, index }))
        .filter(({ command }) => (command.category || m.uncategorized) === category)
        .map(({ command, index }) => ({
          key: command.id,
          label: command.label,
          note: command.note || null,
          icon: command.icon ?? null,
          command,
          root: {
            id: optionId(index),
            class: classes('dropdown-item', 'button-bar-option', index === active && 'active'),
            role: 'option',
            'aria-selected': String(index === active),
            'data-bb-option': String(index),
            [BUTTON_BAR_ACTION_ATTR]: 'add',
          },
        })),
    })),
    // Plain text, not a live region: one inserted with its text is unreliably announced.
    empty: matches.length === 0 ? { class: 'button-bar-empty' } : null,
    emptyText: m.noCommands,
  };
}

import type { SortableMessages } from '@mintplayer/ui-core/sortable';

/**
 * The button bar's data (#483 D6, Q11 and the catalog decision). The developer gives the bar every
 * command it can show (the catalog, like Visual Studio's Customize > Commands); a group's buttons are
 * placements of those commands, and the same command may be placed any number of times. Groups and
 * placements are the consumer's own objects: the bar never asks for an id, and every change names
 * them by identity and position.
 */
export interface ButtonBarCommand {
  /** The developer's name for the command; placements refer to it. */
  readonly id: string;
  /** Always the accessible name, also when only the icon shows. */
  readonly label: string;
  /** The button's tooltip: a description, its shortcuts. Without one, an icon-only button shows its label. */
  readonly title?: string | null;
  /** Shown by the `iconTemplate` slot, or as text (a glyph) without one. */
  readonly icon?: string | null;
  /** The heading it is listed under in the "Add command" picker. */
  readonly category?: string | null;
  /**
   * Shown beside the label in the "Add command" picker, and part of the option's name: where the command
   * already stands, for instance (#485). The filter does not search it. It is the app's text, so build the
   * commands again after each `customizeChange`, for every bar that shares the `connect` key.
   */
  readonly note?: string | null;
  /** Set (true or false) makes the command a toggle, shown pressed or not on every placement. */
  readonly pressed?: boolean | null;
  /** Stays focusable and in the menus, with `aria-disabled` (Q7). */
  readonly disabled?: boolean;
}

export interface ButtonBarButton {
  /** The placed command's `id`. */
  readonly command: string;
  /** A lower number stays visible longer; without one a button overflows first (Q5). */
  readonly priority?: number | null;
  /**
   * Makes the button a flyout: several placements behind one button, marked in its corner. A press runs the
   * first one, always; a right click, a hold by touch or the down arrow lists them all. `command` is then the
   * first one's, as `applyButtonBarChange` keeps it. With one placement it is an ordinary button, and with
   * none it shows only in customize mode. A flyout holds no flyouts.
   */
  readonly flyout?: readonly ButtonBarButton[] | null;
}

export interface ButtonBarGroup {
  /** The group's accessible name, and its heading in the "More" menu and in customize mode. */
  readonly label: string;
  readonly buttons: readonly ButtonBarButton[];
  /**
   * Set (true or false) shows the group's name above its buttons in a `stack` bar, as a button that folds them
   * away. The app owns the state: set it in your `groupFold` handler. Any other bar shows the buttons.
   */
  readonly folded?: boolean | null;
}

/** What holds placements: a group, or a flyout in one. */
export type ButtonBarList = ButtonBarGroup | ButtonBarButton;

/** What a button shows: its icon, its label, or both. The label is the accessible name either way. */
export type ButtonBarDisplay = 'icon' | 'text' | 'icon-text';

export type ButtonBarMode = 'use' | 'customize';

export interface ButtonBarOrigin<L> {
  readonly list: L;
  readonly index: number;
}

/**
 * One change the user made in customize mode (#483 D7, Q11). The bar applies nothing: apply it with
 * `applyButtonBarChange`, to every bar that shares the `connect` key (a move can leave one bar and
 * join another), or record it against your preset. A button's list is a group, or a flyout.
 */
export type ButtonBarChange =
  | {
      readonly type: 'move';
      readonly kind: 'button';
      readonly item: ButtonBarButton;
      readonly from: ButtonBarOrigin<ButtonBarList>;
      readonly to: ButtonBarOrigin<ButtonBarList>;
    }
  | {
      readonly type: 'move';
      readonly kind: 'group';
      readonly item: ButtonBarGroup;
      readonly from: ButtonBarOrigin<readonly ButtonBarGroup[]>;
      readonly to: ButtonBarOrigin<readonly ButtonBarGroup[]>;
    }
  | { readonly type: 'button-add'; readonly command: string; readonly to: ButtonBarOrigin<ButtonBarList> }
  | { readonly type: 'button-remove'; readonly item: ButtonBarButton; readonly from: ButtonBarOrigin<ButtonBarList> }
  /** A button becomes a flyout that holds it. */
  | { readonly type: 'flyout-add'; readonly item: ButtonBarButton; readonly from: ButtonBarOrigin<ButtonBarGroup> }
  /** A flyout makes way for the buttons in it. */
  | { readonly type: 'flyout-remove'; readonly item: ButtonBarButton; readonly from: ButtonBarOrigin<ButtonBarGroup> }
  | { readonly type: 'group-add'; readonly label: string; readonly to: ButtonBarOrigin<readonly ButtonBarGroup[]> }
  | { readonly type: 'group-rename'; readonly item: ButtonBarGroup; readonly label: string }
  | { readonly type: 'group-remove'; readonly item: ButtonBarGroup; readonly from: ButtonBarOrigin<readonly ButtonBarGroup[]> }
  | { readonly type: 'reset' };

/** A use-mode press on a placed command. */
export interface ButtonBarClick {
  readonly command: ButtonBarCommand;
  readonly button: ButtonBarButton;
  readonly group: ButtonBarGroup;
}

/** A press on the name of a group that folds: what it asks for. */
export interface ButtonBarFold {
  readonly group: ButtonBarGroup;
  readonly folded: boolean;
}

/** Every string the bar shows or speaks (F10); pass a partial set over `DEFAULT_BUTTON_BAR_MESSAGES`. */
export interface ButtonBarMessages {
  readonly more: string;
  /** The last line of a flyout's tooltip: how to open its list. */
  readonly flyoutHint: string;
  /** A flyout's list, named after its first command. */
  readonly flyoutName: (command: string) => string;
  readonly makeFlyout: string;
  readonly removeFlyout: string;
  /** The keyboard help a customize-mode button is described by, shown while keyboard focus is on one. */
  readonly instructions: string;
  /** The question "Reset" asks in place while `changed`; its buttons are `reset` and `cancel`. */
  readonly confirmReset: string;
  readonly moveTo: (group: string, bar: string | null) => string;
  readonly moveWithKeys: string;
  readonly remove: string;
  readonly rename: string;
  readonly groupName: string;
  readonly emptyName: string;
  readonly removeGroup: string;
  readonly confirmRemoveGroup: (group: string, count: number) => string;
  readonly confirm: string;
  readonly cancel: string;
  readonly addCommand: (group: string) => string;
  readonly addGroup: string;
  readonly reset: string;
  readonly done: string;
  readonly filter: string;
  readonly noCommands: string;
  readonly uncategorized: string;
  readonly added: (command: string, group: string) => string;
  readonly removed: (command: string, group: string) => string;
  readonly flyoutAdded: (command: string) => string;
  readonly flyoutRemoved: (command: string) => string;
  readonly groupAdded: (group: string) => string;
  readonly groupRenamed: (group: string) => string;
  readonly groupRemoved: (group: string) => string;
  readonly wasReset: string;
  /** The moves' own strings, over the sortable engine's defaults. */
  readonly sortable: Partial<SortableMessages> | null;
}

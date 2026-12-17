export type DockLayoutNode = DockSplitNode | DockStackNode;

export interface DockSplitNode {
  kind: 'split';
  direction: 'horizontal' | 'vertical';
  /**
   * Relative sizes for the split children. Values do not need to sum to 100; they are treated as flex weights.
   * Leave them out and the dock fits each child whose panes have a `size` (#493), then writes the weights back.
   */
  sizes?: number[];
  children: DockLayoutNode[];
}

export interface DockStackNode {
  kind: 'stack';
  /**
   * Unique pane names that should appear as tabs.
   */
  panes: string[];
  /**
   * Optional pane name that should be active when the layout is rendered.
  */
  activePane?: string;
  /**
   * The stack's panes in the order they were last used, newest first, written by the dock when the
   * user switches tabs (#487). When the active pane goes, the most recent one left takes its place;
   * without it, the next tab does. Leave it out of a layout you build yourself.
   */
  recent?: string[];
}

/**
 * Where a floating window stands, in CSS pixels. A missing `width` or `height`
 * is **auto**: the window takes its content's size on that axis (#474 D16)
 * until the user resizes it, which writes pixels.
 */
export interface DockFloatingPaneBounds {
  left: number;
  top: number;
  width?: number;
  height?: number;
}

export interface DockFloatingStackLayout {
  /**
   * Optional developer supplied identifier that can be used to recognize a floating pane instance.
   */
  id?: string;
  /**
   * Absolute coordinates (in CSS pixels) describing where the floating pane should appear.
   */
  bounds: DockFloatingPaneBounds;
  /**
   * Optional z-index override for the floating pane body. Higher values appear above lower ones.
   */
  zIndex?: number;
  /**
   * Root layout rendered inside the floating window.
   */
  root: DockLayoutNode | null;
  /**
   * Pane that should surface in the floating window header.
   */
  activePane?: string;
  /**
   * A floating toolbar: the tray slot it last stood in. Double-clicking its caption docks it back there.
   */
  tray?: DockTraySlot;
  /**
   * The window fills the docked area, inside the toolbar trays (#507 D7). `bounds` stay where they were: they are
   * what restoring gives back. Never on a toolbar window.
   */
  maximized?: boolean;
}

/** The four edges of the dock that hold toolbar trays. */
export type DockTraySide = 'top' | 'bottom' | 'left' | 'right';

/** One row (band) of a tray: toolbars side by side, in order. */
export interface DockToolbarRow {
  panes: string[];
}

/** The toolbar trays, from the outer row inwards. An absent or empty side takes no space. */
export type DockToolbarTrays = Partial<Record<DockTraySide, DockToolbarRow[]>>;

/** A place in a tray: the row, and the index in that row. */
export interface DockTraySlot {
  side: DockTraySide;
  row: number;
  index: number;
}

/**
 * Where a closed pane stood, so reopening it puts it back (#474 D15). A closed
 * pane keeps a list of these, tried in order; an anchor whose reference pane
 * is no longer open is skipped.
 */
export type DockPaneAnchor =
  /** Join the stack this (open) pane is in. */
  | { kind: 'stack'; with: string }
  /** Dock beside this (open) pane's column or row, taking `share` of it. */
  | { kind: 'beside'; pane: string; zone: 'left' | 'right' | 'top' | 'bottom'; share?: number }
  /** A floating window at these bounds. */
  | { kind: 'floating'; bounds: DockFloatingPaneBounds }
  /** A toolbar's tray slot. */
  | ({ kind: 'tray' } & DockTraySlot)
  /** Auto-hidden on this side (#494 D5): with the group holding `with` if it is still there, else a group of its own. */
  | { kind: 'autoHidden'; side: DockTraySide; with?: string };

export interface DockClosedPane {
  pane: string;
  at: DockPaneAnchor[];
}

/**
 * A tool stack auto-hidden along one side of the docked area (#494 D1, D2): a tab per pane on that side's strip,
 * and a slide-out over the docked area while one is opened. The whole stack hides and pins together.
 */
export interface DockAutoHiddenGroup {
  side: DockTraySide;
  /** The stack's panes, in tab order. */
  panes: string[];
  activePane?: string;
  /** Where the stack stood, best first. Pinning puts it back at the first that holds, else along `side`. */
  at: DockPaneAnchor[];
  /** The slide-out's extent across its side, as a share of the docked area (0 to 1). */
  share?: number;
}

export interface DockLayout {
  root: DockLayoutNode | null;
  floating?: DockFloatingStackLayout[];
  toolbars?: DockToolbarTrays;
  closed?: DockClosedPane[];
  /** Tool stacks auto-hidden along the docked area's sides (#494), in the order they were hidden. */
  autoHidden?: DockAutoHiddenGroup[];
  /**
   * An auto-hidden pane to slide out once (#494 D14): `showDockPane` writes it. The dock consumes it and never
   * writes it back, so a layout that is stored and read again opens nothing.
   */
  reveal?: string;
  /**
   * A docked pane whose stack fills the docked area (#507 D1, D2): the rest of `root` is hidden and stays as it is,
   * weights and active tabs included. Restoring clears it. Dropped when the pane is not in `root`.
   */
  maximized?: string;
}

export interface DockLayoutSnapshot {
  root: DockLayoutNode | null;
  floating: DockFloatingStackLayout[];
  /** The toolbar trays. Absent when every tray is empty. */
  toolbars?: DockToolbarTrays;
  /** Where each closed pane stood. Absent when nothing is remembered. */
  closed?: DockClosedPane[];
  /** The auto-hidden tool stacks. Absent when none is hidden. */
  autoHidden?: DockAutoHiddenGroup[];
  /** An auto-hidden pane to slide out once; see `DockLayout.reveal`. Normalizing drops it. */
  reveal?: string;
  /** The docked pane whose stack is maximised; see `DockLayout.maximized`. Absent when none is. */
  maximized?: string;
}

/** How a pane looks and behaves (#474 D6). */
export type DockPaneKind = 'document' | 'tool' | 'toolbar';

/**
 * Per-pane options, set by code through the `panes` input and never part of
 * the layout (#474 D5): a persisted layout carries no display strings.
 */
export interface DockPaneOptions {
  /** The pane's caption. Falls back to the pane name. */
  title?: string;
  /** `document` (default): tabs on top. `tool`: a compact caption, tabs at the bottom. `toolbar`: lives in a tray, moved by a thumb. */
  kind?: DockPaneKind;
  /** `false`: no × closes it, and `closeDockPane` refuses it. Default `true`. */
  closable?: boolean;
  /** `false`: never dragged, by tab, caption, thumb or handle, nor moved with the keyboard. Others may still dock beside it. */
  movable?: boolean;
  /** `false`: never floated. */
  floatable?: boolean;
  /** `none`: alone in its stack, the pane shows no tab strip and no frame. */
  chrome?: 'default' | 'none';
  /**
   * Where the pane starts along the split it joins (#493): `auto` is its content's extent, a number px. The dock
   * fits it once, when it docks there or when a layout's split has no `sizes`; after that the user resizes it like
   * any other. To pin an extent, give it the same minimum and maximum.
   */
  size?: 'auto' | number;
  /** The narrowest it may be made, in px, wherever it is docked. A column is as narrow as its widest pane allows. */
  minWidth?: number;
  /** The widest it may be made, in px. */
  maxWidth?: number;
  /** The lowest it may be made, in px. */
  minHeight?: number;
  /** The tallest it may be made, in px. */
  maxHeight?: number;
  /**
   * `false`: the pane is always pinned, and a stack holding it has no auto-hide button (#494 D15). Only a tool pane
   * auto-hides, so it defaults to `true` for `kind: 'tool'` and means nothing for the other kinds.
   */
  canAutoHide?: boolean;
  /**
   * `false`: the pane never takes the dock's room (#507 D5): no double-click, menu item or shortcut maximises a stack
   * or window holding it, and `maximizeDockPane` refuses it. Default `true`; a toolbar never maximises.
   */
  maximizable?: boolean;
  /**
   * `true`: the caption shows a maximise / restore button while this pane is in front (#507 D5, Q2): a tool's
   * caption, a floating window's caption, or a document stack's tab row. Default `false`: the double-click, the
   * context menu and Shift+Alt+Enter still work. `maximizable: false` wins.
   */
  maximizeButton?: boolean;
}

/** The `panes` input. */
export type DockPanesOptions = Record<string, DockPaneOptions>;

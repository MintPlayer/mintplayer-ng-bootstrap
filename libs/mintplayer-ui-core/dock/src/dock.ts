import { DRAG_HOLD_ATTR } from '@mintplayer/ui-core/drag';
import { hydratedAttr } from '@mintplayer/ui-core/store';
import type { SplitterResizeEventDetail } from '@mintplayer/ui-core/splitter';
import type {
  DockFloatingPaneBounds,
  DockFloatingStackLayout,
  DockLayoutNode,
  DockLayoutSnapshot,
  DockPaneKind,
  DockPanesOptions,
  DockStackNode,
  DockTraySide,
} from './dock-layout';
import {
  clampBoundsToHost,
  collectPaneNames,
  dockNodeBounds,
  dockPaneAllows,
  dockPaneKind,
  dockPaneOptions,
  dockPaneTitle,
  dockSplitConstraints,
  dockSplitSignature,
  dockStackAutoHideSide,
  dockCoveringWindow,
  dockStackCanMaximize,
  dockWindowCanMaximize,
  findStackContainingPane,
  floatingZIndex,
  isDockWindowCovered,
  forEachStack,
  formatPath,
  isToolStack,
  isToolbarWindow,
  paneOrientation,
  resolveFloatingBox,
  trayOrientation,
  type DockOrientation,
  type DockPath,
  type DropZone,
  type FloatingResizeEdges,
} from './core';

/**
 * The dock's pure half (PRD #437 D10): the attribute bags and the tree the
 * templates render, computed from the layout snapshot, the pane options and
 * the core's visual state. Nothing here touches the DOM; `dock.core.ts`
 * measures, hit-tests and commits.
 */

export const DOCK_SCOPE = 'dock';

export type DockBag = Record<string, string | number | boolean | null>;

/** Every string the dock shows or speaks. `{name}` placeholders are filled in. */
export interface DockLabels {
  /** The region's name when the consumer gives no `aria-label`. */
  dock: string;
  floatingTitle: string;
  /** `{titles}`: every pane the × closes, as a localized list. */
  close: string;
  /** `{edge}`: `top`, `bottom-left`, ... */
  resizeEdge: string;
  /** `{edge}` */
  resizeCorner: string;
  intersection: string;
  emptyTab: string;
  emptyStack: string;
  dropTop: string;
  dropLeft: string;
  dropCenter: string;
  dropRight: string;
  dropBottom: string;
  /** The four edge guides (#474 D17). */
  edgeTop: string;
  edgeRight: string;
  edgeBottom: string;
  edgeLeft: string;
  /** The dock's sides, as announcements name them. */
  sideTop: string;
  sideRight: string;
  sideBottom: string;
  sideLeft: string;
  /** The middle of a stack, where a pane joins it as a tab, as move mode names it with the sides (#492 D6). */
  zoneCenter: string;
  /** `{title}` */
  moveMode: string;
  moveCancelled: string;
  /** `{title}` */
  tornOff: string;
  /** `{title}`, `{zone}` */
  docked: string;
  /** `{title}`, `{side}` */
  dockedEdge: string;
  /** `{title}` */
  moveFailed: string;
  /** `{titles}` */
  closed: string;
  /** `{label}`, `{position}`, `{count}` */
  candidate: string;
  float: string;
  /** `{zone}`, `{titles}` */
  candidateZone: string;
  /** The tool caption's title button. `{title}` */
  movePane: string;
  /** A toolbar's thumb. `{title}` */
  moveToolbar: string;
  /** `{title}` */
  toolbarMoveMode: string;
  /** `{title}`, `{side}` */
  toolbarDocked: string;
  /** An arrow key in toolbar move mode. `{title}`, `{side}`, `{row}`, `{position}`, `{count}` */
  toolbarMoved: string;
  /** Between the titles of a window's stacks in its caption. */
  captionSeparator: string;
  /** A docked tool caption's button that auto-hides its stack (#494 D13). `{title}` */
  autoHide: string;
  /** The slide-out's button that pins its stack back. `{title}` */
  pin: string;
  /** `{title}`, `{side}` */
  autoHidden: string;
  /** `{title}` */
  pinned: string;
  /** A strip of auto-hidden panes. `{side}` */
  autoHideStrip: string;
  /** The slide-out's resizer. `{title}` */
  resizeSlideOut: string;
  /** The button that maximises a stack or a window (#507 D5); the label says what the press does. `{title}` */
  maximize: string;
  /** The same button while it is maximised. `{title}` */
  restore: string;
  /** `{title}` */
  maximized: string;
  /** `{title}` */
  restored: string;
  /** The context menu of a tab or caption (#507 D8). `{title}` */
  paneMenu: string;
  /** The context menu's items (#507 Q6). */
  menuMaximize: string;
  menuRestore: string;
  menuMove: string;
  menuFloat: string;
  menuAutoHide: string;
  menuClose: string;
  /** BCP 47 tag for lists of titles ("Draw, Modify and Organise"); empty: the dock's `lang`, else English. */
  locale: string;
}

export const DOCK_LABELS: DockLabels = {
  dock: 'Dock layout',
  floatingTitle: 'Floating Pane',
  close: 'Close {titles}',
  resizeEdge: 'Resize pane edge {edge}',
  resizeCorner: 'Resize pane corner {edge}',
  intersection: 'Resize split intersection',
  emptyTab: '(empty)',
  emptyStack: 'No panes configured',
  dropTop: 'Dock to top',
  dropLeft: 'Dock to left',
  dropCenter: 'Dock to center',
  dropRight: 'Dock to right',
  dropBottom: 'Dock to bottom',
  edgeTop: 'Dock along the top edge',
  edgeRight: 'Dock along the right edge',
  edgeBottom: 'Dock along the bottom edge',
  edgeLeft: 'Dock along the left edge',
  sideTop: 'top',
  sideRight: 'right',
  sideBottom: 'bottom',
  sideLeft: 'left',
  zoneCenter: 'center',
  moveMode:
    'Move mode for pane {title}. Press T, R, B, or L to dock to top, right, bottom, or left of the current stack, Shift with T, R, B or L to dock along that outer edge, F to float, arrow keys to cycle drop targets, Enter to commit, Escape to cancel.',
  moveCancelled: 'Move cancelled.',
  tornOff: 'Pane {title} torn off into a floating window.',
  docked: 'Pane {title} docked to {zone}.',
  dockedEdge: 'Pane {title} docked along the {side} edge.',
  moveFailed: 'Move failed. Pane {title} was not moved.',
  closed: 'Closed {titles}.',
  candidate: '{label}, option {position} of {count}.',
  float: 'Float',
  candidateZone: '{zone} of {titles}',
  movePane: 'Move pane: {title}',
  moveToolbar: 'Move toolbar: {title}',
  toolbarMoveMode:
    'Move mode for toolbar {title}. Press T, B, L or R to move it to the top, bottom, left or right tray, F to float it, the arrow keys to move it along its row or to the next row, Enter to finish, Escape to cancel.',
  toolbarDocked: 'Toolbar {title} moved to the {side} tray.',
  toolbarMoved: 'Toolbar {title}: {side} tray, row {row}, position {position} of {count}.',
  captionSeparator: ' · ',
  autoHide: 'Auto-hide {title}',
  pin: 'Pin {title}',
  autoHidden: '{title} auto-hidden, {side}.',
  pinned: '{title} pinned.',
  autoHideStrip: 'Auto-hidden panes, {side}',
  resizeSlideOut: 'Resize {title}',
  maximize: 'Maximize {title}',
  restore: 'Restore {title}',
  maximized: '{title} maximized.',
  restored: '{title} restored.',
  paneMenu: '{title}',
  menuMaximize: 'Maximize',
  menuRestore: 'Restore',
  menuMove: 'Move',
  menuFloat: 'Float',
  menuAutoHide: 'Auto-hide',
  menuClose: 'Close',
  locale: '',
};

/** Fill a label's `{name}` placeholders. */
export function dockLabel(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

type ListFormatConstructor = new (locale?: string, options?: { type?: string; style?: string }) => { format(items: readonly string[]): string };

/**
 * Titles as one localized list, "Draw, Modify and Organise" (#474 D2). An
 * empty locale is English, the default labels' language, never the runtime's:
 * that one differs between a server and a browser, and from the labels.
 */
export function dockList(items: readonly string[], locale: string): string {
  const ListFormat = (Intl as unknown as { ListFormat?: ListFormatConstructor }).ListFormat;
  if (!ListFormat || items.length < 2) return items.join(', ');
  try {
    return new ListFormat(locale || 'en', { type: 'conjunction', style: 'long' }).format(items);
  } catch {
    return items.join(', ');
  }
}

export function dockSideLabel(labels: DockLabels, side: DockTraySide): string {
  return { top: labels.sideTop, right: labels.sideRight, bottom: labels.sideBottom, left: labels.sideLeft }[side];
}

/** The eight floating-window resize handles, in render order. */
export const FLOATING_RESIZERS: readonly { readonly edge: string; readonly edges: FloatingResizeEdges }[] = [
  { edge: 'top-left', edges: { horizontal: 'left', vertical: 'top' } },
  { edge: 'top', edges: { horizontal: 'none', vertical: 'top' } },
  { edge: 'top-right', edges: { horizontal: 'right', vertical: 'top' } },
  { edge: 'right', edges: { horizontal: 'right', vertical: 'none' } },
  { edge: 'bottom-right', edges: { horizontal: 'right', vertical: 'bottom' } },
  { edge: 'bottom', edges: { horizontal: 'none', vertical: 'bottom' } },
  { edge: 'bottom-left', edges: { horizontal: 'left', vertical: 'bottom' } },
  { edge: 'left', edges: { horizontal: 'left', vertical: 'none' } },
];

export function floatingResizeEdges(edge: string | null | undefined): FloatingResizeEdges | null {
  return FLOATING_RESIZERS.find((r) => r.edge === edge)?.edges ?? null;
}

/** The joystick's 3x3 grid, row by row; null cells are spacers. */
export const JOYSTICK_CELLS: readonly (DropZone | null)[] = [null, 'top', null, 'left', 'center', 'right', null, 'bottom', null];

const JOYSTICK_GLYPHS: Record<DropZone, string> = { top: '↑', left: '←', center: '•', right: '→', bottom: '↓' };

/** The edge guides, clockwise from the top (#474 D17). */
export const DOCK_EDGE_SIDES: readonly DockTraySide[] = ['top', 'right', 'bottom', 'left'];

const EDGE_GLYPHS: Record<DockTraySide, string> = { top: '⇡', right: '⇢', bottom: '⇣', left: '⇠' };

export function isDropZone(value: string | null | undefined): value is DropZone {
  return value === 'left' || value === 'right' || value === 'top' || value === 'bottom' || value === 'center';
}

export function isTraySide(value: string | null | undefined): value is DockTraySide {
  return value === 'left' || value === 'right' || value === 'top' || value === 'bottom';
}

/* ----- titles ----- */

const activeOf = (stack: DockStackNode): string => (stack.activePane && stack.panes.includes(stack.activePane) ? stack.activePane : stack.panes[0]);

const stacksOf = (node: DockLayoutNode | null): DockStackNode[] => {
  const stacks: DockStackNode[] = [];
  forEachStack(node, (stack) => {
    if (stack.panes.length > 0) stacks.push(stack);
  });
  return stacks;
};

/**
 * A floating window's caption (#474 D2): the active pane of each of its
 * stacks, joined with the caption separator. One stack shows its active pane.
 */
export function floatingTitle(window: DockFloatingStackLayout | undefined, panes: DockPanesOptions | null | undefined, labels: DockLabels): string {
  const titles = stacksOf(window?.root ?? null).map((stack) => dockPaneTitle(panes, activeOf(stack)));
  return titles.length > 0 ? titles.join(labels.captionSeparator) : labels.floatingTitle;
}

/**
 * What a floating window's × closes: the active pane when the window is one
 * tool stack (its chrome is that stack's caption, #474 D8), every pane in it
 * otherwise (D2).
 */
export function floatingClosesPanes(window: DockFloatingStackLayout, panes: DockPanesOptions | null | undefined): string[] {
  const root = window.root;
  if (root?.kind === 'stack' && isToolStack(root, panes)) return [activeOf(root)];
  return collectPaneNames(root);
}

/* ----- ids ----- */

const slug = (value: string, fallback: string) => {
  const raw = value.replace(/[^a-zA-Z0-9_-]/g, '-');
  return raw.length > 0 ? raw : fallback;
};

export function dockPathSlug(path: DockPath): string {
  const base = path.segments.length ? path.segments.join('-') : 'root';
  return path.type === 'floating' ? `f${path.index}-${base}` : base;
}

export function dockTabId(rootId: string, path: DockPath, pane: string): string {
  return `${rootId}-tab-${dockPathSlug(path)}-${slug(pane, 'pane')}`;
}

export function dockPanelId(rootId: string, path: DockPath, pane: string): string {
  return `${rootId}-panel-${dockPathSlug(path)}-${slug(pane, 'pane')}`;
}

/* ----- visual state ----- */

/** A crossing of two dividers, measured by the core and rendered as a handle. */
export interface DockIntersection {
  readonly key: string;
  /** Dock-relative px. */
  readonly x: number;
  readonly y: number;
  /** JSON of the divider pairs the handle drives. */
  readonly pairs: string;
  /** The vertical divider's position, as a percent of the dock's width. */
  readonly valueNow: number;
}

export interface DockRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface DockSize {
  readonly width: number;
  readonly height: number;
}

/** A floating window's rendered size, and the panes it held then. */
export interface DockMeasuredSize extends DockSize {
  readonly panes: string;
}

export interface DockJoystick {
  readonly left: number;
  readonly top: number;
  readonly z: number;
  readonly path: string;
  readonly zone: DropZone | null;
  /** The empty main area: only `center` is offered. */
  readonly centerOnly: boolean;
}

/** An in-header tab drag: the dragged tab leaves the strip and a placeholder takes slot `index`. */
export interface DockHeaderDrag {
  readonly path: string;
  readonly pane: string;
  readonly index: number;
  readonly width: number;
}

export interface DockVisualState {
  readonly intersections: readonly DockIntersection[];
  readonly resizingIntersection: string | null;
  readonly indicator: (DockRect & { readonly z: number }) | null;
  readonly joystick: DockJoystick | null;
  /** The floating window under a drag: transparent to hit-testing. */
  readonly draggingFloating: number | null;
  /** Live bounds and stacking of a floating window under a drag or resize, committed at the end. */
  readonly floatingLive: { readonly index: number; readonly bounds: DockFloatingPaneBounds; readonly z: number } | null;
  readonly resizingFloating: { readonly index: number; readonly edge: string } | null;
  readonly headerDrag: DockHeaderDrag | null;
  /** The tab id under a touch long-press. */
  readonly pressing: string | null;
  readonly hostSize: DockSize | null;
  /** Each floating window's rendered size, by index: what the clamp uses for an auto axis (#474 D16). */
  readonly floatingSizes: readonly (DockMeasuredSize | null)[];
  /** The toolbars shrunk in a full row (#474 D10). */
  readonly overflowing: readonly string[];
  /** The edge guides show during a pane or window drag (#474 D17). */
  readonly edgeGuides: boolean;
  readonly edgeSide: DockTraySide | null;
  /** The toolbar in keyboard move mode. */
  readonly toolbarMoving: string | null;
  /**
   * Panes whose stack has just entered a split and starts at its `size` (#493 D2): the splitter sizes it
   * for one frame, the dock reads that back as a weight, and the pane leaves the list.
   */
  readonly fitting: readonly string[];
  /** The auto-hidden pane whose slide-out is open (#494 D9: one at a time). */
  readonly autoHideOpen: string | null;
  /** The slide-out's share across its side while its resizer is dragged; committed at the end. */
  readonly autoHideShare: number | null;
  /** The strip tab focused last: its strip's Tab stop while no pane of that strip is open. */
  readonly autoHideStop: string | null;
  /** The open context menu (#507 D8, S5), or null. */
  readonly menu: DockMenuState | null;
}

/** A context menu the dock opened for a pane's tab or caption (#507 S5). */
export interface DockMenuState {
  readonly pane: string;
  /** Where it opens, in the root's padding box: the sheet keeps it inside. */
  readonly x: number;
  readonly y: number;
  /** The item in focus: the menu's one Tab stop. */
  readonly active: number;
}

/** A context menu's commands (#507 Q6), in the order it lists them. */
export type DockMenuCommand = 'maximize' | 'restore' | 'move' | 'float' | 'autoHide' | 'close';

export const DOCK_VISUAL_IDLE: DockVisualState = {
  intersections: [],
  resizingIntersection: null,
  indicator: null,
  joystick: null,
  draggingFloating: null,
  floatingLive: null,
  resizingFloating: null,
  headerDrag: null,
  pressing: null,
  hostSize: null,
  floatingSizes: [],
  overflowing: [],
  edgeGuides: false,
  edgeSide: null,
  toolbarMoving: null,
  fitting: [],
  autoHideOpen: null,
  autoHideShare: null,
  autoHideStop: null,
  menu: null,
};

/* ----- the rendered tree ----- */

export type DockStyle = Record<string, string>;

export interface DockTabView {
  readonly key: string;
  readonly title: string;
  readonly placeholder: boolean;
  /** The tab and its ×, together (#487); a placeholder has neither and renders `bag` alone. */
  readonly item: DockBag;
  readonly bag: DockBag;
  /** Null when the pane may not close, and in a tool stack, whose caption has the ×. */
  readonly close: DockBag | null;
  readonly style: DockStyle;
}

/** The tool look's caption bar (#474 D8): a title button that moves the pane, and a × for the active pane. */
export interface DockCaptionView {
  readonly bag: DockBag;
  readonly title: DockBag;
  readonly titleText: string;
  /**
   * Maximises or restores the stack (#507 D5): only on a docked stack that may maximise, while its pane in front asks
   * for the button (`maximizeButton`).
   */
  readonly maximize: DockBag | null;
  /** Auto-hides the stack (#494 D13): only on a docked tool stack in an outer zone whose panes may all hide. */
  readonly pin: DockBag | null;
  readonly close: DockBag | null;
}

/** One auto-hidden pane's tab on a strip (#494 D6): a disclosure button for the slide-out. */
export interface DockStripTabView {
  readonly key: string;
  readonly title: string;
  readonly bag: DockBag;
}

/** The auto-hidden panes along one side of the docked area, a group of tabs per stack. */
export interface DockStripView {
  readonly key: DockTraySide;
  readonly bag: DockBag;
  readonly groups: readonly { readonly key: string; readonly bag: DockBag; readonly tabs: readonly DockStripTabView[] }[];
}

/** The open auto-hidden pane, slid out over the docked area against its side (#494 D7, D8). */
export interface DockSlideOutView {
  readonly bag: DockBag;
  readonly style: DockStyle;
  readonly caption: DockBag;
  readonly title: DockBag;
  readonly titleText: string;
  readonly pin: DockBag;
  readonly close: DockBag | null;
  /** The panel; the core seats the pane's host in it. */
  readonly body: DockBag;
  readonly resizer: DockBag;
}

export interface DockStackView {
  /** The tool look's caption; null for a document stack, and for a window whose chrome is the caption. */
  readonly caption: DockCaptionView | null;
  /** False with one tool pane, and for a lone pane with `chrome: 'none'`: no tablist then. */
  readonly tabbed: boolean;
  readonly strip: DockBag;
  /**
   * The tablist, an empty element that owns the tabs by id: a tablist may hold nothing but tabs, so
   * one around the row would make each × invalid (#487, measured with axe).
   */
  readonly tablist: DockBag;
  readonly tabs: readonly DockTabView[];
  /**
   * A docked document stack's maximise button, at the end of its tab row and outside the strip that scrolls (#507
   * Q2); null elsewhere (a tool stack has it in its caption, a window in its chrome).
   */
  readonly maximize: DockBag | null;
  /** The panel; its pane host is re-seated into it by the core, so the template renders it empty. */
  readonly body: DockBag;
  readonly empty: string | null;
}

export interface DockSplitChildView {
  readonly key: string;
  readonly node: DockNodeView;
  /** The splitter panel's own size and limits, from the panes (#474 D14). */
  readonly size: 'auto' | number | null;
  readonly minSize: number | null;
  readonly maxSize: number | null;
}

/**
 * One layout node: `.dock-split` around a splitter, or `.dock-stack` with its
 * tablist. The split's fields are flat and never null (a stack has no
 * children and inert handlers) because a front reads them inside closures,
 * where a narrowed `split` would be lost.
 */
export interface DockNodeView {
  readonly bag: DockBag;
  readonly split: boolean;
  readonly direction: 'horizontal' | 'vertical';
  readonly minPaneSize: number;
  readonly children: readonly DockSplitChildView[];
  readonly onResizeEnd: (detail: SplitterResizeEventDetail) => void;
  readonly onResizing: (detail: SplitterResizeEventDetail) => void;
  readonly stack: DockStackView | null;
}

/** A toolbar in a tray or a floating toolbar window (#474 D10, D11): a thumb, then the content's host. */
export interface DockToolbarView {
  readonly key: string;
  readonly bag: DockBag;
  readonly style: DockStyle;
  readonly thumb: DockBag;
  readonly body: DockBag;
}

export interface DockTrayView {
  readonly key: DockTraySide;
  readonly bag: DockBag;
  readonly rows: readonly { readonly key: string; readonly bag: DockBag; readonly toolbars: readonly DockToolbarView[] }[];
}

export interface DockFloatingView {
  readonly key: string;
  readonly bag: DockBag;
  readonly style: DockStyle;
  readonly chrome: DockBag;
  /**
   * A window that is one tool stack: its chrome is the stack's caption (#474
   * D8), so its title is the button that moves the pane, as the caption's is.
   */
  readonly titleButton: boolean;
  readonly title: DockBag;
  readonly titleText: string;
  /** Maximises or restores the window (#507 D5): while its pane in front asks for the button. */
  readonly maximize: DockBag | null;
  /** Null when anything it would close may not close (#474 D7). */
  readonly close: DockBag | null;
  readonly content: DockBag;
  readonly node: DockNodeView | null;
  /** A floating toolbar window's one toolbar. */
  readonly toolbar: DockToolbarView | null;
  readonly resizers: readonly { readonly key: string; readonly bag: DockBag }[];
}

/** A context menu (#507 S5): `role="menu"` with a `menuitem` per command. */
export interface DockMenuView {
  readonly bag: DockBag;
  readonly style: DockStyle;
  readonly items: readonly { readonly key: DockMenuCommand; readonly bag: DockBag; readonly text: string }[];
}

/** A pane's content host, made by the core. */
export interface DockPaneHost {
  readonly name: string;
  readonly host: HTMLElement;
}

/** What the `pane` slot gets (#474 D18). */
export interface DockPaneView extends DockPaneHost {
  readonly kind: DockPaneKind;
  readonly floating: boolean;
  /** Shown: the active pane of its stack, or a toolbar. */
  readonly active: boolean;
  readonly orientation: DockOrientation;
  readonly overflowing: boolean;
}

export interface DockView {
  readonly root: DockBag;
  /** The top and left trays: before the docked area, in reading order. */
  readonly traysBefore: readonly DockTrayView[];
  readonly docked: DockBag;
  /** The strips of auto-hidden panes inside the docked area (#494 D6), top and left: before the tree in reading order. A side with none has no strip. */
  readonly stripsBefore: readonly DockStripView[];
  /** The right and bottom strips. */
  readonly stripsAfter: readonly DockStripView[];
  /** The open slide-out, or null. */
  readonly slideOut: DockSlideOutView | null;
  readonly dockedNode: DockNodeView | null;
  /** The right and bottom trays. */
  readonly traysAfter: readonly DockTrayView[];
  readonly floatingLayer: DockBag;
  readonly floating: readonly DockFloatingView[];
  readonly edgeLayer: DockBag;
  readonly edgeGuides: readonly { readonly key: string; readonly bag: DockBag; readonly glyph: string }[];
  readonly intersectionLayer: DockBag;
  readonly intersections: readonly { readonly key: string; readonly bag: DockBag; readonly style: DockStyle }[];
  readonly indicator: DockBag;
  readonly indicatorStyle: DockStyle;
  readonly joystick: DockBag;
  readonly joystickStyle: DockStyle;
  readonly joystickCells: readonly { readonly key: string; readonly button: boolean; readonly bag: DockBag; readonly glyph: string }[];
  /** The open context menu (#507 S5), or null. */
  readonly menu: DockMenuView | null;
  readonly live: DockBag;
  /** Where the core parks the hosts of panes nothing is showing; rendered empty and hidden. */
  readonly parking: DockBag;
  readonly announcement: string;
  readonly panes: readonly DockPaneView[];
}

export interface DockViewOptions {
  readonly id: string;
  readonly hydrated: boolean;
  readonly label: string | null;
  readonly labels: DockLabels;
  /** The locale for lists of titles: the labels' own, else the document's `lang`. */
  readonly locale: string;
  readonly layout: DockLayoutSnapshot;
  readonly panes: DockPanesOptions | null;
  readonly minPaneSize: number;
  readonly visual: DockVisualState;
  readonly announcement: string;
  readonly paneHosts: readonly DockPaneHost[];
  readonly onResizeEnd: (path: string, detail: SplitterResizeEventDetail) => void;
  readonly onResizing: (path: string) => void;
}

const px = (value: number) => `${value}px`;

const NOT_A_SPLIT = { split: false, direction: 'horizontal', children: [], onResizeEnd: () => undefined, onResizing: () => undefined } as const;

/** Beyond this index, every toolbar shrinks at the same (enormous) rate. */
const MAX_SHRINK_EXPONENT = 12;

function toolbarView(pane: string, index: number, orientation: DockOrientation, o: DockViewOptions): DockToolbarView {
  const title = dockPaneTitle(o.panes, pane);
  const move = dockLabel(o.labels.moveToolbar, { title });
  return {
    key: pane,
    bag: {
      class: 'dock-toolbar',
      role: 'group',
      'aria-label': title,
      'data-pane': pane,
      'data-orientation': orientation,
      'data-overflowing': o.visual.overflowing.includes(pane) ? 'true' : null,
      'data-moving': o.visual.toolbarMoving === pane ? 'true' : null,
    },
    // S3: the last toolbar of a full row gives way first, in CSS alone.
    style: { '--dock-shrink': String(1000 ** Math.min(index, MAX_SHRINK_EXPONENT)) },
    thumb: {
      type: 'button',
      class: 'dock-toolbar__thumb',
      'aria-label': move,
      title: move,
      'data-pane': pane,
      disabled: o.hydrated && dockPaneAllows(o.panes, pane, 'movable') ? null : true,
    },
    body: { class: 'dock-toolbar__body', 'data-dock-pane-body': pane },
  };
}

function trayView(side: DockTraySide, o: DockViewOptions): DockTrayView {
  const rows = o.layout.toolbars?.[side] ?? [];
  const orientation = trayOrientation(side);
  return {
    key: side,
    bag: { class: `dock-tray dock-tray--${side}`, 'data-side': side, 'data-orientation': orientation, 'data-empty': rows.length > 0 ? null : 'true' },
    rows: rows.map((row, r) => ({
      key: String(r),
      bag: { class: 'dock-tray__row', 'data-row': String(r) },
      toolbars: row.panes.map((pane, index) => toolbarView(pane, index, orientation, o)),
    })),
  };
}

/** Without a tab it is no tablist: the role needs one. */
const tablistBag = (tabIds: readonly string[]): DockBag =>
  tabIds.length > 0 ? { class: 'dock-stack__tablist', role: 'tablist', 'aria-owns': tabIds.join(' ') } : { class: 'dock-stack__tablist' };

/**
 * The maximise / restore button (#507 D5, §5.6): its label says what the press does, as the pin's does, so it carries
 * the state and needs no `aria-pressed`. `pane` is the pane in front; `title` names what it maximises.
 */
const maximizeBag = (cls: string, pane: string, title: string, maximized: boolean, o: DockViewOptions): DockBag => {
  const label = dockLabel(maximized ? o.labels.restore : o.labels.maximize, { title });
  return {
    type: 'button',
    class: `${cls} dock-maximize`,
    'aria-label': label,
    title: label,
    'data-pane': pane,
    'data-maximized': maximized ? 'true' : null,
    disabled: o.hydrated ? null : true,
  };
};

function stackView(node: DockStackNode, path: DockPath, o: DockViewOptions): DockNodeView {
  const pathStr = formatPath(path);
  const panes = Array.from(new Set(node.panes));
  const root = { class: 'dock-stack', 'data-path': pathStr };
  const flat = { ...NOT_A_SPLIT, minPaneSize: o.minPaneSize };
  if (panes.length === 0) {
    return {
      bag: root,
      ...flat,
      stack: {
        caption: null,
        tabbed: true,
        strip: { class: 'dock-stack__strip' },
        tablist: tablistBag([]),
        tabs: [{ key: '__empty__', title: o.labels.emptyTab, placeholder: true, item: {}, bag: { class: 'dock-tab-item dock-tab', 'aria-hidden': 'true' }, close: null, style: {} }],
        maximize: null,
        body: { class: 'dock-stack__pane' },
        empty: o.labels.emptyStack,
      },
    };
  }
  const active = panes.includes(node.activePane ?? '') ? (node.activePane as string) : panes[0];
  const activeTitle = dockPaneTitle(o.panes, active);
  const live = o.hydrated;
  const tool = isToolStack(node, o.panes);
  const bare = panes.length === 1 && dockPaneOptions(o.panes, active).chrome === 'none';
  // A window that is one tool stack shows its caption as the window chrome (#474 D8).
  const windowChrome = path.type === 'floating' && path.segments.length === 0;
  const tabbed = !bare && (!tool || panes.length > 1);
  const drag = o.visual.headerDrag?.path === pathStr ? o.visual.headerDrag : null;
  const tabs: DockTabView[] = panes
    .filter((pane) => pane !== drag?.pane)
    .map((pane) => {
      const tabId = dockTabId(o.id, path, pane);
      const selected = pane === active;
      const title = dockPaneTitle(o.panes, pane);
      const closeTab = dockLabel(o.labels.close, { titles: title });
      return {
        key: pane,
        title,
        placeholder: false,
        style: {},
        item: { class: `dock-tab-item${selected ? ' active' : ''}`, [DRAG_HOLD_ATTR]: '' },
        close:
          !tool && dockPaneAllows(o.panes, pane, 'closable')
            ? {
                type: 'button',
                class: 'dock-tab__close',
                'aria-label': closeTab,
                title: closeTab,
                tabindex: selected ? '0' : '-1',
                'data-pane': pane,
                disabled: live ? null : true,
              }
            : null,
        bag: {
          type: 'button',
          class: `dock-tab${selected ? ' active' : ''}`,
          id: tabId,
          role: 'tab',
          'aria-selected': selected ? 'true' : 'false',
          'aria-controls': dockPanelId(o.id, path, pane),
          tabindex: selected ? '0' : '-1',
          'data-pane': pane,
          'data-tab-id': tabId,
          'data-pressing': o.visual.pressing === tabId ? 'true' : null,
          disabled: live ? null : true,
        },
      };
    });
  if (drag) {
    const index = Math.max(0, Math.min(drag.index, tabs.length));
    tabs.splice(index, 0, {
      key: '__dock-placeholder__',
      title: dockPaneTitle(o.panes, drag.pane),
      placeholder: true,
      style: { '--dock-placeholder-width': px(drag.width) },
      item: {},
      bag: { class: 'dock-tab-item dock-tab dock-tab--placeholder', 'aria-hidden': 'true', 'data-placeholder': 'true' },
      close: null,
    });
  }
  const closeLabel = dockLabel(o.labels.close, { titles: activeTitle });
  const movable = dockPaneAllows(o.panes, active, 'movable');
  // Only a docked tool stack in an outer zone, whose panes may all hide, can auto-hide (#494 D3, D15).
  const hides = tool && path.type === 'docked' && dockStackAutoHideSide(o.layout.root, node, o.panes) !== null;
  const autoHideLabel = dockLabel(o.labels.autoHide, { title: activeTitle });
  // A docked stack fills the docked area while the layout names one of its panes (#507 D1, D6). Its button shows
  // while the pane in front asks for it and the stack may maximise; a window's is in its chrome.
  const maximized = path.type === 'docked' && o.layout.maximized !== undefined && panes.includes(o.layout.maximized);
  const maximizeButton =
    path.type === 'docked' && dockPaneOptions(o.panes, active).maximizeButton === true && dockStackCanMaximize(o.layout, node, o.panes);
  const caption: DockCaptionView | null =
    tool && !windowChrome
      ? {
          bag: { class: 'dock-caption', 'data-pane': active },
          title: {
            type: 'button',
            class: 'dock-caption__title',
            // A pane that stays put is named by its title: the press only says which pane (#486).
            'aria-label': movable ? dockLabel(o.labels.movePane, { title: activeTitle }) : null,
            title: activeTitle,
            'data-pane': active,
            'data-movable': movable ? null : 'false',
            disabled: live ? null : true,
          },
          titleText: activeTitle,
          maximize: maximizeButton ? maximizeBag('dock-caption__maximize', active, activeTitle, maximized, o) : null,
          pin: hides
            ? { type: 'button', class: 'dock-caption__pin', 'aria-label': autoHideLabel, title: autoHideLabel, 'data-pane': active, disabled: live ? null : true }
            : null,
          close: dockPaneAllows(o.panes, active, 'closable')
            ? { type: 'button', class: 'dock-caption__close', 'aria-label': closeLabel, title: closeLabel, 'data-pane': active, disabled: live ? null : true }
            : null,
        }
      : null;
  // A document stack's button ends its tab row, outside the strip that scrolls (#507 Q2).
  const rowButton = maximizeButton && !tool && tabbed;
  const classes = ['dock-stack', tool ? 'dock-stack--tool' : '', bare ? 'dock-stack--bare' : '', rowButton ? 'dock-stack--maximize' : '']
    .filter(Boolean)
    .join(' ');
  return {
    bag: { ...root, class: classes, 'data-active-pane': active, 'data-maximized': maximized ? 'true' : null },
    ...flat,
    stack: {
      caption,
      tabbed,
      strip: { class: 'dock-stack__strip' },
      tablist: tablistBag(tabs.filter((tab) => !tab.placeholder).map((tab) => String(tab.bag['id']))),
      tabs,
      maximize: rowButton ? maximizeBag('dock-stack__maximize', active, activeTitle, maximized, o) : null,
      body: tabbed
        ? {
            class: 'dock-stack__pane',
            role: 'tabpanel',
            id: dockPanelId(o.id, path, active),
            'aria-labelledby': dockTabId(o.id, path, active),
            'data-dock-pane-body': active,
          }
        : { class: 'dock-stack__pane', role: 'region', 'aria-label': activeTitle, 'data-dock-pane-body': active },
      empty: null,
    },
  };
}

function nodeView(node: DockLayoutNode, path: DockPath, o: DockViewOptions): DockNodeView {
  if (node.kind === 'stack') return stackView(node, path, o);
  const pathStr = formatPath(path);
  const constraints = dockSplitConstraints(node, o.panes, o.minPaneSize, o.visual.fitting);
  // A nested split the maximised stack sits in stops being its containing block, so the stack lifts over the whole
  // tree where it stands (#507 S1). The root split stays the one it fills.
  const onMaximizedPath =
    path.type === 'docked' && path.segments.length > 0 && o.layout.maximized !== undefined && collectPaneNames(node).includes(o.layout.maximized);
  return {
    // `data-children`: the core reads this split's DOM only while it shows this split (#498 D2).
    bag: {
      class: 'dock-split',
      'data-path': pathStr,
      'data-direction': node.direction,
      'data-children': dockSplitSignature(node),
      'data-maximized-path': onMaximizedPath ? 'true' : null,
    },
    stack: null,
    split: true,
    direction: node.direction,
    minPaneSize: o.minPaneSize,
    children: node.children.map((child, index) => {
      const c = constraints[index];
      return {
        key: String(index),
        node: nodeView(child, { ...path, segments: [...path.segments, index] }, o),
        size: c.size,
        // The splitter's own minimum is minPaneSize: only a larger one is the panel's own.
        minSize: c.minSize > o.minPaneSize ? c.minSize : null,
        maxSize: c.maxSize,
      };
    }),
    onResizeEnd: (detail) => o.onResizeEnd(pathStr, detail),
    onResizing: () => o.onResizing(pathStr),
  };
}

/** Which window a measured size belongs to: another one may take its place in the list. */
export const measuredPanes = (window: DockFloatingStackLayout): string => collectPaneNames(window.root).join('\n');

/** The size `window` was measured at, or null: never, or that was another window at its place in the list. */
export const measuredFloatingSize = (window: DockFloatingStackLayout, size: DockMeasuredSize | null | undefined): DockSize | null =>
  size && size.panes === measuredPanes(window) ? size : null;

/** Is an axis of the window left to its content? */
export const isAutoSized = ({ bounds }: DockFloatingStackLayout): boolean => bounds.width === undefined || bounds.height === undefined;

function floatingView(window: DockFloatingStackLayout, index: number, o: DockViewOptions): DockFloatingView {
  const path: DockPath = { type: 'floating', index, segments: [] };
  const pathStr = formatPath(path);
  const override = o.visual.floatingLive?.index === index ? o.visual.floatingLive : null;
  const intent = override ? override.bounds : window.bounds;
  const host = o.visual.hostSize;
  const measured = measuredFloatingSize(window, o.visual.floatingSizes[index]);
  const box = resolveFloatingBox(intent, measured);
  const bounds = host && host.width > 0 && host.height > 0 ? clampBoundsToHost(box, host) : box;
  // Without its size the clamp above cannot keep it inside. The sheet can, from the host's size (#485 D9).
  const measuring = !!host && host.width > 0 && host.height > 0 && isAutoSized(window) && !measured;
  const titleId = `${o.id}-floating-${index}-title`;
  const toolbar = isToolbarWindow(window, o.panes) && window.root?.kind === 'stack' ? window.root.panes[0] : null;
  const toolStack = !toolbar && window.root?.kind === 'stack' && isToolStack(window.root, o.panes) ? window.root : null;
  const tool = !!toolStack;
  const title = floatingTitle(window, o.panes, o.labels);
  const activeTool = toolStack ? activeOf(toolStack) : null;
  const movable = !!activeTool && dockPaneAllows(o.panes, activeTool, 'movable');
  const closing = floatingClosesPanes(window, o.panes);
  const closable = closing.length > 0 && closing.every((pane) => dockPaneAllows(o.panes, pane, 'closable'));
  const closeLabel = dockLabel(o.labels.close, { titles: dockList(closing.map((pane) => dockPaneTitle(o.panes, pane)), o.locale) });
  const resizing = o.visual.resizingFloating?.index === index ? o.visual.resizingFloating.edge : null;
  // A maximised window fills the docked area and keeps its bounds to restore to (#507 D7). The topmost one covers the
  // docked area and every window below it: those are inert (Q9).
  const maximized = window.maximized === true && !toolbar;
  const z = override ? override.z : floatingZIndex(window, index);
  const covered = isDockWindowCovered(o.layout, index);
  const front = window.activePane ?? (window.root ? collectPaneNames(window.root)[0] : undefined);
  const maximizeButton =
    !toolbar && front !== undefined && dockPaneOptions(o.panes, front).maximizeButton === true && dockWindowCanMaximize(o.layout, index, o.panes);
  const style: DockStyle = {
    '--dock-left': px(bounds.left),
    '--dock-top': px(bounds.top),
    '--dock-z': String(z),
  };
  // An auto axis has no custom property: the sheet sizes it from the content (#474 D16).
  if (intent.width !== undefined) style['--dock-width'] = px(bounds.width);
  if (intent.height !== undefined) style['--dock-height'] = px(bounds.height);
  if (host && measuring) {
    style['--dock-host-width'] = px(host.width);
    style['--dock-host-height'] = px(host.height);
  }
  return {
    key: pathStr,
    bag: {
      class: 'dock-floating',
      'data-path': pathStr,
      role: 'dialog',
      // A title that is a move button would name the dialog "Move pane: …".
      'aria-labelledby': activeTool ? null : titleId,
      'aria-label': activeTool ? title : null,
      'aria-modal': 'false',
      'data-kind': toolbar ? 'toolbar' : tool ? 'tool' : null,
      'data-auto-width': intent.width === undefined ? 'true' : null,
      'data-auto-height': intent.height === undefined ? 'true' : null,
      'data-measuring': measuring ? 'true' : null,
      'data-dragging': o.visual.draggingFloating === index ? 'true' : null,
      'data-maximized': maximized ? 'true' : null,
      inert: covered ? true : null,
    },
    style,
    chrome: { class: 'dock-floating__chrome' },
    titleButton: !!activeTool,
    title: activeTool
      ? {
          type: 'button',
          class: 'dock-floating__title',
          id: titleId,
          title,
          'aria-label': movable ? dockLabel(o.labels.movePane, { title }) : null,
          'data-pane': activeTool,
          'data-movable': movable ? null : 'false',
          disabled: o.hydrated ? null : true,
        }
      : { class: 'dock-floating__title', id: titleId, title },
    titleText: title,
    maximize: maximizeButton && front !== undefined ? maximizeBag('dock-floating__maximize', front, title, maximized, o) : null,
    close: closable
      ? { type: 'button', class: 'dock-floating__close', 'aria-label': closeLabel, title: closeLabel, disabled: o.hydrated ? null : true }
      : null,
    content: { class: 'dock-floating__stack' },
    node: !toolbar && window.root ? nodeView(window.root, path, o) : null,
    toolbar: toolbar ? toolbarView(toolbar, 0, 'horizontal', o) : null,
    // A toolbar window's height is always its toolbar's: only its width resizes (#474). A maximised window has no
    // size of its own to change (#507 D7).
    resizers: FLOATING_RESIZERS.filter(({ edges }) => !maximized && (!toolbar || edges.vertical === 'none')).map(({ edge, edges }) => {
      const corner = edges.horizontal !== 'none' && edges.vertical !== 'none';
      const percent =
        host && host.width > 0 && host.height > 0
          ? edges.horizontal !== 'none'
            ? (bounds.width / host.width) * 100
            : (bounds.height / host.height) * 100
          : 0;
      return {
        key: edge,
        bag: {
          class: `dock-floating__resizer dock-floating__resizer--${edge}`,
          role: 'separator',
          'aria-orientation': corner ? null : edges.horizontal === 'none' ? 'horizontal' : 'vertical',
          'aria-label': dockLabel(corner ? o.labels.resizeCorner : o.labels.resizeEdge, { edge }),
          tabindex: o.hydrated ? '0' : null,
          'aria-valuemin': '0',
          'aria-valuemax': '100',
          'aria-valuenow': String(Math.round(Math.min(100, Math.max(0, percent)))),
          'data-edge': edge,
          'data-resizing': resizing === edge ? 'true' : null,
        },
      };
    }),
  };
}

/* ----- auto-hide (#494) ----- */

/** A slide-out whose group remembers no share takes this much of the docked area. */
export const DOCK_SLIDE_OUT_SHARE = 0.25;
/** The range its resizer keeps the share in; the resizer's `aria-valuemin` and `aria-valuemax` say the same. */
export const DOCK_SLIDE_OUT_SHARE_RANGE = { min: 0.05, max: 0.95 } as const;

export const dockStripTabId = (rootId: string, pane: string): string => `${rootId}-autohide-${slug(pane, 'pane')}`;
export const dockSlideOutId = (rootId: string): string => `${rootId}-slideout`;
const isSideways = (side: DockTraySide) => side === 'left' || side === 'right';

/**
 * The strips (#494 D6, §5.4): a tab per auto-hidden pane, a group per stack,
 * in the order they were hidden. Once live a strip is a `toolbar` with one Tab
 * stop (the open pane's tab, else the one focused last, else its first); before that the tabs are
 * disabled and the strip has no role, so the server's HTML claims nothing it
 * cannot do (Tier 2).
 */
function stripViews(o: DockViewOptions, sides: readonly DockTraySide[]): DockStripView[] {
  const groups = o.layout.autoHidden ?? [];
  const open = o.visual.autoHideOpen;
  return sides.filter((side) => groups.some((group) => group.side === side)).map((side) => {
    const own = groups.filter((group) => group.side === side);
    const panes = own.flatMap((group) => group.panes);
    const last = o.visual.autoHideStop;
    const stop = open !== null && panes.includes(open) ? open : last !== null && panes.includes(last) ? last : panes[0];
    return {
      key: side,
      bag: {
        class: `dock-strip dock-strip--${side}`,
        'data-side': side,
        role: o.hydrated ? 'toolbar' : null,
        'aria-label': o.hydrated ? dockLabel(o.labels.autoHideStrip, { side: dockSideLabel(o.labels, side) }) : null,
        'aria-orientation': o.hydrated ? (isSideways(side) ? 'vertical' : 'horizontal') : null,
      },
      groups: own.map((group, index) => ({
        key: group.panes[0] ?? String(index),
        bag: { class: 'dock-strip__group' },
        tabs: group.panes.map((pane) => {
          const expanded = pane === open;
          const title = dockPaneTitle(o.panes, pane);
          return {
            key: pane,
            title,
            bag: {
              type: 'button',
              class: `dock-strip__tab${expanded ? ' active' : ''}`,
              id: dockStripTabId(o.id, pane),
              'data-pane': pane,
              'aria-expanded': expanded ? 'true' : 'false',
              'aria-controls': expanded ? dockSlideOutId(o.id) : null,
              tabindex: pane === stop ? '0' : '-1',
              title,
              disabled: o.hydrated ? null : true,
            },
          };
        }),
      })),
    };
  });
}

/**
 * The open slide-out (#494 D7, D8): against its side of the docked area, a
 * share of it across that side, within the group's bounds on that axis
 * (#493 D4). Its caption has the title, the pin button and the ×; its inner
 * edge is a resizer. Not a dialog: it traps nothing.
 */
function slideOutView(o: DockViewOptions): DockSlideOutView | null {
  const pane = o.visual.autoHideOpen;
  const group = pane === null ? undefined : (o.layout.autoHidden ?? []).find((candidate) => candidate.panes.includes(pane));
  if (pane === null || !group) return null;
  const side = group.side;
  const id = dockSlideOutId(o.id);
  const title = dockPaneTitle(o.panes, pane);
  const bounds = dockNodeBounds({ kind: 'stack', panes: group.panes }, isSideways(side) ? 'width' : 'height', o.panes, o.minPaneSize);
  const wanted = o.visual.autoHideShare ?? group.share ?? DOCK_SLIDE_OUT_SHARE;
  const share = Math.min(DOCK_SLIDE_OUT_SHARE_RANGE.max, Math.max(DOCK_SLIDE_OUT_SHARE_RANGE.min, wanted));
  const live = o.hydrated ? null : true;
  const closeLabel = dockLabel(o.labels.close, { titles: title });
  const pinLabel = dockLabel(o.labels.pin, { title });
  return {
    bag: { class: `dock-slideout dock-slideout--${side}`, id, role: 'region', 'aria-labelledby': `${id}-title`, tabindex: '-1', 'data-side': side, 'data-pane': pane },
    style: {
      '--dock-slideout-share': String(share),
      '--dock-slideout-min': px(bounds.min),
      ...(bounds.max === null ? {} : { '--dock-slideout-max': px(bounds.max) }),
    },
    caption: { class: 'dock-slideout__caption' },
    title: { class: 'dock-slideout__title', id: `${id}-title` },
    titleText: title,
    pin: { type: 'button', class: 'dock-slideout__pin', 'aria-label': pinLabel, title: pinLabel, 'data-pane': pane, disabled: live },
    close: dockPaneAllows(o.panes, pane, 'closable')
      ? { type: 'button', class: 'dock-slideout__close', 'aria-label': closeLabel, title: closeLabel, 'data-pane': pane, disabled: live }
      : null,
    body: { class: 'dock-slideout__body', 'data-dock-pane-body': pane },
    resizer: {
      class: 'dock-slideout__resizer',
      role: 'separator',
      tabindex: '0',
      'aria-label': dockLabel(o.labels.resizeSlideOut, { title }),
      'aria-controls': id,
      'aria-orientation': isSideways(side) ? 'vertical' : 'horizontal',
      // The share in percent, within the range the resizer keeps it in (as the splitter's dividers report theirs).
      'aria-valuemin': String(Math.round(DOCK_SLIDE_OUT_SHARE_RANGE.min * 100)),
      'aria-valuemax': String(Math.round(DOCK_SLIDE_OUT_SHARE_RANGE.max * 100)),
      'aria-valuenow': String(Math.round(share * 100)),
      'aria-valuetext': `${Math.round(share * 100)}%`,
      'data-side': side,
    },
  };
}

/* ----- maximise and the context menu (#507) ----- */

export const dockMenuId = (rootId: string): string => `${rootId}-menu`;

/**
 * What the context menu of `pane` offers (#507 Q6), in order, each only where the dock allows it: Maximize or Restore
 * where its stack or window may maximise; Move where it may move; Float where it may move and float and would leave
 * something behind (docked, or in a window with more panes); Auto-hide where its caption has the pin (#494 D3); Close
 * where it may close. A toolbar has no menu: none of these is its.
 */
export function dockMenuCommands(layout: DockLayoutSnapshot, pane: string, panes: DockPanesOptions | null): DockMenuCommand[] {
  const index = layout.floating.findIndex((window) => collectPaneNames(window.root).includes(pane));
  const window = index >= 0 ? layout.floating[index] : null;
  const docked = !window && collectPaneNames(layout.root).includes(pane);
  if ((!window && !docked) || (window && isToolbarWindow(window, panes))) return [];
  const stack = findStackContainingPane(window ? window.root : layout.root, pane);
  if (!stack) return [];
  const maximizes = window ? dockWindowCanMaximize(layout, index, panes) : dockStackCanMaximize(layout, stack, panes);
  const maximized = window ? window.maximized === true : layout.maximized !== undefined && stack.panes.includes(layout.maximized);
  const movable = dockPaneAllows(panes, pane, 'movable');
  const floats = movable && dockPaneAllows(panes, pane, 'floatable') && (docked || collectPaneNames(window?.root ?? null).length > 1);
  const hides = docked && isToolStack(stack, panes) && dockStackAutoHideSide(layout.root, stack, panes) !== null;
  const commands: (DockMenuCommand | false)[] = [
    maximizes && (maximized ? 'restore' : 'maximize'),
    movable && 'move',
    floats && 'float',
    hides && 'autoHide',
    dockPaneAllows(panes, pane, 'closable') && 'close',
  ];
  return commands.filter((command): command is DockMenuCommand => command !== false);
}

/**
 * The open context menu (#507 S5): inside the root, whose paint containment would clip it, so the sheet shifts it back
 * by what it would overflow (`--dock-menu-room-*`, the room right of and below where it opens).
 */
function menuView(o: DockViewOptions): DockMenuView | null {
  const menu = o.visual.menu;
  const commands = menu ? dockMenuCommands(o.layout, menu.pane, o.panes) : [];
  if (!menu || commands.length === 0) return null;
  const host = o.visual.hostSize;
  const text: Record<DockMenuCommand, string> = {
    maximize: o.labels.menuMaximize,
    restore: o.labels.menuRestore,
    move: o.labels.menuMove,
    float: o.labels.menuFloat,
    autoHide: o.labels.menuAutoHide,
    close: o.labels.menuClose,
  };
  const active = Math.min(Math.max(menu.active, 0), commands.length - 1);
  const style: DockStyle = { '--dock-left': px(menu.x), '--dock-top': px(menu.y) };
  if (host && host.width > 0 && host.height > 0) {
    style['--dock-menu-room-x'] = px(host.width - menu.x);
    style['--dock-menu-room-y'] = px(host.height - menu.y);
  }
  return {
    bag: {
      class: 'dock-menu',
      id: dockMenuId(o.id),
      role: 'menu',
      'aria-label': dockLabel(o.labels.paneMenu, { title: dockPaneTitle(o.panes, menu.pane) }),
      'data-pane': menu.pane,
    },
    style,
    items: commands.map((key, index) => ({
      key,
      text: text[key],
      bag: { type: 'button', class: 'dock-menu__item', role: 'menuitem', tabindex: index === active ? '0' : '-1', 'data-command': key },
    })),
  };
}

function paneViews(o: DockViewOptions): DockPaneView[] {
  const floating = new Set(o.layout.floating.flatMap((window) => collectPaneNames(window.root)));
  const hiddenSide = new Map((o.layout.autoHidden ?? []).flatMap((group) => group.panes.map((pane) => [pane, group.side] as const)));
  const shown = new Set([
    ...[o.layout.root, ...o.layout.floating.map((window) => window.root)].flatMap((node) => stacksOf(node).map(activeOf)),
    ...Object.values(o.layout.toolbars ?? {}).flatMap((rows) => (rows ?? []).flatMap((row) => row.panes)),
    ...(o.visual.autoHideOpen === null ? [] : [o.visual.autoHideOpen]),
  ]);
  return o.paneHosts.map(({ name, host }) => {
    const side = hiddenSide.get(name);
    return {
      name,
      host,
      kind: dockPaneKind(o.panes, name),
      floating: floating.has(name),
      active: shown.has(name),
      // An auto-hidden pane lays out along its strip's side, as it did beside the documents.
      orientation: side ? (isSideways(side) ? 'vertical' : 'horizontal') : paneOrientation(o.layout, o.panes, name),
      overflowing: o.visual.overflowing.includes(name),
    };
  });
}

export function connectDock(o: DockViewOptions): DockView {
  const { visual, labels } = o;
  const indicator = visual.indicator;
  const joystick = visual.joystick;
  const dropLabels: Record<DropZone, string> = {
    top: labels.dropTop,
    left: labels.dropLeft,
    center: labels.dropCenter,
    right: labels.dropRight,
    bottom: labels.dropBottom,
  };
  const edgeLabels: Record<DockTraySide, string> = { top: labels.edgeTop, right: labels.edgeRight, bottom: labels.edgeBottom, left: labels.edgeLeft };
  // The handles sit above the docked area; an open slide-out covers the dividers they would move (#494 S1), and a
  // maximised stack or window hides them (#507 D6).
  const covered = o.layout.maximized !== undefined || dockCoveringWindow(o.layout) !== null;
  const handles = visual.autoHideOpen === null && !covered ? visual.intersections : [];
  return {
    root: { class: 'dock', role: 'region', 'aria-label': o.label ?? labels.dock, ...hydratedAttr(o.hydrated) },
    traysBefore: [trayView('top', o), trayView('left', o)],
    // A docked stack maximised lifts over the tree, which is hidden (#507 D6); a maximised window covers it all (Q9).
    docked: {
      class: 'dock-docked',
      'data-path': formatPath({ type: 'docked', segments: [] }),
      'data-maximized': o.layout.maximized !== undefined ? 'true' : null,
      inert: dockCoveringWindow(o.layout) ? true : null,
    },
    stripsBefore: stripViews(o, ['top', 'left']),
    stripsAfter: stripViews(o, ['right', 'bottom']),
    slideOut: slideOutView(o),
    dockedNode: o.layout.root ? nodeView(o.layout.root, { type: 'docked', segments: [] }, o) : null,
    traysAfter: [trayView('right', o), trayView('bottom', o)],
    floatingLayer: { class: 'dock-floating-layer' },
    floating: o.layout.floating.map((window, index) => floatingView(window, index, o)),
    edgeLayer: { class: 'dock-edge-guides', 'data-visible': visual.edgeGuides ? 'true' : 'false' },
    edgeGuides: DOCK_EDGE_SIDES.map((side) => ({
      key: side,
      glyph: EDGE_GLYPHS[side],
      bag: {
        type: 'button',
        tabindex: '-1',
        class: `dock-edge-guide dock-edge-guide--${side}`,
        'data-side': side,
        'aria-label': edgeLabels[side],
        'data-active': visual.edgeSide === side ? 'true' : null,
      },
    })),
    intersectionLayer: { class: 'dock-intersections-layer' },
    intersections: handles.map((handle) => ({
      key: handle.key,
      style: { '--dock-left': px(handle.x), '--dock-top': px(handle.y) },
      bag: {
        class: 'dock-intersection-handle',
        role: 'separator',
        'aria-label': labels.intersection,
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': String(handle.valueNow),
        tabindex: '0',
        'data-key': handle.key,
        'data-pairs': handle.pairs,
        'data-resizing': visual.resizingIntersection === handle.key ? 'true' : null,
      },
    })),
    indicator: { class: 'dock-drop-indicator', 'data-visible': indicator ? 'true' : 'false' },
    indicatorStyle: indicator
      ? {
          '--dock-left': px(indicator.left),
          '--dock-top': px(indicator.top),
          '--dock-width': px(indicator.width),
          '--dock-height': px(indicator.height),
          '--dock-z': String(indicator.z),
        }
      : {},
    joystick: {
      class: 'dock-drop-joystick',
      'data-visible': joystick ? 'true' : 'false',
      'data-path': joystick?.path ?? null,
      'data-zone': joystick?.zone ?? null,
    },
    joystickStyle: joystick ? { '--dock-left': px(joystick.left), '--dock-top': px(joystick.top), '--dock-z': String(joystick.z) } : {},
    joystickCells: JOYSTICK_CELLS.map((zone, index): DockView['joystickCells'][number] =>
      zone
        ? {
            key: zone,
            button: true,
            glyph: JOYSTICK_GLYPHS[zone],
            bag: {
              type: 'button',
              tabindex: '-1',
              class: 'dock-drop-joystick__button',
              'data-zone': zone,
              'aria-label': dropLabels[zone],
              'data-active': joystick?.zone === zone ? 'true' : null,
              'data-hidden': joystick?.centerOnly && zone !== 'center' ? 'true' : null,
            },
          }
        : { key: `spacer-${index}`, button: false, glyph: '', bag: { class: 'dock-drop-joystick__spacer' } },
    ),
    menu: menuView(o),
    live: { class: 'visually-hidden', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
    parking: { class: 'dock-parking', hidden: true },
    announcement: o.announcement,
    panes: paneViews(o),
  };
}

import { Announcer } from '@mintplayer/ui-core/announce';
import { defineCore, type CoreApi } from '@mintplayer/ui-core/component';
import { DRAG_HOLD_EVENT, DRAGGING_ATTR } from '@mintplayer/ui-core/drag';
import { BODY_HOST_ATTRIBUTE } from '@mintplayer/ui-core/overlay';
import { rovingTarget } from '@mintplayer/ui-core/roving';
import { splitterControl, type SplitterResizeEventDetail, type SplitterResizeKey } from '@mintplayer/ui-core/splitter';
import type {
  DockLayout,
  DockLayoutNode,
  DockLayoutSnapshot,
  DockPanesOptions,
  DockSplitNode,
  DockStackNode,
  DockTraySide,
} from './dock-layout';
import {
  activateStackPane,
  addTrailStep,
  autoHideDockPane,
  clampBoundsToHost,
  cleanTrays,
  closeDockPanes,
  cloneDockSnapshot,
  cloneLayoutNode,
  clonePath,
  collectCornerSnapTargets,
  collectPaneNames,
  countPanesInTree,
  dockCoveringWindow,
  dockFitPanes,
  dockFrontPanes,
  dockMaximizedStack,
  dockSplitPanes,
  dockSplitSignature,
  dockNodeAtEdge,
  dockNodeBeside,
  dockPaneAllows,
  dockPaneKind,
  dockPaneNames,
  dockPaneTitle,
  dockSplitConstraints,
  dockStackStartSize,
  dropIntoTrays,
  EMPTY_DOCK_TRAIL,
  findFirstPaneName,
  findInTrays,
  findStackContainingPane,
  findParentSplit,
  compactFloatingZIndex,
  FLOATING_Z_CEILING,
  floatingZIndex,
  forEachStack,
  formatPath,
  getNodeAtPath,
  growFloatingForMerge,
  headerInsertIndex,
  insertIntoTrays,
  isDockPaneAutoHidden,
  isDockPaneMaximized,
  isDockWindowCovered,
  isOrIsAncestorOf,
  maximizeDockPane,
  isPointWithinBounds,
  isToolbarWindow,
  moveToolbarByKey,
  moveToolbarToSide,
  normalizeDockSnapshot,
  normalizeSizesArray,
  parseIntersectionPairs,
  parsePath,
  pathsEqual,
  pinDockPane,
  planIntersectionResize,
  removeFromTrays,
  removePaneFromStack,
  replaceTrailStep,
  FLOATING_MINIMUM,
  resizeFloatingBounds,
  resizeTrackPair,
  resolveFloatingBox,
  resolveSplitNode,
  restoreDockPane,
  snapToNearestTarget,
  toDockSnapshot,
  trailTarget,
  trayDropAt,
  uncoverDockPane,
  type DockBox,
  type DockEdges,
  type DockPath,
  type DockTrayDrop,
  type DockTrail,
  type DockTrayGeometry,
  type DropZone,
  type FloatingResizeEdges,
} from './core';
import {
  DOCK_LABELS,
  DOCK_SLIDE_OUT_SHARE,
  DOCK_SLIDE_OUT_SHARE_RANGE,
  DOCK_VISUAL_IDLE,
  connectDock,
  dockLabel,
  dockList,
  dockMenuCommands,
  dockSideLabel,
  floatingClosesPanes,
  floatingResizeEdges,
  isDropZone,
  isTraySide,
  type DockIntersection,
  type DockLabels,
  type DockMenuCommand,
  type DockPaneHost,
  type DockSize,
  isAutoSized,
  measuredFloatingSize,
  measuredPanes,
  type DockView,
  type DockVisualState,
} from './dock';

/**
 * The dock manager's core (PRD #437 D10). The template renders the layout the
 * state holds; this file owns everything that measures or moves: pane drags
 * (pointer, touch long-press, keyboard move mode), floating windows (drag,
 * eight-way resize, close), split weights (pushed into each composed splitter,
 * read back from its `resizeEnd`), the intersection handles where dividers
 * cross, and where each pane's content lives.
 *
 * Pane content is teleported (`<teleport :to>`) into one host element per pane
 * that the core creates. The core re-seats each host into the panel of the
 * stack showing it, and parks the rest, so a pane's content keeps its state
 * however often the layout moves it.
 */

export type DockLayoutInput = DockLayoutSnapshot | DockLayout | DockLayoutNode | null;

export interface DockInputs {
  /** Two-way: any layout shape; the dock writes back a normalized snapshot. */
  layout: DockLayoutInput;
  /** Each pane's title, kind and options (#474 D5), by pane name. Set by code; never part of the layout. */
  panes: DockPanesOptions | null;
  /** The smallest a divider makes a pane, in px (#474 D13). */
  minPaneSize: number;
  /** Throws when a pane in the layout is not rendered: a layout the dock cannot display. */
  debugLayoutIntegrity: boolean;
  labels: Partial<DockLabels> | null;
  /**
   * What a press outside an open slide-out does besides closing it (#494 D11): `through` (the default) lets it reach
   * what it landed on, as in Visual Studio; `consume` stops it there, for tools that act on a single press.
   */
  autoHideOutsidePress: 'through' | 'consume';
}

export interface DockState {
  layout: DockLayoutSnapshot;
  visual: DockVisualState;
  paneHosts: readonly DockPaneHost[];
  announcement: string;
  /** The document's `lang` where the dock sits, for lists of titles. */
  lang: string;
}

export interface DockPaneActivatedEventDetail {
  readonly pane: string;
}

/** #474 D4: after the user closed panes, every pane that one close removed. */
export interface DockPanesClosedEventDetail {
  readonly panes: readonly string[];
}

/** Which of `goBack` and `goForward` leads somewhere now. Both start out false. */
export interface DockHistoryChangeEventDetail {
  readonly back: boolean;
  readonly forward: boolean;
}

export interface DockEvents {
  layoutChange: DockLayoutSnapshot;
  paneActivated: DockPaneActivatedEventDetail;
  panesClosed: DockPanesClosedEventDetail;
  historyChange: DockHistoryChangeEventDetail;
}

export interface DockMethods {
  captureLayout(): DockLayoutSnapshot;
  goBack(): void;
  goForward(): void;
}

type Api = CoreApi<DockInputs, DockState, DockEvents>;

interface Engine {
  splitResizeEnd(path: string, detail: SplitterResizeEventDetail): void;
  splitResizing(): void;
  adopt(input: DockLayoutInput): void;
  /** The pane options changed: intake reads them, so normalize again (#474 risk 2). */
  renormalize(): void;
  /** One step back (`-1`) or forward along the panes the user was in (#487 D10). */
  go(delta: -1 | 1): void;
}

const engines = new WeakMap<HTMLElement, Engine>();
const engineOf = (api: Api | null): Engine | undefined => (api ? engines.get(api.host) : undefined);

/**
 * The `goBack` method, for a front without methods (#487): pass the dock's root element, in React what its `ref`
 * holds. Does nothing for null, or for an element that is not a dock.
 */
export const dockGoBack = (dock: Element | null | undefined): void => engines.get(dock as HTMLElement)?.go(-1);

/** The `goForward` method, by the dock's root element, like `dockGoBack`. */
export const dockGoForward = (dock: Element | null | undefined): void => engines.get(dock as HTMLElement)?.go(1);

export const mergeDockLabels = (labels: Partial<DockLabels> | null | undefined): DockLabels => ({ ...DOCK_LABELS, ...(labels ?? {}) });

/* Touch tab-drag: a held finger arms the drag; a horizontal swipe scrolls the strip. */
const TOUCH_LONG_PRESS_MS = 600;
const TOUCH_LONG_PRESS_SLOP_PX = 10;
const TOUCH_PRESS_FEEDBACK_DELAY_MS = 150;
const MOUSE_DRAG_THRESHOLD_PX = 5;
/** Pointer travel out of the header before an in-header tab drag tears off. */
const TEAR_OFF_THRESHOLD_PX = 8;
const DEFAULT_MIN_PANE_PX = 48;
const CORNER_SNAP_PX = 10;
/** The drop overlays sit above every floating window. */
const OVERLAY_Z = 9000;
/** An incoming pane's share of the docked area along an edge when it cannot be measured (#474 D17). */
const EDGE_SHARE_FALLBACK = 0.25;
/** A pane or toolbar floated by the keyboard: from here, stepping 24px for each window. */
const KEYBOARD_FLOAT_ORIGIN = 100;
const INTERSECTION_TOLERANCE_PX = 24;
const FLOATING_BORDER = 1;
/** Clockwise from the top, so cycling reads as a rotation around the stack. */
/** Every zone a pointer can drop a pane on, so move mode's arrows reach the same targets (#492 D6). */
const PANE_MOVE_ZONE_ORDER: readonly DropZone[] = ['center', 'top', 'right', 'bottom', 'left'];

type ResolvedLocation =
  | { context: 'docked'; path: number[]; node: DockStackNode }
  | { context: 'floating'; index: number; path: number[]; node: DockStackNode };

/** One keyboard drop target; `pathStr` is the stack's `data-path`, the pointer path's identity too. */
interface PaneMoveCandidate {
  pathStr: string | null;
  zone: DropZone | 'float';
  targetTitles: string;
}

interface TabDragMetrics {
  pointerOffsetX: number;
  pointerOffsetY: number;
  left: number;
  top: number;
  width: number;
  height: number;
  startClientX: number;
  startClientY: number;
}

interface PaneDrag {
  pane: string;
  sourcePath: DockPath;
  /** -1 while the tab is still being dragged inside its own header; null for a keyboard move. */
  floatingIndex: number | null;
  pointerOffsetX: number;
  pointerOffsetY: number;
  dropHandled: boolean;
  headerBounds: { left: number; top: number; right: number; bottom: number } | null;
  startClientX: number;
  startClientY: number;
  /** The source stack's size when the drag began: what a floating target grows by (#474 D3). */
  sourceSize: DockSize | null;
  /** The edge guide under the pointer (#474 D17). */
  edge: DockTraySide | null;
}

interface FloatingDrag {
  index: number;
  pointerId: number;
  startX: number;
  startY: number;
  startLeft: number;
  startTop: number;
  handle: HTMLElement;
  dropTarget: { path: DockPath; zone: DropZone } | null;
  edge: DockTraySide | null;
}

interface FloatingResize {
  index: number;
  pointerId: number;
  startX: number;
  startY: number;
  start: DockBox;
  handle: HTMLElement;
  edge: string;
  edges: FloatingResizeEdges;
}

/**
 * A toolbar under the pointer (#474 D10): docked live in whichever tray slot the
 * pointer is over, so that tray grows to show the drop, and a window that follows
 * the pointer everywhere else.
 */
interface ToolbarDrag {
  pane: string;
  pointerId: number;
  /** The pointer's offset into the floating window it is (or becomes). */
  offsetX: number;
  offsetY: number;
  /** The layout before the drag: a cancel restores it, and a re-floated window takes its slot and width from it. */
  start: DockLayoutSnapshot;
}

/** The element focus sits on, by its class and pane, so it can follow the pane through a re-render. */
interface FocusKey {
  cls: string;
  pane: string;
}

const FOCUS_CLASSES = ['dock-tab', 'dock-caption__title', 'dock-floating__title', 'dock-toolbar__thumb', 'dock-strip__tab'];

interface CornerTrack {
  path: DockPath;
  index: number;
  splitter: HTMLElement;
  initialSizes: number[];
  start: number;
}

interface CornerResize {
  pointerId: number;
  handle: HTMLElement;
  key: string;
  /** Horizontal bars (vertical splits) follow Y; vertical bars follow X. */
  hs: CornerTrack[];
  vs: CornerTrack[];
  snapX: number[];
  snapY: number[];
}

/** What the joystick is showing: the target stack and the zone it has settled on. */
interface Joystick {
  path: string;
  zone: DropZone | null;
}

const isEditable = (el: EventTarget | null): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/** The index of the floating window an element sits in, or -1. */
const floatingIndexOf = (el: HTMLElement): number => {
  const path = parsePath(el.closest<HTMLElement>('.dock-floating')?.dataset['path']);
  return path?.type === 'floating' ? path.index : -1;
};

function attachDock(api: Api): () => void {
  const root = api.host;
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const labels = () => mergeDockLabels(api.inputs().labels);

  const announcer = new Announcer();
  const unsubscribe = announcer.subscribe((s) => api.setState({ announcement: s.text }));
  const announce = (text: string) => announcer.announce(text);

  /* ----- the working layout ----- */

  /** The layout the gestures mutate; `commit` publishes a copy. */
  let work: DockLayoutSnapshot = cloneDockSnapshot(api.state().layout);
  const paneOptions = () => api.inputs().panes;
  const allows = (pane: string, option: 'closable' | 'movable' | 'floatable') => dockPaneAllows(paneOptions(), pane, option);
  const title = (pane: string) => dockPaneTitle(paneOptions(), pane);
  const locale = () => labels().locale || api.state().lang;
  /** Titles as one localized list (#474 D2). */
  const titles = (names: readonly string[]) => dockList(names.map(title), locale());
  const minPane = () => {
    const value = Number(api.inputs().minPaneSize);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_MIN_PANE_PX;
  };

  const normalize = () => {
    work = normalizeDockSnapshot(work, paneOptions());
  };

  const hosts = new Map<string, HTMLElement>(api.state().paneHosts.map((p) => [p.name, p.host]));
  const syncPaneHosts = () => {
    const missing = dockPaneNames(work).filter((name) => !hosts.has(name));
    if (missing.length === 0) return;
    missing.forEach((name) => {
      const host = doc.createElement('div');
      host.className = 'dock-pane-content';
      host.setAttribute('data-mps', 'dock');
      host.dataset['pane'] = name;
      hosts.set(name, host);
    });
    api.setState({ paneHosts: [...hosts].map(([name, host]) => ({ name, host })) });
  };

  /** Publish the working layout: re-render, write the model back, fire `layoutChange`. */
  const commit = () => {
    syncPaneHosts();
    api.setState({ layout: cloneDockSnapshot(work) });
    dropStaleSlideOut();
  };

  /**
   * Publish weights the dock wrote itself (a fit, the end of a resize). A split
   * kept nested in one that runs the same way, because one of them had no
   * weights, is merged as soon as both have them (#504 D3): in the same render
   * as the change that weighted it, and before the dock hands the layout out,
   * so an app that gives it back changes nothing. The product keeps every
   * panel where it is, and the render pushes the weights before it is painted
   * (`afterRender`, S3).
   */
  const commitWeights = () => {
    normalize();
    commit();
  };

  const visual = (patch: Partial<DockVisualState>) => api.setState({ visual: { ...api.state().visual, ...patch } });

  /* ----- DOM lookups (own elements only, never a nested dock's) ----- */

  const own = (el: Element | null): boolean => !!el && el.closest('.dock') === root;
  const ownAll = <T extends Element = HTMLElement>(selector: string): T[] => Array.from(root.querySelectorAll<T>(selector)).filter(own);
  const closestOwn = (target: EventTarget | null, selector: string): HTMLElement | null => {
    const el = target instanceof Element ? target.closest<HTMLElement>(selector) : null;
    return el && own(el) ? el : null;
  };
  const byPath = (selector: string, path: string): HTMLElement | null => ownAll(selector).find((el) => el.dataset['path'] === path) ?? null;
  const stackEl = (path: DockPath | string | null): HTMLElement | null =>
    path === null ? null : byPath('.dock-stack', typeof path === 'string' ? path : formatPath(path));
  const stripOf = (stack: HTMLElement | null) =>
    stack ? (Array.from(stack.children).find((c) => c.classList.contains('dock-stack__strip')) as HTMLElement | undefined) ?? null : null;
  /** A strip's tabs, in order; the slot of a dragged tab is not one. */
  const tabsIn = (strip: HTMLElement | null) => Array.from(strip?.querySelectorAll<HTMLElement>('.dock-tab[data-pane]') ?? []);
  /** What a tab takes up in its strip: itself and its ×. */
  const tabItemOf = (tab: HTMLElement) => tab.closest<HTMLElement>('.dock-tab-item') ?? tab;
  const dockedEl = () => ownAll('.dock-docked')[0] ?? null;

  /** The splitter root a `.dock-split` composes: its first splitter, never a nested one. */
  const splitterOf = (split: HTMLElement | null): HTMLElement | null =>
    split ? split.querySelector<HTMLElement>('.splitter[data-mps="splitter"]') : null;
  const splitterAt = (path: DockPath | null) => (path ? splitterOf(byPath('.dock-split', formatPath(path))) : null);
  const panelsOf = (splitter: HTMLElement) =>
    Array.from(splitter.children).filter((el): el is HTMLElement => el.classList.contains('splitter-panel'));
  const paneElementsOf = (splitter: HTMLElement) => panelsOf(splitter).map((panel) => panel.querySelector<HTMLElement>(':scope > .splitter-pane'));
  /** Divider k sits in front of panel k + 1. */
  const dividersOf = (splitter: HTMLElement | null): HTMLElement[] =>
    splitter
      ? panelsOf(splitter)
          .slice(1)
          .map((panel) => Array.from(panel.children).find((el) => el.classList.contains('splitter-divider')) as HTMLElement | undefined)
          .filter((el): el is HTMLElement => !!el)
      : [];

  const hostSize = () => ({ width: root.clientWidth, height: root.clientHeight });
  const hostRect = () => root.getBoundingClientRect();

  /* ----- floating boxes: an auto axis stays auto (#474 D16) ----- */

  /** A window as drawn: an auto axis as last measured, clamped into the host. */
  const floatingBox = (index: number): DockBox | null => {
    const floating = work.floating[index];
    return floating
      ? clampBoundsToHost(resolveFloatingBox(floating.bounds, measuredFloatingSize(floating, api.state().visual.floatingSizes[index])), hostSize())
      : null;
  };

  /** Write a box back as the window's intent: an auto axis stays auto unless `pixels` names it. */
  const setFloatingBox = (index: number, box: DockBox, pixels: { width?: boolean; height?: boolean } = {}) => {
    const floating = work.floating[index];
    if (!floating) return;
    const was = floating.bounds;
    floating.bounds = {
      left: box.left,
      top: box.top,
      ...(was.width !== undefined || pixels.width ? { width: box.width } : {}),
      ...(was.height !== undefined || pixels.height ? { height: box.height } : {}),
    };
  };

  const sizeOf = (el: Element | null | undefined): DockSize | null => {
    const rect = el?.getBoundingClientRect();
    return rect && rect.width > 0 && rect.height > 0 ? { width: rect.width, height: rect.height } : null;
  };

  /* ----- layout locations ----- */

  const resolveStackLocation = (path: DockPath): ResolvedLocation | null => {
    if (path.type === 'floating') {
      const layout = work.floating[path.index];
      if (!layout?.root) return null;
      const node = getNodeAtPath(layout.root, path.segments);
      return node?.kind === 'stack' ? { context: 'floating', index: path.index, path: [...path.segments], node } : null;
    }
    const node = getNodeAtPath(work.root, path.segments);
    return node?.kind === 'stack' ? { context: 'docked', path: [...path.segments], node } : null;
  };

  /** The stack holding `pane` in the working layout, in front or not. */
  const stackNodeOf = (pane: string): DockStackNode | null =>
    [work.root, ...work.floating.map((window) => window.root)].map((node) => findStackContainingPane(node, pane)).find((stack) => stack !== null) ?? null;

  const removePaneFromFloating = (index: number, path: number[], pane: string): boolean => {
    const floating = work.floating[index];
    if (!floating?.root) return false;
    const node = getNodeAtPath(floating.root, path);
    if (!node || node.kind !== 'stack') return false;
    const emptied = removePaneFromStack(node, pane);
    if (floating.activePane === pane) {
      const fallback = findFirstPaneName(floating.root);
      if (fallback) floating.activePane = fallback;
      else delete floating.activePane;
    }
    return emptied;
  };

  /** Callers normalize once they have finished mutating. */
  const removePaneFromLocation = (location: ResolvedLocation, pane: string): boolean =>
    location.context === 'docked' ? removePaneFromStack(location.node, pane) : removePaneFromFloating(location.index, location.path, pane);

  const addPaneToLocation = (location: ResolvedLocation, pane: string) => {
    const panes = location.node.panes;
    const existing = panes.indexOf(pane);
    if (existing !== -1) panes.splice(existing, 1);
    panes.push(pane);
  };

  const setActivePaneForLocation = (location: ResolvedLocation, pane: string) => {
    activateStackPane(location.node, pane);
    if (location.context === 'floating') {
      const floating = work.floating[location.index];
      if (floating) floating.activePane = pane;
    }
  };

  const reorderPaneInLocation = (location: ResolvedLocation, pane: string, targetIndex?: number) => {
    const panes = location.node.panes;
    const current = panes.indexOf(pane);
    if (current === -1) return;
    const target = targetIndex === undefined ? panes.length - 1 : Math.max(0, Math.min(targetIndex, panes.length - 1));
    if (targetIndex !== undefined && target === current) return;
    panes.splice(current, 1);
    panes.splice(target, 0, pane);
    setActivePaneForLocation(location, pane);
  };

  const removeFloatingAt = (index: number) => {
    if (index >= 0 && index < work.floating.length) work.floating.splice(index, 1);
  };

  /** The floating toolbar window holding `pane`, or -1. */
  const toolbarWindowIndex = (pane: string) =>
    work.floating.findIndex((window) => isToolbarWindow(window, paneOptions()) && window.root?.kind === 'stack' && window.root.panes[0] === pane);

  /** Raise a floating window above the others; returns its new z-index. */
  const promoteFloating = (index: number): number => {
    const floating = work.floating[index];
    if (!floating) return 0;
    const maxExisting = work.floating.reduce((max, layout, i) => (i === index ? max : Math.max(max, floatingZIndex(layout, i))), 0);
    floating.zIndex = Math.max(maxExisting + 2, 12);
    // Past the ceiling the order is kept and the numbers start again from 10 (#483 S6). In place:
    // callers hold the window objects.
    if (floating.zIndex > FLOATING_Z_CEILING) {
      compactFloatingZIndex(work.floating).map((compacted, i) => (work.floating[i].zIndex = compacted.zIndex));
    }
    return floating.zIndex;
  };

  /* ----- interaction state ----- */

  let pendingMetrics: TabDragMetrics | null = null;
  let drag: PaneDrag | null = null;
  let floatingDrag: FloatingDrag | null = null;
  let floatingResize: FloatingResize | null = null;
  let corner: CornerResize | null = null;
  let joystick: Joystick | null = null;
  let lastDragPoint: { x: number; y: number } | null = null;
  let pendingDragEnd: ReturnType<typeof setTimeout> | null = null;
  let paneMove: { paneName: string; sourcePath: DockPath } | null = null;
  let paneMoveIndex: number | null = null;
  let toolbarDrag: ToolbarDrag | null = null;
  /** Toolbar move mode (#474 D11): each key applies at once; Escape restores `start`. */
  let toolbarMove: { pane: string; start: DockLayoutSnapshot } | null = null;
  /** The control focus sits on, by class and pane, so focus can follow it through a re-render. */
  let focusKey: FocusKey | null = null;
  const focusOn = (pane: string) => {
    focusKey = { cls: focusKey?.cls ?? 'dock-tab', pane };
  };
  const previousSplitSizes = new Map<string, number[]>();
  const cleanups = new Set<() => void>();

  const interacting = () => !!(drag || floatingDrag || floatingResize || corner || toolbarDrag);

  /* ----- the pane the user is in, and the way back (#487 D10) ----- */

  let trail: DockTrail = EMPTY_DOCK_TRAIL;
  let ways: DockHistoryChangeEventDetail = { back: false, forward: false };
  /** The last step was made with the arrow keys along the tabs: the next key moves it on. */
  let walking = false;

  const isOpen = (pane: string) => dockPaneNames(work).includes(pane);
  const tellWays = () => {
    const next = { back: trailTarget(trail, -1, isOpen) !== null, forward: trailTarget(trail, 1, isOpen) !== null };
    if (next.back === ways.back && next.forward === ways.forward) return;
    ways = next;
    api.emit('historyChange', next);
  };
  const frontOf = (stack: DockStackNode) => (stack.panes.includes(stack.activePane ?? '') ? stack.activePane : stack.panes[0]) ?? null;

  /** The user made `pane` the active one, where `from` was in front: a step, and the event. */
  const reportActivated = (pane: string, from: string | null, walk = false) => {
    trail = walk && walking ? replaceTrailStep(trail, pane) : addTrailStep(trail, pane, from);
    walking = walk;
    api.emit('paneActivated', { pane });
    tellWays();
  };

  /**
   * Put `pane` in front of its stack, and its window on top, without the user
   * having pressed it. Focus in the pane it covers, or on that pane's tab,
   * goes along to `pane`'s tab or caption.
   */
  const bringForward = (pane: string) => {
    const stack = stackNodeOf(pane);
    if (!stack) return;
    const was = JSON.stringify(work);
    // Nothing maximised hides the pane it brings forward (#507 D9, Q9).
    uncoverDockPane(work, pane);
    const covered = frontOf(stack);
    if (covered !== null && covered !== pane) {
      const focused = doc.activeElement;
      const onTab = focusKeyOf(focused)?.pane === covered;
      if (onTab || hosts.get(covered)?.contains(focused)) focusKey = { cls: 'dock-tab', pane };
      if (onTab) ownAll('.dock-tab[data-pane]').find((tab) => tab.dataset['pane'] === pane)?.focus();
    }
    activateStackPane(stack, pane);
    const index = work.floating.findIndex((window) => collectPaneNames(window.root).includes(pane));
    if (index >= 0) {
      work.floating[index].activePane = pane;
      promoteFloating(index);
    }
    if (JSON.stringify(work) !== was) commit();
  };

  /** Something is dragged over a background tab and rests there: its pane comes forward, to be dropped in (#485). */
  const onDragHold = (event: Event) => {
    const pane = closestOwn(event.target, '.dock-tab-item')?.querySelector<HTMLElement>('.dock-tab[data-pane]')?.dataset['pane'];
    const stack = pane ? stackNodeOf(pane) : null;
    if (!pane || !stack || interacting()) return;
    const from = frontOf(stack);
    if (from === pane) return;
    bringForward(pane);
    reportActivated(pane, from);
  };

  const go = (delta: -1 | 1) => {
    if (interacting()) return;
    const at = trailTarget(trail, delta, isOpen);
    if (at === null) return;
    trail = { ...trail, at };
    walking = false;
    const pane = trail.steps[at];
    if (isDockPaneAutoHidden(work, pane)) openSlideOut(pane);
    else bringForward(pane);
    api.emit('paneActivated', { pane });
    tellWays();
  };

  /* ----- auto-hide (#494): the strips and the slide-out ----- */

  const openPane = () => api.state().visual.autoHideOpen;
  /** The working layout's own group holding `pane`, to change in place (`dockAutoHiddenGroup` reads a sanitized copy). */
  const groupOf = (pane: string) => work.autoHidden?.find((group) => group.panes.includes(pane)) ?? null;
  const slideOutEl = () => ownAll('.dock-slideout')[0] ?? null;
  const stripTabOf = (pane: string) => ownAll('.dock-strip__tab[data-pane]').find((tab) => tab.dataset['pane'] === pane) ?? null;
  /** The next render's slide-out takes the focus (#494 D10). */
  let focusSlideOut = false;

  /** Slide `pane` out, in front of its group (D9: the one open before slides back). */
  const openSlideOut = (pane: string, focusIn = true) => {
    const group = groupOf(pane);
    if (!group) return;
    // A maximised window covers the strips and would cover the slide-out (#507 Q4, Q9).
    const was = JSON.stringify(work);
    uncoverDockPane(work, pane);
    group.activePane = pane;
    if (JSON.stringify(work) !== was) commit();
    focusSlideOut = focusIn;
    if (openPane() !== pane) visual({ autoHideOpen: pane, autoHideShare: null });
    watchOutside(true);
  };

  /** Slide it back. Focus inside it goes to its strip tab when asked (Escape), else where the user put it. */
  const closeSlideOut = (returnFocus = false) => {
    const pane = openPane();
    if (pane === null) return;
    endSlideOutResize();
    watchOutside(false);
    focusSlideOut = false;
    if (returnFocus) stripTabOf(pane)?.focus();
    visual({ autoHideOpen: null, autoHideShare: null });
  };

  /** A layout's `reveal` (#494 S4): slide that pane out, if it is auto-hidden and nothing owns the layout. Whether it did. */
  const revealSlideOut = (pane: string | undefined, focusIn: boolean): boolean => {
    if (!pane || interacting() || !isDockPaneAutoHidden(work, pane)) return false;
    openSlideOut(pane, focusIn);
    return true;
  };

  /** A layout change took the open pane off its strip: pinned, closed or replaced. */
  const dropStaleSlideOut = () => {
    const pane = openPane();
    if (pane !== null && !isDockPaneAutoHidden(work, pane)) closeSlideOut();
  };

  /** A strip tab (D10): opens its pane, or slides back the one already open; Shift pins the group (D12). */
  const pressStripTab = (pane: string, shift: boolean) => {
    if (shift) {
      pinPane(pane);
      return;
    }
    if (openPane() === pane) {
      closeSlideOut();
      return;
    }
    openSlideOut(pane);
    reportActivated(pane, null);
  };

  /** The caption's pin button (D13): the stack goes to its strip. Focus follows to the first tab. */
  const autoHidePane = (pane: string) => {
    const before = JSON.stringify(work);
    work = autoHideDockPane(work, pane, paneOptions());
    if (JSON.stringify(work) === before) return;
    const group = groupOf(pane);
    if (group && doc.activeElement && root.contains(doc.activeElement)) focusKey = { cls: 'dock-strip__tab', pane: group.panes[0] };
    commit();
    if (group) announce(dockLabel(labels().autoHidden, { title: title(pane), side: dockSideLabel(labels(), group.side) }));
  };

  /** Pin the group holding `pane` back (D4). Focus inside the slide-out follows the pane to its caption. */
  const pinPane = (pane: string) => {
    const group = groupOf(pane);
    if (!group) return;
    const front = group.activePane ?? group.panes[0];
    const slideOut = slideOutEl();
    const focused = !!doc.activeElement && (slideOut?.contains(doc.activeElement) || stripTabOf(pane) === doc.activeElement);
    work = pinDockPane(work, pane, paneOptions());
    closeSlideOut();
    if (focused) focusKey = { cls: 'dock-caption__title', pane: front };
    commit();
    announce(dockLabel(labels().pinned, { title: title(front) }));
  };

  /** Focus left the slide-out and its strip (D11): for a place outside the dock's overlays, it slides back. */
  const insideSlideOut = (node: Node | null): boolean => {
    if (!node) return false;
    const el = node instanceof Element ? node : node.parentElement;
    return !!el && (!!slideOutEl()?.contains(el) || !!closestOwn(el, '.dock-strip') || !!el.closest(`[${BODY_HOST_ATTRIBUTE}]`));
  };

  /**
   * A press outside the slide-out and the strips slides it back (D11), in the
   * capture phase on the document, before anything under it sees the press. By
   * default the press goes on to what it landed on; `consume` stops it there,
   * with its mouse events and its click.
   */
  let swallow: number | null = null;
  const onSwallowedClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    endSwallow();
  };
  const onSwallowedUp = (event: PointerEvent) => {
    if (event.pointerId !== swallow) return;
    event.stopPropagation();
    // The click follows this pointerup in the same task; a press that makes none ends the swallow here.
    setTimeout(endSwallow);
  };
  const endSwallow = () => {
    swallow = null;
    doc.removeEventListener('click', onSwallowedClick, true);
    doc.removeEventListener('pointerup', onSwallowedUp, true);
  };
  const onOutsidePress = (event: PointerEvent) => {
    if (openPane() === null || interacting() || paneMove || toolbarMove) return;
    const target = event.composedPath()[0];
    if (target instanceof Node && insideSlideOut(target)) return;
    closeSlideOut();
    if (api.inputs().autoHideOutsidePress !== 'consume') return;
    event.preventDefault();
    event.stopPropagation();
    endSwallow();
    swallow = event.pointerId;
    doc.addEventListener('click', onSwallowedClick, true);
    doc.addEventListener('pointerup', onSwallowedUp, true);
  };
  /**
   * Focus that lands outside the slide-out, the strips and the overlays slides it back (D11). On the document, not
   * the dock: focus that went into a body-host overlay (a dropdown opened in the pane) has left the dock already, so
   * the dock hears nothing when it moves on from there to the page. Focus that goes nowhere (a press on a bare spot)
   * fires nothing here: the press rule decides.
   */
  const onOutsideFocus = (event: FocusEvent) => {
    if (openPane() === null || interacting() || paneMove || toolbarMove) return;
    const target = event.composedPath()[0];
    if (target instanceof Node && !insideSlideOut(target)) closeSlideOut();
  };
  let watching = false;
  const watchOutside = (on: boolean) => {
    if (on === watching) return;
    watching = on;
    if (on) {
      doc.addEventListener('pointerdown', onOutsidePress, true);
      doc.addEventListener('focusin', onOutsideFocus, true);
    } else {
      doc.removeEventListener('pointerdown', onOutsidePress, true);
      doc.removeEventListener('focusin', onOutsideFocus, true);
    }
  };

  /* the slide-out's resizer (D8): its share across the docked area, by pointer and by the arrow keys */

  /** The tree's cell of the docked area: the docked area less its strips. */
  const treeCell = () => {
    const docked = dockedEl()?.getBoundingClientRect();
    if (!docked) return null;
    const strip = (side: DockTraySide) => ownAll(`.dock-strip--${side}`)[0]?.getBoundingClientRect();
    const left = docked.left + (strip('left')?.width ?? 0);
    const right = docked.right - (strip('right')?.width ?? 0);
    const top = docked.top + (strip('top')?.height ?? 0);
    const bottom = docked.bottom - (strip('bottom')?.height ?? 0);
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  };
  const clampShare = (share: number) => Math.min(DOCK_SLIDE_OUT_SHARE_RANGE.max, Math.max(DOCK_SLIDE_OUT_SHARE_RANGE.min, share));
  const sharedAt = (side: DockTraySide, x: number, y: number): number | null => {
    const cell = treeCell();
    if (!cell || cell.width <= 0 || cell.height <= 0) return null;
    const along = { left: (x - cell.left) / cell.width, right: (cell.right - x) / cell.width, top: (y - cell.top) / cell.height, bottom: (cell.bottom - y) / cell.height };
    return clampShare(along[side]);
  };
  const commitShare = (pane: string, share: number) => {
    const group = groupOf(pane);
    if (!group) return;
    group.share = share;
    commit();
  };

  let slideOutResize: { pointerId: number; pane: string; side: DockTraySide } | null = null;
  const onSlideOutResizeMove = (event: PointerEvent) => {
    if (!slideOutResize || event.pointerId !== slideOutResize.pointerId) return;
    const share = sharedAt(slideOutResize.side, event.clientX, event.clientY);
    if (share !== null) visual({ autoHideShare: share });
  };
  const onSlideOutResizeUp = (event: PointerEvent) => {
    if (!slideOutResize || event.pointerId !== slideOutResize.pointerId) return;
    const { pane } = slideOutResize;
    const share = api.state().visual.autoHideShare;
    endSlideOutResize();
    if (share !== null) commitShare(pane, share);
    visual({ autoHideShare: null });
  };
  function endSlideOutResize() {
    if (!slideOutResize) return;
    slideOutResize = null;
    win?.removeEventListener('pointermove', onSlideOutResizeMove);
    win?.removeEventListener('pointerup', onSlideOutResizeUp);
    win?.removeEventListener('pointercancel', onSlideOutResizeUp);
  }
  const beginSlideOutResize = (event: PointerEvent, resizer: HTMLElement) => {
    const pane = openPane();
    const side = resizer.dataset['side'] as DockTraySide | undefined;
    if (pane === null || !side || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    endSlideOutResize();
    slideOutResize = { pointerId: event.pointerId, pane, side };
    win?.addEventListener('pointermove', onSlideOutResizeMove);
    win?.addEventListener('pointerup', onSlideOutResizeUp);
    win?.addEventListener('pointercancel', onSlideOutResizeUp);
  };
  /** A strip is a toolbar (§5.4): the arrows along it, Home and End move focus over its tabs; the focused one is its Tab stop. */
  const onStripTabKey = (event: KeyboardEvent, tab: HTMLElement) => {
    const strip = tab.closest<HTMLElement>('.dock-strip');
    const tabs = Array.from(strip?.querySelectorAll<HTMLElement>('.dock-strip__tab[data-pane]') ?? []);
    const side = strip?.dataset['side'];
    const index = rovingTarget(
      event.key,
      { count: tabs.length, from: tabs.indexOf(tab), orientation: side === 'left' || side === 'right' ? 'vertical' : 'horizontal' },
      event,
    );
    if (index === null) return;
    event.preventDefault();
    event.stopPropagation();
    tabs[index]?.focus();
  };

  /** Escape inside the slide-out slides it back, after its content had the key (D11). Focus goes to its strip tab. */
  const onSlideOutEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || openPane() === null || paneMove || toolbarMove) return;
    if (!(event.target instanceof Node) || !slideOutEl()?.contains(event.target)) return;
    event.preventDefault();
    closeSlideOut(true);
  };

  /** The arrows grow the slide-out away from its side and shrink it back; Home and End go to the limits. */
  const onSlideOutResizeKey = (event: KeyboardEvent, resizer: HTMLElement) => {
    const pane = openPane();
    const side = resizer.dataset['side'] as DockTraySide | undefined;
    const group = pane === null ? null : groupOf(pane);
    if (pane === null || !side || !group) return;
    const grow: Record<DockTraySide, string> = { left: 'ArrowRight', right: 'ArrowLeft', top: 'ArrowDown', bottom: 'ArrowUp' };
    const shrink: Record<DockTraySide, string> = { left: 'ArrowLeft', right: 'ArrowRight', top: 'ArrowUp', bottom: 'ArrowDown' };
    const current = group.share ?? DOCK_SLIDE_OUT_SHARE;
    const step = event.shiftKey ? 0.1 : 0.02;
    const next =
      event.key === grow[side] ? current + step : event.key === shrink[side] ? current - step : event.key === 'Home' ? 0 : event.key === 'End' ? 1 : null;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    commitShare(pane, clampShare(next));
  };

  /* ----- maximise and restore (#507) ----- */

  /**
   * What a maximise hides (S1, S2): a docked stack under a maximised one, and anything a maximised window covers (it is
   * inert). Read from the DOM, which is what the user sees: no drop target, no focus.
   */
  const hiddenByMaximize = (el: Element): boolean =>
    !!el.closest('[inert]') || (!!el.closest('.dock-docked[data-maximized] > .dock-split') && !el.closest('.dock-stack[data-maximized]'));

  /**
   * Maximise or restore the stack or window holding `pane` (D8): the button, a double-click, the menu and the
   * shortcut. A gesture's, so it announces (§5.6). Whether anything changed.
   */
  const toggleMaximize = (pane: string): boolean => {
    if (interacting()) return false;
    const was = isDockPaneMaximized(work, pane);
    const before = JSON.stringify(work);
    work = was ? restoreDockPane(work, pane, paneOptions()) : maximizeDockPane(work, pane, paneOptions());
    if (JSON.stringify(work) === before) return false;
    // A window maximised from the keyboard or the menu comes to the top, as a press would bring it.
    const index = was ? -1 : work.floating.findIndex((window) => collectPaneNames(window.root).includes(pane));
    if (index >= 0) raiseWindow(index);
    // A slide-out stays open over a maximised stack (D6), never under a maximised window (Q4).
    if (dockCoveringWindow(work) && openPane() !== null) closeSlideOut();
    commit();
    announce(dockLabel(was ? labels().restored : labels().maximized, { title: title(pane) }));
    return true;
  };

  /**
   * Something docks into the tree (D9, Q9): what would hide it is restored first. Every maximised window covers the
   * tree; the maximised stack keeps its maximise only when `into` is that stack (a drop in its middle).
   */
  const uncoverDocking = (into: DockStackNode | null = null) => {
    work.floating.forEach((window) => delete window.maximized);
    const stack = dockMaximizedStack(work);
    if (stack && stack !== into) delete work.maximized;
  };

  /** A pane leaving the maximised stack, by a drag or a move, restores it (D9): the user is rearranging the tree. */
  const leaveMaximized = (source: DockStackNode) => {
    if (dockMaximizedStack(work) === source) delete work.maximized;
  };

  /**
   * Where a stack stands in the tree: a maximised stack is lifted over the whole tree, and its splitter panel keeps its
   * place (S1). A pane dragged or moved out of it takes that size, never the dock's whole size.
   */
  const placeOf = (stack: HTMLElement | null): HTMLElement | null => (stack?.hasAttribute('data-maximized') ? stack.parentElement : stack);

  /* ----- the context menu (#507 S5) ----- */

  /** The control the menu gives the focus back to. */
  let menuOrigin: FocusKey | null = null;
  /** A key opened the menu: the browser's own contextmenu event for that key is still to come, and is swallowed. */
  let menuFromKey = false;
  /** The next render's menu takes the focus. */
  let focusMenu = false;
  /** The last press's pointer type: a touch long press is a drag (#474), never a menu. */
  let pressType = '';
  const menuEl = () => ownAll('.dock-menu')[0] ?? null;
  const menuItems = () => Array.from(menuEl()?.querySelectorAll<HTMLElement>('.dock-menu__item') ?? []);

  /** What a press or a key on `target` opens a menu for (D8): a tab, a tool caption's title, a window's caption. */
  const menuTargetOf = (target: EventTarget | null): { pane: string; origin: FocusKey; anchor: HTMLElement } | null => {
    if (closestOwn(target, '.dock-maximize, .dock-floating__close, .dock-caption__close, .dock-caption__pin, .dock-tab__close')) return null;
    const control = closestOwn(target, '.dock-tab[data-pane], .dock-caption__title[data-pane]');
    if (control) {
      const pane = control.dataset['pane'] ?? '';
      return { pane, origin: { cls: control.classList.contains('dock-tab') ? 'dock-tab' : 'dock-caption__title', pane }, anchor: control };
    }
    const chrome = closestOwn(target, '.dock-floating__chrome');
    const index = chrome ? floatingIndexOf(chrome) : -1;
    const window = index >= 0 && !toolbarOfWindow(index) ? work.floating[index] : undefined;
    const pane = window ? (window.activePane ?? findFirstPaneName(window.root)) : null;
    if (!chrome || !pane) return null;
    // A document window's title is no control: its tab takes the focus back.
    const titleEl = chrome.querySelector<HTMLElement>('.dock-floating__title[data-pane]');
    return { pane, origin: titleEl ? { cls: 'dock-floating__title', pane } : { cls: 'dock-tab', pane }, anchor: titleEl ?? chrome };
  };

  /** Open the menu of `pane` at `x`, `y` in the root's box. Whether it opened: a pane with no command has none. */
  const openMenu = (pane: string, origin: FocusKey, x: number, y: number, fromKey: boolean): boolean => {
    if (dockMenuCommands(work, pane, paneOptions()).length === 0) return false;
    menuOrigin = origin;
    menuFromKey = fromKey;
    focusMenu = true;
    visual({ menu: { pane, x, y, active: 0 } });
    watchMenu(true);
    return true;
  };

  /** Close the menu; Escape, Tab and a command give the focus back to the control it was opened from. */
  const closeMenu = (returnFocus = false) => {
    if (!api.state().visual.menu) return;
    watchMenu(false);
    const origin = menuOrigin;
    menuOrigin = null;
    menuFromKey = false;
    focusMenu = false;
    // Before the menu goes, so focus never falls to the body with it.
    if (returnFocus && origin) {
      focusKey = origin;
      ownAll(`.${origin.cls}[data-pane]`)
        .find((el) => el.dataset['pane'] === origin.pane && enabled(el))
        ?.focus();
    }
    visual({ menu: null });
  };

  /** A press outside the menu, or focus going outside it, closes it; the press goes on to what it landed on. */
  const onMenuOutside = (event: Event) => {
    const target = event.target;
    if (target instanceof Node && menuEl()?.contains(target)) return;
    closeMenu();
  };
  let watchingMenu = false;
  const watchMenu = (on: boolean) => {
    if (on === watchingMenu) return;
    watchingMenu = on;
    if (on) {
      doc.addEventListener('pointerdown', onMenuOutside, true);
      doc.addEventListener('focusin', onMenuOutside, true);
    } else {
      doc.removeEventListener('pointerdown', onMenuOutside, true);
      doc.removeEventListener('focusin', onMenuOutside, true);
    }
  };

  /** Up, Down, Home and End move through the items; Escape and Tab close the menu. Enter and Space press the item. */
  const onMenuKey = (event: KeyboardEvent, item: HTMLElement) => {
    const menu = api.state().visual.menu;
    const items = menuItems();
    const from = items.indexOf(item);
    if (!menu || from < 0) return;
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }
    const next = rovingTarget(
      event.key,
      { count: items.length, from, orientation: 'vertical', wrap: true, rtl: false },
      { altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey },
    );
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    items[next]?.focus();
    visual({ menu: { ...menu, active: next } });
  };

  /** The path of the stack holding `pane`, from the layout: a pane behind a tab has no seated host to ask. */
  const layoutPathOf = (pane: string): DockPath | null => {
    const found: DockPath[] = [];
    forEachStack(work.root, (stack, segments) => {
      if (stack.panes.includes(pane)) found.push({ type: 'docked', segments });
    });
    work.floating.forEach((window, index) =>
      forEachStack(window.root, (stack, segments) => {
        if (stack.panes.includes(pane)) found.push({ type: 'floating', index, segments });
      }),
    );
    return found[0] ?? null;
  };

  /** A menu item (Q6): each does what its gesture does elsewhere, with focus back on the tab or caption first. */
  const runMenuCommand = (command: DockMenuCommand) => {
    const menu = api.state().visual.menu;
    if (!menu || !dockMenuCommands(work, menu.pane, paneOptions()).includes(command)) return;
    const pane = menu.pane;
    closeMenu(true);
    if (command === 'maximize' || command === 'restore') toggleMaximize(pane);
    else if (command === 'autoHide') autoHidePane(pane);
    else if (command === 'close') closePanes([pane]);
    else {
      const path = layoutPathOf(pane);
      if (!path) return;
      if (command === 'move') beginPaneMove(pane, path);
      else {
        // Move mode's F (#474 D8): the same window, at the same cascade.
        paneMove = { paneName: pane, sourcePath: path };
        paneMoveIndex = null;
        commitMoveAsFloat();
      }
    }
  };

  /** Right-click on a tab, a tool caption's title or a window's caption (D8). */
  const onContextMenu = (event: MouseEvent) => {
    // The event of the key that opened the menu, or a right-click inside it: no browser menu over ours.
    if (menuFromKey || closestOwn(event.target, '.dock-menu')) {
      event.preventDefault();
      return;
    }
    if (pressType === 'touch' || interacting()) return;
    const found = menuTargetOf(event.target);
    if (!found) return;
    const host = hostRect();
    if (openMenu(found.pane, found.origin, event.clientX - host.left, event.clientY - host.top, false)) event.preventDefault();
  };

  /** The pane focus is in, for the shortcut (S4): its tab, caption or content, in a stack or a window. */
  const focusedMaximizePane = (target: EventTarget | null): string | null => {
    const stack = closestOwn(target, '.dock-stack[data-active-pane]');
    if (stack) return stack.dataset['activePane'] ?? null;
    const floating = closestOwn(target, '.dock-floating');
    const index = floating ? floatingIndexOf(floating) : -1;
    const window = index >= 0 ? work.floating[index] : undefined;
    return window ? (window.activePane ?? findFirstPaneName(window.root)) : null;
  };

  /**
   * Shift+Alt+Enter (D8, S4): maximise or restore where focus is. In the bubble phase, after the pane's content: an
   * app that binds the chord itself calls preventDefault and keeps it. Not in either move mode, which owns its keys.
   */
  const onMaximizeKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || paneMove || toolbarMove) return;
    if (event.key !== 'Enter' || !event.shiftKey || !event.altKey || event.ctrlKey || event.metaKey) return;
    const pane = focusedMaximizePane(event.target);
    if (pane && toggleMaximize(pane)) event.preventDefault();
  };

  /* ----- hit-testing ----- */

  /**
   * The dock's single hit-test: its own elements under a client point,
   * topmost first. The floating window under a drag is skipped, so a drop can
   * target the stack beneath it even before its transparency has rendered.
   * So is whatever a maximise hides (#507 S1, S2).
   */
  const elementsAt = (x: number, y: number): HTMLElement[] => {
    const dragged =
      floatingDrag?.index ??
      (drag && drag.floatingIndex !== null && drag.floatingIndex >= 0 ? drag.floatingIndex : null) ??
      (toolbarDrag && toolbarWindowIndex(toolbarDrag.pane) >= 0 ? toolbarWindowIndex(toolbarDrag.pane) : null);
    const draggedPath = dragged === null ? null : formatPath({ type: 'floating', index: dragged, segments: [] });
    const found = typeof doc.elementsFromPoint === 'function' ? doc.elementsFromPoint(x, y) : [];
    return found.filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        own(el) &&
        (draggedPath === null || el.closest<HTMLElement>('.dock-floating')?.dataset['path'] !== draggedPath) &&
        !hiddenByMaximize(el),
    );
  };

  const isJoystickPart = (el: HTMLElement) =>
    el.classList.contains('dock-drop-joystick') || el.classList.contains('dock-drop-joystick__button') || el.classList.contains('dock-drop-joystick__spacer');

  const findStackAtPoint = (x: number, y: number): HTMLElement | null => {
    const elements = elementsAt(x, y);
    for (const el of elements) {
      if (el.classList.contains('dock-stack')) return el;
      if (joystick && isJoystickPart(el)) return stackEl(joystick.path) ?? (joystick.path === 'd:' ? dockedEl() : null);
    }
    // With every pane floating, the empty docked surface is the main drop target.
    const docked = dockedEl();
    return !work.root && docked && elements.includes(docked) ? docked : null;
  };

  const centerOnly = () => !!joystick && !work.root && joystick.path === formatPath({ type: 'docked', segments: [] });

  const findDropZoneByPoint = (x: number, y: number): DropZone | null => {
    if (!joystick) return null;
    for (const el of elementsAt(x, y)) {
      if (!el.classList.contains('dock-drop-joystick__button')) continue;
      const zone = el.dataset['zone'];
      if (isDropZone(zone) && (!centerOnly() || zone === 'center')) return zone;
    }
    return null;
  };

  /* ----- drop indicator + joystick ----- */

  const setJoystickZone = (zone: DropZone | null) => {
    if (!joystick) return;
    // Keep the last zone across hit-test gaps between the buttons.
    joystick.zone = zone ?? joystick.zone;
  };

  const computeDropZone = (stack: HTMLElement, point: { clientX: number; clientY: number } | null, hint?: DropZone | null): DropZone | null => {
    if (isDropZone(hint)) {
      setJoystickZone(hint);
      return hint;
    }
    const pointZone = point && Number.isFinite(point.clientX) && Number.isFinite(point.clientY) ? findDropZoneByPoint(point.clientX, point.clientY) : null;
    if (pointZone) {
      setJoystickZone(pointZone);
      return pointZone;
    }
    // Sticky while hovering the same stack's joystick.
    if (joystick && joystick.path === stack.dataset['path'] && joystick.zone) return joystick.zone;
    return null;
  };

  const hideDropIndicator = () => {
    joystick = null;
    const v = api.state().visual;
    if (v.indicator || v.joystick || v.edgeSide) visual({ indicator: null, joystick: null, edgeSide: null });
  };

  /* ----- edge guides (#474 D17) ----- */

  const edgeSideAt = (x: number, y: number): DockTraySide | null => {
    if (!api.state().visual.edgeGuides) return null;
    const side = elementsAt(x, y).find((el) => el.classList.contains('dock-edge-guide'))?.dataset['side'];
    return isTraySide(side) ? side : null;
  };

  /** What `size` takes of the docked area along `side`: its own extent, at most half. */
  const edgeShare = (side: DockTraySide, size: DockSize | null): number => {
    const area = sizeOf(dockedEl());
    const horizontal = side === 'left' || side === 'right';
    const extent = area ? (horizontal ? area.width : area.height) : 0;
    const along = size ? (horizontal ? size.width : size.height) : 0;
    return extent > 0 && along > 0 ? Math.min(0.5, along / extent) : EDGE_SHARE_FALLBACK;
  };

  const showEdgeIndicator = (side: DockTraySide, size: DockSize | null) => {
    const area = dockedEl()?.getBoundingClientRect();
    if (!area) return;
    const host = hostRect();
    const share = edgeShare(side, size);
    const box = { left: area.left - host.left, top: area.top - host.top, width: area.width, height: area.height };
    const part =
      side === 'left'
        ? { ...box, width: box.width * share }
        : side === 'right'
          ? { ...box, left: box.left + box.width * (1 - share), width: box.width * share }
          : side === 'top'
            ? { ...box, height: box.height * share }
            : { ...box, top: box.top + box.height * (1 - share), height: box.height * share };
    joystick = null;
    visual({ indicator: { ...part, z: OVERLAY_Z - 1 }, joystick: null, edgeSide: side });
  };

  /** Dock `node` along an outer edge of the whole layout, with the share its size gives it. */
  const dockAtEdge = (node: DockLayoutNode, side: DockTraySide, size: DockSize | null) => {
    work.root = dockNodeAtEdge(work.root, node, side, edgeShare(side, size));
    fit(collectPaneNames(node));
  };

  const overlayZ = (path: DockPath | null) =>
    path?.type === 'floating' ? floatingZIndex(work.floating[path.index], path.index) + 100 : 100;

  const showDropIndicator = (stack: HTMLElement, zone: DropZone | null) => {
    const targetPath = parsePath(stack.dataset['path']);
    if (targetPath && drag && isOrIsAncestorOf(targetPath, drag.sourcePath)) return;
    const rect = stack.getBoundingClientRect();
    const host = hostRect();
    const pathStr = stack.dataset['path'] ?? '';
    if (joystick && joystick.path !== pathStr) joystick = null;
    joystick = joystick ?? { path: pathStr, zone: null };
    if (zone) joystick.zone = zone;
    const z = overlayZ(targetPath);
    let left = rect.left - host.left;
    let top = rect.top - host.top;
    let width = rect.width;
    let height = rect.height;
    if (zone === 'left' || zone === 'right') {
      width = rect.width / 2;
      if (zone === 'right') left += rect.width / 2;
    } else if (zone === 'top' || zone === 'bottom') {
      height = rect.height / 2;
      if (zone === 'bottom') top += rect.height / 2;
    }
    visual({
      edgeSide: null,
      indicator: zone ? { left, top, width, height, z } : null,
      joystick: {
        left: rect.left - host.left + rect.width / 2,
        top: rect.top - host.top + rect.height / 2,
        z: z + 1,
        path: pathStr,
        zone: joystick.zone,
        centerOnly: centerOnly(),
      },
    });
  };

  /* ----- split weights and intersection handles ----- */

  const pushed = new WeakMap<HTMLElement, string>();
  /** What a splitter was last given: the split it showed, and its weights. */
  const pushKey = (node: DockSplitNode) => `${dockSplitSignature(node)}${JSON.stringify(normalizeSizesArray(node.sizes, node.children.length))}`;
  /** Frames a fit has waited for its render (#498 D3). */
  let fitAttempts = 0;

  /**
   * Push stored weights into each split's splitter as pixels, once per change. A split the app gave no weights
   * gets even ones (#498 D4: the layout keeps none until a fit or a resize writes them), unless one of its stacks
   * is being fitted: then the fit writes them (#504 S3). A split whose DOM still shows the split that stood at its
   * path before is retried, like a splitter that has not attached yet (D2), and so is one that still shows a locked
   * panel: its fit is over, but the front has not rendered that, and the splitter would leave the panel out of the
   * weights (#511 D3). Runs after every render (`afterRender`) and in the layout frame.
   */
  const pushSplitSizes = (attempt = 0) => {
    let retry = false;
    const fitting = api.state().visual.fitting;
    ownAll('.dock-split').forEach((split) => {
      const path = parsePath(split.dataset['path']);
      const node = path ? resolveSplitNode(path, work.root, work.floating) : null;
      const splitter = splitterOf(split);
      if (!node || !splitter) return;
      // A split with a stack being fitted gets its weights from the fit, and the fit's render pushes them (#504 S3).
      // Pushed now, the others would be painted at weights the fit is about to replace, around a content-sized panel.
      if (node.children.some((child) => child.kind === 'stack' && child.panes.some((pane) => fitting.includes(pane)))) return;
      const key = pushKey(node);
      if (pushed.get(splitter) === key) return;
      const control = splitterControl(splitter);
      // The splitter renders its panels itself, after the dock in some fronts (Lit): sizes pushed before they are all
      // there are kept but not applied, so wait for them; their render calls this again (`afterRender`).
      const shown = paneElementsOf(splitter);
      if (!control || split.dataset['children'] !== dockSplitSignature(node) || shown.length !== node.children.length || shown.some((pane) => pane?.hasAttribute('data-size'))) {
        retry = true;
        return;
      }
      const rect = splitter.getBoundingClientRect();
      const size = node.direction === 'horizontal' ? rect.width : rect.height;
      if (!Number.isFinite(size) || size <= 0) return;
      control.setPanelSizes(normalizeSizesArray(node.sizes, node.children.length).map((w) => w * size));
      pushed.set(splitter, key);
    });
    // A splitter attaches after its first render, and a front renders a new layout after this frame at times; try again next frame.
    if (retry && attempt < 10) frame(() => pushSplitSizes(attempt + 1));
  };

  /**
   * Whether every split around this one shows its weights. A stack's size can depend on the panel it stands in (a
   * toolbar that wraps is higher in a narrow column), and that panel may be waiting for a fit of its own (#511 D2).
   */
  const isSettled = (split: HTMLElement): boolean => {
    const around = split.parentElement?.closest<HTMLElement>('.dock-split');
    if (!around || !root.contains(around)) return true;
    const path = parsePath(around.dataset['path']);
    const node = path ? resolveSplitNode(path, work.root, work.floating) : null;
    const splitter = splitterOf(around);
    return !!node && !!splitter && pushed.get(splitter) === pushKey(node) && isSettled(around);
  };

  /** Fit the stacks of `panes` when they next render (#493 D2): their `size` for one frame, then a weight. */
  const fit = (panes: readonly string[]) => {
    const fitting = api.state().visual.fitting;
    const next = [...new Set([...fitting, ...panes])];
    if (next.length === fitting.length) return;
    // New work: the wait for its render starts again (#498 D3).
    fitAttempts = 0;
    visual({ fitting: next });
  };

  /**
   * The fitting step (#493 D2). A stack being fitted renders at its `size`
   * (the splitter's content-sized or fixed panel), so it is measured where it
   * now stands, in the orientation it now has. Its split's panels are read
   * back as weights, and the stack leaves `fitting`: from then on it is
   * weighted like the rest, and the user resizes it.
   *
   * It only ever measures a split whose DOM shows it (#498 D2: `data-children`
   * matches): a frame can run before the front has rendered a new layout (React
   * renders in a later task; zoneless Angular races a timer against a frame),
   * and the split that stood at the same path before is not this one. Whether a
   * pane still has a split to be fitted in is read from the layout (D1), so a
   * split the front has not rendered yet is waited for, never given up on. A
   * split that has no size yet (hidden, not laid out) waits too, and so does one in a split that is itself still
   * to get its weights (`isSettled`): nested fits run from the outside in, one render apart.
   */
  const fitPending = () => {
    const fitting = api.state().visual.fitting;
    if (fitting.length === 0) {
      fitAttempts = 0;
      return;
    }
    const done = new Set<string>();
    let weighed = false;
    ownAll('.dock-split').forEach((split) => {
      const path = parsePath(split.dataset['path']);
      const node = path ? resolveSplitNode(path, work.root, work.floating) : null;
      const splitter = splitterOf(split);
      if (!node || !splitter || split.dataset['children'] !== dockSplitSignature(node)) return;
      const fresh = node.children.flatMap((child) => (child.kind === 'stack' ? child.panes.filter((pane) => fitting.includes(pane)) : []));
      if (fresh.length === 0 || !isSettled(split)) return;
      const axis = node.direction === 'horizontal' ? 'width' : 'height';
      const paneEls = paneElementsOf(splitter);
      const sized = node.children.map(
        (child) => child.kind === 'stack' && child.panes.some((pane) => fitting.includes(pane)) && dockStackStartSize(child, paneOptions()) !== null,
      );
      // The framework has not rendered the stack at its size yet: measuring now would read the weight back.
      const unrendered = sized.some((s, i) => s && !paneEls[i]?.hasAttribute('data-size'));
      const extent = splitter.getBoundingClientRect()[axis] - dividersOf(splitter).reduce((sum, el) => sum + el.getBoundingClientRect()[axis], 0);
      const fitted = paneEls.map((el, i) => (sized[i] ? el?.getBoundingClientRect()[axis] ?? 0 : 0));
      if (unrendered || paneEls.length !== node.children.length || !(extent > 0) || sized.some((s, i) => s && !(fitted[i] > 0))) return;
      // The fitted panels keep what they measured; the others share the rest by the weights they had.
      // (Their own pixels are not final in this frame: the splitter refits them on its next one.)
      const weights = normalizeSizesArray(node.sizes, node.children.length);
      const othersWeight = weights.reduce((sum, w, i) => (sized[i] ? sum : sum + w), 0);
      const rest = Math.max(0, extent - fitted.reduce((sum, px) => sum + px, 0));
      const pixels = weights.map((w, i) => (sized[i] ? fitted[i] : othersWeight > 0 ? (rest * w) / othersWeight : 0));
      const total = pixels.reduce((sum, px) => sum + px, 0);
      if (!(total > 0)) return;
      node.sizes = pixels.map((px) => px / total);
      weighed = true;
      fresh.forEach((pane) => done.add(pane));
    });
    // A fitted pane that is no longer in a split of the layout (it was floated, closed, or its split went) is done
    // too. Read from the layout, not the DOM: a split the front has not rendered yet is still to come (#498 D1).
    const inSplits = new Set(dockSplitPanes(work));
    fitting.filter((pane) => !inSplits.has(pane)).forEach((pane) => done.add(pane));
    if (done.size > 0) visual({ fitting: fitting.filter((pane) => !done.has(pane)) });
    if (weighed) commitWeights();
    // Try a few more frames for a stack still waiting. Its render wakes it again (the MutationObserver, D3), and a dock
    // without a size retries when it gets one (the ResizeObserver).
    const waiting = fitting.some((pane) => !done.has(pane));
    fitAttempts = waiting ? fitAttempts + 1 : 0;
    if (done.size > 0 || (waiting && fitAttempts < 10)) scheduleLayoutFrame();
  };

  let intersectionTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Re-measure the handles after the layout settles: past the splitter's own
   * size-pinning frame, so the dividers read their final positions.
   */
  const scheduleIntersections = () => {
    if (intersectionTimer !== null) return;
    intersectionTimer = setTimeout(() => {
      intersectionTimer = null;
      renderIntersections();
    }, 5);
  };

  const layerKey = (el: HTMLElement) => el.closest<HTMLElement>('.dock-floating')?.dataset['path'] ?? 'd';

  const renderIntersections = () => {
    const rootRect = hostRect();
    if (corner) {
      // Keep the dragged handle (it holds the pointer capture); follow its dividers.
      const h0 = corner.hs[0];
      const v0 = corner.vs[0];
      const hDiv = h0 ? dividersOf(h0.splitter)[h0.index] : null;
      const vDiv = v0 ? dividersOf(v0.splitter)[v0.index] : null;
      const current = api.state().visual.intersections.find((i) => i.key === corner?.key);
      if (hDiv && vDiv && current) {
        const hr = hDiv.getBoundingClientRect();
        const vr = vDiv.getBoundingClientRect();
        const x = vr.left + vr.width / 2 - rootRect.left;
        visual({ intersections: [{ ...current, x, y: hr.top + hr.height / 2 - rootRect.top, valueNow: percentOf(x, rootRect.width) }] });
      }
      return;
    }
    type Divider = { rect: DOMRect; pathStr: string; index: number; layer: string };
    const hs: Divider[] = [];
    const vs: Divider[] = [];
    ownAll('.dock-split').forEach((split) => {
      const pathStr = split.dataset['path'] ?? '';
      const layer = layerKey(split);
      dividersOf(splitterOf(split)).forEach((el, index) => {
        // A divider beside a fixed or auto panel moves nothing (#474 D13): no handle on it.
        if (el.hasAttribute('data-inert')) return;
        const info = { rect: el.getBoundingClientRect(), pathStr, index, layer };
        // A horizontal split flows left-to-right, so its bars are vertical.
        if (split.dataset['direction'] === 'horizontal') vs.push(info);
        else hs.push(info);
      });
    });
    // Crossings that round to the same pixel share a handle; only one layer's dividers pair up.
    const groups = new Map<string, { x: number; y: number; pairs: { h: { pathStr: string; index: number }; v: { pathStr: string; index: number } }[] }>();
    hs.forEach((h) => {
      const cy = h.rect.top + h.rect.height / 2;
      vs.forEach((v) => {
        if (h.layer !== v.layer) return;
        const cx = v.rect.left + v.rect.width / 2;
        const dx = cx < h.rect.left ? h.rect.left - cx : cx > h.rect.right ? cx - h.rect.right : 0;
        const dy = cy < v.rect.top ? v.rect.top - cy : cy > v.rect.bottom ? cy - v.rect.bottom : 0;
        if (dx > INTERSECTION_TOLERANCE_PX || dy > INTERSECTION_TOLERANCE_PX) return;
        const x = cx - rootRect.left;
        const y = cy - rootRect.top;
        const key = `${Math.round(x)}:${Math.round(y)}`;
        const group = groups.get(key) ?? { x, y, pairs: [] };
        group.pairs.push({ h: { pathStr: h.pathStr, index: h.index }, v: { pathStr: v.pathStr, index: v.index } });
        groups.set(key, group);
      });
    });
    const intersections: DockIntersection[] = [...groups.values()].map((group) => {
      const first = group.pairs[0];
      return {
        key: `${first.h.pathStr}:${first.h.index}|${first.v.pathStr}:${first.v.index}`,
        x: group.x,
        y: group.y,
        pairs: JSON.stringify(group.pairs),
        // A focusable separator needs a value: the vertical divider's position.
        valueNow: percentOf(group.x, rootRect.width),
      };
    });
    if (JSON.stringify(intersections) !== JSON.stringify(api.state().visual.intersections)) visual({ intersections });
  };

  const percentOf = (value: number, total: number) => (total > 0 ? Math.min(100, Math.max(0, Math.round((value / total) * 100))) : 0);

  /**
   * A split's pixel sizes as weights (#474 D13): a panel being fitted (#493
   * D2), which no divider moves for its one frame, keeps the weight it had, and
   * the others share theirs by their pixels.
   */
  const weightsFromPixels = (node: DockSplitNode, pixels: readonly number[]): number[] | null => {
    if (pixels.length !== node.children.length) return null;
    const locked = dockSplitConstraints(node, paneOptions(), minPane(), api.state().visual.fitting).map((c) => c.size !== null);
    const old = node.sizes?.length === node.children.length ? node.sizes : node.children.map(() => 1);
    const flexWeight = old.reduce((sum, w, i) => (locked[i] ? sum : sum + Math.max(w, 0)), 0);
    const flexPixels = pixels.reduce((sum, px, i) => (locked[i] ? sum : sum + Math.max(px, 0)), 0);
    if (flexPixels <= 0) return null;
    const total = flexWeight > 0 ? flexWeight : pixels.length;
    return old.map((w, i) => (locked[i] ? w : (Math.max(pixels[i], 0) / flexPixels) * total));
  };

  const handlePairs = (handle: HTMLElement) => parseIntersectionPairs(handle.dataset['pairs'], handle.dataset['key']);

  const onIntersectionKeyDown = (event: KeyboardEvent, handle: HTMLElement) => {
    const horizontalKey = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const verticalKey = event.key === 'ArrowUp' || event.key === 'ArrowDown';
    const homeEnd = event.key === 'Home' || event.key === 'End';
    if (!horizontalKey && !verticalKey && !homeEnd) return;
    const pairs = handlePairs(handle);
    if (pairs.length === 0) return;
    event.preventDefault();
    // Left/Right and Home/End drive the vertical bar, Up/Down the horizontal one.
    const target = horizontalKey || homeEnd ? pairs[0].v : pairs[0].h;
    splitterControl(splitterAt(parsePath(target.pathStr)))?.resizeDividerBy(target.index, event.key as SplitterResizeKey, event.shiftKey);
  };

  const beginCornerResize = (event: PointerEvent, handle: HTMLElement) => {
    event.preventDefault();
    const pairs = handlePairs(handle);
    const resolve = ({ pathStr, index }: { pathStr: string; index: number }, start: number): CornerTrack | null => {
      const path = parsePath(pathStr);
      const splitter = splitterAt(path);
      const sizes = splitterControl(splitter)?.getPanelSizes() ?? [];
      return path && splitter && sizes.length > 0 ? { path: clonePath(path), index, splitter, initialSizes: sizes, start } : null;
    };
    const hs = pairs.map((p) => resolve(p.h, event.clientY)).filter((e): e is CornerTrack => e !== null);
    const vs = pairs.map((p) => resolve(p.v, event.clientX)).filter((e): e is CornerTrack => e !== null);
    if (hs.length === 0 && vs.length === 0) return;
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      /* capture may be unavailable; the window listeners still drive the resize */
    }
    const rect = (track: CornerTrack | undefined) => (track ? dividersOf(track.splitter)[track.index]?.getBoundingClientRect() ?? null : null);
    const vr = rect(vs[0]);
    const hr = rect(hs[0]);
    const dividers = ownAll('.dock-split').flatMap((split) =>
      dividersOf(splitterOf(split)).map((el) => ({
        direction: split.dataset['direction'] as 'horizontal' | 'vertical' | undefined,
        rect: el.getBoundingClientRect(),
      })),
    );
    const targets = collectCornerSnapTargets({ x: vr ? vr.left + vr.width / 2 : null, y: hr ? hr.top + hr.height / 2 : null }, dividers, hostRect());
    const key = handle.dataset['key'] ?? '';
    corner = { pointerId: event.pointerId, handle, key, hs, vs, snapX: targets.x, snapY: targets.y };
    visual({ resizingIntersection: key });
    startPointerTracking();
  };

  const moveCornerResize = (event: PointerEvent) => {
    const state = corner;
    if (!state || state.pointerId !== event.pointerId) return;
    const rootRect = hostRect();
    const x = snapToNearestTarget(event.clientX, state.snapX.map((sx) => rootRect.left + sx), CORNER_SNAP_PX);
    const y = snapToNearestTarget(event.clientY, state.snapY.map((sy) => rootRect.top + sy), CORNER_SNAP_PX);
    const apply = (track: CornerTrack, delta: number) => {
      const node = resolveSplitNode(track.path, work.root, work.floating);
      if (!node) return;
      const resized = resizeTrackPair(track.initialSizes, track.index, delta, minPane(), event.shiftKey);
      const weights = resized ? weightsFromPixels(node, resized.pixels) : null;
      // An unmeasured track has nothing to redistribute: keep the stored weights.
      if (!resized || !weights) return;
      node.sizes = weights;
      splitterControl(track.splitter)?.setPanelSizes(resized.pixels);
      pushed.set(track.splitter, pushKey(node));
    };
    state.hs.forEach((h) => apply(h, y - h.start));
    state.vs.forEach((v) => apply(v, x - v.start));
    // setPanelSizes is silent, so follow the dividers ourselves.
    scheduleIntersections();
  };

  const endCornerResize = (pointerId: number) => {
    const state = corner;
    if (!state || state.pointerId !== pointerId) return;
    try {
      state.handle.releasePointerCapture(pointerId);
    } catch {
      /* already released */
    }
    corner = null;
    visual({ resizingIntersection: null });
    commitWeights();
    scheduleIntersections();
  };

  const onIntersectionDoubleClick = (event: MouseEvent, handle: HTMLElement) => {
    event.preventDefault();
    const pairs = handlePairs(handle);
    if (pairs.length === 0) return;
    const splitNodeAt = (pathStr: string) => {
      const path = parsePath(pathStr);
      return path ? resolveSplitNode(path, work.root, work.floating) : null;
    };
    const plan = planIntersectionResize(pairs, previousSplitSizes, (pathStr) => {
      const node = splitNodeAt(pathStr);
      return node ? { sizes: node.sizes, childCount: node.children.length } : null;
    });
    plan.remember.forEach(({ pathStr, sizes }) => previousSplitSizes.set(pathStr, sizes));
    plan.writes.forEach(({ pathStr, sizes }) => {
      const node = splitNodeAt(pathStr);
      if (node) node.sizes = sizes;
    });
    if (plan.clearStored) previousSplitSizes.clear();
    commitWeights();
    scheduleIntersections();
  };

  /* ----- floating windows ----- */

  const liveFloating = (index: number) => {
    const floating = work.floating[index];
    if (floating) visual({ floatingLive: { index, bounds: { ...floating.bounds }, z: floatingZIndex(floating, index) } });
  };

  /** Every pane in a window may move: else the window stays put. */
  const windowMovable = (index: number) => collectPaneNames(work.floating[index]?.root ?? null).every((pane) => allows(pane, 'movable'));

  /** Raise window `index` when another stands at or above it. Whether it moved. */
  const raiseWindow = (index: number): boolean => {
    const window = work.floating[index];
    if (!window) return false;
    const z = floatingZIndex(window, index);
    if (!work.floating.some((other, i) => i !== index && floatingZIndex(other, i) >= z)) return false;
    promoteFloating(index);
    return true;
  };

  /**
   * A maximised window's caption dragged past the threshold (#507 D10, S3): it is restored under the pointer, at the
   * same place across its caption, and the drag goes on as the window's. The box it restores to is `floatingBox`: its
   * bounds, an auto axis at the size measured before it was maximised (`measureSizes` skips a maximised window).
   */
  const dragMaximizedWindow = (event: PointerEvent, press: { x: number; y: number }, index: number, chrome: HTMLElement) => {
    const window = work.floating[index];
    const box = floatingBox(index);
    if (!window?.maximized || !box || interacting() || !windowMovable(index)) return;
    // Where the press was on the window, not where the threshold was crossed: the window then sits under the pointer
    // as the press held it.
    const rect = (chrome.closest<HTMLElement>('.dock-floating') ?? chrome).getBoundingClientRect();
    const host = hostRect();
    const across = rect.width > 0 ? Math.min(1, Math.max(0, (press.x - rect.left) / rect.width)) : 0.5;
    const down = Math.min(Math.max(0, press.y - rect.top), box.height);
    delete window.maximized;
    setFloatingBox(index, clampBoundsToHost({ ...box, left: event.clientX - host.left - across * box.width, top: event.clientY - host.top - down }, hostSize()));
    commit();
    // Its click is no press on the caption (#486).
    windowMoved = true;
    beginFloatingDrag(event, index, chrome);
  };

  /** Drag window `index` by `handle`, which takes the pointer capture. */
  const beginFloatingDrag = (event: PointerEvent, index: number, handle: HTMLElement) => {
    const box = floatingBox(index);
    if (!box || !windowMovable(index)) return;
    event.preventDefault();
    event.stopPropagation();
    // Start from where the window is drawn, not from a stale unclamped intent.
    setFloatingBox(index, box);
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      /* no capture: the window listeners still drive the drag */
    }
    promoteFloating(index);
    floatingDrag = {
      index,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: box.left,
      startTop: box.top,
      handle,
      dropTarget: null,
      edge: null,
    };
    visual({ draggingFloating: index, edgeGuides: true });
    liveFloating(index);
    startPointerTracking();
  };

  const moveFloatingDrag = (event: PointerEvent) => {
    const state = floatingDrag;
    if (!state || state.pointerId !== event.pointerId) return;
    const box = floatingBox(state.index);
    if (!box) return;
    windowMoved ||= Math.hypot(event.clientX - state.startX, event.clientY - state.startY) >= MOUSE_DRAG_THRESHOLD_PX;
    setFloatingBox(
      state.index,
      clampBoundsToHost({ ...box, left: state.startLeft + event.clientX - state.startX, top: state.startTop + event.clientY - state.startY }, hostSize()),
    );
    liveFloating(state.index);
    state.edge = edgeSideAt(event.clientX, event.clientY);
    if (state.edge) {
      state.dropTarget = null;
      showEdgeIndicator(state.edge, box);
      return;
    }
    // The drop target under the pointer, never the window itself.
    const stack = findStackAtPoint(event.clientX, event.clientY);
    const path = stack ? parsePath(stack.dataset['path']) : null;
    if (!stack || !path || (path.type === 'floating' && path.index === state.index)) {
      if (state.dropTarget) {
        state.dropTarget = null;
        hideDropIndicator();
      }
      return;
    }
    if (joystick && joystick.path !== stack.dataset['path']) joystick = null;
    const zone = computeDropZone(stack, event, findDropZoneByPoint(event.clientX, event.clientY));
    state.dropTarget = zone ? { path, zone } : null;
    showDropIndicator(stack, zone);
  };

  const endFloatingDrag = (pointerId: number, cancelled = false) => {
    const state = floatingDrag;
    if (!state || state.pointerId !== pointerId) return;
    try {
      state.handle.releasePointerCapture(pointerId);
    } catch {
      /* already released */
    }
    floatingDrag = null;
    // After the click this release sends, so that a later one from a screen reader still counts.
    setTimeout(() => (windowMoved = false), 0);
    hideDropIndicator();
    visual({ draggingFloating: null, floatingLive: null, edgeGuides: false });
    if (!cancelled && state.edge) dockWindowAtEdge(state.index, state.edge);
    else if (!cancelled && state.dropTarget) handleFloatingStackDrop(state.index, state.dropTarget.path, state.dropTarget.zone);
    commit();
  };

  /** A window dropped on an edge guide (#474 D17): its whole tree along that edge of the layout. */
  const dockWindowAtEdge = (index: number, side: DockTraySide): boolean => {
    const window = work.floating[index];
    if (!window?.root) return false;
    const size = floatingBox(index);
    const node = cloneLayoutNode(window.root);
    uncoverDocking();
    removeFloatingAt(index);
    dockAtEdge(node, side, size);
    normalize();
    announce(dockLabel(labels().dockedEdge, { title: titles(collectPaneNames(node)), side: dockSideLabel(labels(), side) }));
    return true;
  };

  const beginFloatingResize = (event: PointerEvent, index: number, handle: HTMLElement) => {
    const box = floatingBox(index);
    const edge = handle.dataset['edge'] ?? '';
    const edges = floatingResizeEdges(edge);
    if (!box || !edges) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      /* no capture: the window listeners still drive the resize */
    }
    promoteFloating(index);
    setFloatingBox(index, box);
    floatingResize = {
      index,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      start: box,
      handle,
      edge,
      edges,
    };
    visual({ resizingFloating: { index, edge } });
    liveFloating(index);
    startPointerTracking();
  };

  /** A user resize writes pixels for the axes its handle drives; the other axis stays as it was (#474 D16). */
  const resizedAxes = (edges: FloatingResizeEdges) => ({ width: edges.horizontal !== 'none', height: edges.vertical !== 'none' });

  /**
   * How small window `index` may be resized. A toolbar window takes its toolbar's
   * minimum, which the sheet owns (its `min-width`): no chrome floor (#474).
   */
  const floatingMinimum = (index: number) => {
    if (!toolbarOfWindow(index)) return FLOATING_MINIMUM;
    const el = byPath('.dock-floating', formatPath({ type: 'floating', index, segments: [] }));
    const width = el ? parseFloat(root.ownerDocument.defaultView?.getComputedStyle(el).minWidth ?? '') : NaN;
    return { width: Number.isFinite(width) ? width : 0, height: 0 };
  };

  const moveFloatingResize = (event: PointerEvent) => {
    const state = floatingResize;
    if (!state || state.pointerId !== event.pointerId) return;
    const box = resizeFloatingBounds(
      state.start,
      state.edges,
      { x: event.clientX - state.startX, y: event.clientY - state.startY },
      hostSize(),
      floatingMinimum(state.index),
    );
    setFloatingBox(state.index, box, resizedAxes(state.edges));
    liveFloating(state.index);
  };

  const endFloatingResize = (pointerId: number) => {
    const state = floatingResize;
    if (!state || state.pointerId !== pointerId) return;
    try {
      state.handle.releasePointerCapture(pointerId);
    } catch {
      /* already released */
    }
    floatingResize = null;
    visual({ resizingFloating: null, floatingLive: null });
    commit();
  };

  /** Arrows move the handle 10px (Shift: 1px), through the pointer path's own rule. */
  const onFloatingResizeKeydown = (event: KeyboardEvent, index: number, handle: HTMLElement) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const edges = floatingResizeEdges(handle.dataset['edge']);
    const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!edges || (dx === 0 && dy === 0)) return;
    if ((dx !== 0 && edges.horizontal === 'none') || (dy !== 0 && edges.vertical === 'none')) return;
    const box = floatingBox(index);
    if (!box) return;
    event.preventDefault();
    event.stopPropagation();
    const step = event.shiftKey ? 1 : 10;
    setFloatingBox(index, resizeFloatingBounds(box, edges, { x: dx * step, y: dy * step }, hostSize(), floatingMinimum(index)), resizedAxes(edges));
    commit();
  };

  /** Focus was on something a close removed: put it on the next pane's tab or caption. */
  let focusFallback = false;

  /**
   * Every close the user makes (#474 D2, D4): remembered for reopening,
   * announced by every title, and reported by `panesClosed`. A pane that may
   * not close stays. The pane that comes forward in the closed one's stack is
   * reported by `paneActivated`, and takes the focus the close took (#487).
   */
  const closePanes = (names: readonly string[]) => {
    const open = new Set(dockPaneNames(work));
    const front = new Set(dockFrontPanes(work, paneOptions()));
    const mates = stackNodeOf(names[0])?.panes ?? [];
    const hiddenMates = groupOf(names[0])?.panes ?? [];
    work = closeDockPanes(work, names, paneOptions());
    const still = new Set(dockPaneNames(work));
    const closed = [...new Set(names)].filter((pane) => open.has(pane) && !still.has(pane));
    if (closed.length === 0) return;
    focusFallback = !!doc.activeElement && root.contains(doc.activeElement);
    const mate = mates.find((pane) => still.has(pane));
    const heir = mate === undefined ? undefined : stackNodeOf(mate)?.activePane;
    // Closed from a slide-out: focus goes to a strip tab of the group, which stays hidden (#494 D12).
    const hiddenHeir = hiddenMates.find((pane) => still.has(pane));
    if (focusFallback && heir) focusKey = { cls: 'dock-tab', pane: heir };
    else if (focusFallback && hiddenHeir) focusKey = { cls: 'dock-strip__tab', pane: hiddenHeir };
    const forward = dockFrontPanes(work, paneOptions()).filter((pane) => !front.has(pane));
    commit();
    announce(dockLabel(labels().closed, { titles: titles(closed) }));
    api.emit('panesClosed', { panes: closed });
    forward.forEach((pane) => reportActivated(pane, closed[0]));
    tellWays();
  };

  /** A window's ×: every pane in it, or the active one of a lone tool stack (#474 D2, D8). */
  const closeFloatingWindow = (index: number) => {
    const window = work.floating[index];
    if (window) closePanes(floatingClosesPanes(window, paneOptions()));
  };

  /* window listeners for the floating and intersection gestures */
  let tracking = false;
  const onPointerMove = (event: PointerEvent) => {
    moveCornerResize(event);
    moveFloatingResize(event);
    moveFloatingDrag(event);
    moveToolbarDrag(event);
  };
  const onPointerUp = (event: PointerEvent) => {
    endCornerResize(event.pointerId);
    endFloatingDrag(event.pointerId);
    endFloatingResize(event.pointerId);
    endToolbarDrag(event.pointerId);
    stopPointerTrackingIfIdle();
  };
  /** An OS-level cancel ends every gesture without committing a drop. */
  const onPointerCancel = (event: PointerEvent) => {
    endFloatingDrag(event.pointerId, true);
    endFloatingResize(event.pointerId);
    endCornerResize(event.pointerId);
    endToolbarDrag(event.pointerId, true);
    stopPointerTrackingIfIdle();
  };
  function startPointerTracking() {
    if (tracking || !win) return;
    win.addEventListener('pointermove', onPointerMove);
    win.addEventListener('pointerup', onPointerUp);
    win.addEventListener('pointercancel', onPointerCancel);
    tracking = true;
  }
  function stopPointerTrackingIfIdle(force = false) {
    if (!tracking || !win || (!force && (floatingDrag || floatingResize || corner || toolbarDrag))) return;
    win.removeEventListener('pointermove', onPointerMove);
    win.removeEventListener('pointerup', onPointerUp);
    win.removeEventListener('pointercancel', onPointerCancel);
    tracking = false;
  }

  /* ----- threshold arming (#474 S6) ----- */

  /**
   * A press on a caption, a toolbar thumb or a drag handle becomes a drag
   * after 5px of travel (10px for touch, whose `touch-action: none` keeps the
   * gesture ours); a release before that is a click. Window capture listeners
   * see the moves wherever the pointer goes.
   */
  const armDrag = (start: PointerEvent, begin: (event: PointerEvent) => void) => {
    if (!win || (start.pointerType === 'mouse' && start.button !== 0)) return;
    const { clientX: startX, clientY: startY, pointerId } = start;
    const threshold = start.pointerType === 'touch' ? TOUCH_LONG_PRESS_SLOP_PX : MOUSE_DRAG_THRESHOLD_PX;
    const cleanup = () => {
      win.removeEventListener('pointermove', onMove, true);
      win.removeEventListener('pointerup', onRelease, true);
      win.removeEventListener('pointercancel', onRelease, true);
      cleanups.delete(cleanup);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId || Math.hypot(event.clientX - startX, event.clientY - startY) < threshold) return;
      cleanup();
      begin(event);
    };
    const onRelease = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      cleanup();
      pendingMetrics = null;
    };
    win.addEventListener('pointermove', onMove, true);
    win.addEventListener('pointerup', onRelease, true);
    win.addEventListener('pointercancel', onRelease, true);
    cleanups.add(cleanup);
  };

  /* ----- toolbars (#474 D9-D11) ----- */

  const toolbarEl = (pane: string) => ownAll('.dock-toolbar').find((el) => el.dataset['pane'] === pane) ?? null;

  const edgesOf = (el: Element): DockEdges => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };

  const childrenWith = (el: Element, cls: string) =>
    Array.from(el.children).filter((child): child is HTMLElement => child instanceof HTMLElement && child.classList.contains(cls));

  /** The trays as rendered, the dragged toolbar left out (#474 S3). */
  const trayGeometry = (dragged: string): DockTrayGeometry[] =>
    ownAll('.dock-tray').flatMap((tray): DockTrayGeometry[] => {
      const side = tray.dataset['side'];
      if (!isTraySide(side)) return [];
      return [
        {
          side,
          rect: edgesOf(tray),
          rows: childrenWith(tray, 'dock-tray__row').map((row) => ({
            rect: edgesOf(row),
            toolbars: childrenWith(row, 'dock-toolbar')
              .filter((bar) => bar.dataset['pane'] !== dragged)
              .map((bar) => ({ pane: bar.dataset['pane'] ?? '', rect: edgesOf(bar) })),
          })),
        },
      ];
    });

  /**
   * Take a toolbar out of its tray into a window of its own, which remembers the
   * slot (#474 D10). `from` is where that slot and a user-set width come from: a
   * drag passes the layout it started with, so a toolbar that crossed a tray on
   * its way keeps the slot and width it had before.
   */
  const floatToolbar = (pane: string, left: number, top: number, from: DockLayoutSnapshot = work): number => {
    const before = from.floating.find((window) => window.root?.kind === 'stack' && window.root.panes.length === 1 && window.root.panes[0] === pane);
    const slot = before ? before.tray : findInTrays(from.toolbars, pane);
    const width = before?.bounds.width;
    work.toolbars = cleanTrays(removeFromTrays(work.toolbars, pane));
    work.floating.push({
      bounds: { left, top, ...(width === undefined ? {} : { width }) },
      root: { kind: 'stack', panes: [pane], activePane: pane },
      activePane: pane,
      ...(slot ? { tray: slot } : {}),
    });
    promoteFloating(work.floating.length - 1);
    normalize();
    commit();
    return toolbarWindowIndex(pane);
  };

  const announceToolbarDocked = (pane: string, side: DockTraySide) =>
    announce(dockLabel(labels().toolbarDocked, { title: title(pane), side: dockSideLabel(labels(), side) }));

  /** Double-clicking a toolbar window's caption puts it back where it last stood in a tray (#474 D10). */
  const dockToolbarBack = (index: number) => {
    const window = work.floating[index];
    const pane = window?.root?.kind === 'stack' ? window.root.panes[0] : null;
    if (!window || !pane || !isToolbarWindow(window, paneOptions()) || !allows(pane, 'movable')) return;
    const slot = window.tray ?? { side: 'top' as const, row: 0, index: Number.MAX_SAFE_INTEGER };
    removeFloatingAt(index);
    work.toolbars = insertIntoTrays(work.toolbars, pane, slot);
    normalize();
    commit();
    announceToolbarDocked(pane, slot.side);
  };

  const startToolbarDrag = (event: PointerEvent, pane: string) => {
    if (!allows(pane, 'movable') || toolbarDrag) return;
    event.preventDefault();
    const host = hostRect();
    const index = toolbarWindowIndex(pane);
    const box = index >= 0 ? floatingBox(index) : null;
    const bar = toolbarEl(pane)?.getBoundingClientRect();
    // The window it becomes opens where the toolbar stood, under the same point of the pointer.
    const left = box ? box.left : bar ? bar.left - host.left - FLOATING_BORDER : event.clientX - host.left;
    const top = box ? box.top : bar ? bar.top - host.top - FLOATING_BORDER : event.clientY - host.top;
    toolbarDrag = {
      pane,
      pointerId: event.pointerId,
      offsetX: event.clientX - host.left - left,
      offsetY: event.clientY - host.top - top,
      start: cloneDockSnapshot(work),
    };
    try {
      root.setPointerCapture(event.pointerId);
    } catch {
      /* no capture: the window listeners still drive the drag */
    }
    if (index >= 0) promoteFloating(index);
    startPointerTracking();
    moveToolbarDrag(event);
  };

  /**
   * Dock the dragged toolbar at `drop` while the pointer is still down, so the
   * tray opens up by the toolbar's own size: the toolbar is its own drop
   * preview. The hit bands keep it stable: a tray it opens up covers the band
   * that opened it.
   */
  const previewToolbarDock = (pane: string, drop: DockTrayDrop) => {
    const index = toolbarWindowIndex(pane);
    const toolbars = cleanTrays(dropIntoTrays(work.toolbars, pane, drop));
    if (index < 0 && JSON.stringify(toolbars ?? null) === JSON.stringify(cleanTrays(work.toolbars) ?? null)) return;
    if (index >= 0) {
      removeFloatingAt(index);
      visual({ draggingFloating: null, floatingLive: null });
    }
    work.toolbars = toolbars;
    normalize();
    commit();
  };

  /** A toolbar's drag targets only trays and float: no joystick, no edge guide (#474 D9). */
  const moveToolbarDrag = (event: PointerEvent) => {
    const state = toolbarDrag;
    if (!state || state.pointerId !== event.pointerId) return;
    const drop = trayDropAt(trayGeometry(state.pane), edgesOf(root), event.clientX, event.clientY);
    if (drop) {
      previewToolbarDock(state.pane, drop);
      return;
    }
    const host = hostRect();
    const left = event.clientX - host.left - state.offsetX;
    const top = event.clientY - host.top - state.offsetY;
    let index = toolbarWindowIndex(state.pane);
    // Leaving every tray tears it off; a toolbar that may not float stays in the last tray slot it took.
    if (index < 0 && allows(state.pane, 'floatable')) index = floatToolbar(state.pane, left, top, state.start);
    const box = index >= 0 ? floatingBox(index) : null;
    if (box) {
      setFloatingBox(index, clampBoundsToHost({ ...box, left, top }, hostSize()));
      if (api.state().visual.draggingFloating !== index) visual({ draggingFloating: index });
      liveFloating(index);
    }
  };

  /** The drag is already applied: a cancel restores the layout it started with, a drop says where the toolbar landed. */
  const endToolbarDrag = (pointerId: number, cancelled = false) => {
    const state = toolbarDrag;
    if (!state || state.pointerId !== pointerId) return;
    try {
      root.releasePointerCapture(pointerId);
    } catch {
      /* already released */
    }
    toolbarDrag = null;
    focusKey = { cls: 'dock-toolbar__thumb', pane: state.pane };
    visual({ draggingFloating: null, floatingLive: null });
    if (cancelled) work = state.start;
    commit();
    const slot = findInTrays(work.toolbars, state.pane);
    if (!cancelled && slot && JSON.stringify(slot) !== JSON.stringify(findInTrays(state.start.toolbars, state.pane))) announceToolbarDocked(state.pane, slot.side);
  };

  /* ----- toolbar move mode (#474 D11) ----- */

  const beginToolbarMove = (pane: string) => {
    if (!allows(pane, 'movable')) return;
    toolbarMove = { pane, start: cloneDockSnapshot(work) };
    focusKey = { cls: 'dock-toolbar__thumb', pane };
    visual({ toolbarMoving: pane });
    announce(dockLabel(labels().toolbarMoveMode, { title: title(pane) }));
  };

  const endToolbarMove = (cancel: boolean) => {
    const move = toolbarMove;
    if (!move) return;
    toolbarMove = null;
    visual({ toolbarMoving: null });
    if (!cancel) return;
    work = move.start;
    commit();
    announce(labels().moveCancelled);
  };

  const announceToolbarSlot = (pane: string) => {
    const slot = findInTrays(work.toolbars, pane);
    if (!slot) return;
    announce(
      dockLabel(labels().toolbarMoved, {
        title: title(pane),
        side: dockSideLabel(labels(), slot.side),
        row: slot.row + 1,
        position: slot.index + 1,
        count: work.toolbars?.[slot.side]?.[slot.row]?.panes.length ?? 1,
      }),
    );
  };

  const onToolbarMoveKey = (event: KeyboardEvent) => {
    const move = toolbarMove;
    if (!move) return;
    const consume = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'Escape' || event.key === 'Enter') {
      consume();
      endToolbarMove(event.key === 'Escape');
      return;
    }
    if (isEditable(event.composedPath()[0] ?? null) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key.startsWith('Arrow')) {
      consume();
      const next = moveToolbarByKey(work.toolbars, move.pane, event.key);
      if (next) {
        work.toolbars = next;
        normalize();
        commit();
      }
      announceToolbarSlot(move.pane);
      return;
    }
    const key = event.key.toLowerCase();
    const side = ({ t: 'top', b: 'bottom', l: 'left', r: 'right' } as Record<string, DockTraySide | undefined>)[key];
    if (side) {
      consume();
      const index = toolbarWindowIndex(move.pane);
      if (index >= 0) removeFloatingAt(index);
      work.toolbars = moveToolbarToSide(work.toolbars, move.pane, side);
      normalize();
      commit();
      announceToolbarDocked(move.pane, side);
      return;
    }
    if (key !== 'f') return;
    consume();
    if (toolbarWindowIndex(move.pane) >= 0) return;
    if (!allows(move.pane, 'floatable')) {
      announce(dockLabel(labels().moveFailed, { title: title(move.pane) }));
      return;
    }
    const offset = KEYBOARD_FLOAT_ORIGIN + work.floating.length * 24;
    floatToolbar(move.pane, offset, offset);
    announce(dockLabel(labels().tornOff, { title: title(move.pane) }));
  };

  /* ----- tool captions (#474 D8) and drag handles (D12) ----- */

  /**
   * Dragging a tool caption tears its whole stack off into a window where it
   * stood, and the gesture goes on as that window's drag (#474 D8, S6).
   */
  const tearOffStack = (event: PointerEvent, path: DockPath) => {
    const location = resolveStackLocation(path);
    const panes = location ? [...location.node.panes] : [];
    if (!location || panes.length === 0 || !panes.every((pane) => allows(pane, 'movable') && allows(pane, 'floatable'))) return;
    const host = hostRect();
    const stack = stackEl(path);
    const rect = placeOf(stack)?.getBoundingClientRect();
    // Torn off a maximised stack, it comes away under the pointer, at the same place across its caption (#507 S3).
    const shown = stack?.hasAttribute('data-maximized') ? stack.getBoundingClientRect() : null;
    const across = shown && shown.width > 0 ? (event.clientX - shown.left) / shown.width : null;
    const box = clampBoundsToHost(
      {
        left:
          rect && across !== null
            ? event.clientX - host.left - across * rect.width
            : rect
              ? rect.left - host.left - FLOATING_BORDER
              : event.clientX - host.left,
        top: shown ? shown.top - host.top - FLOATING_BORDER : rect ? rect.top - host.top - FLOATING_BORDER : event.clientY - host.top,
        width: rect && rect.width > 0 ? rect.width : 320,
        height: rect && rect.height > 0 ? rect.height : 240,
      },
      hostSize(),
    );
    const active = location.node.activePane && panes.includes(location.node.activePane) ? location.node.activePane : panes[0];
    const recent = location.node.recent;
    if (location.context === 'docked') leaveMaximized(location.node);
    panes.forEach((pane) => removePaneFromLocation(location, pane));
    work.floating.push({ bounds: box, root: { kind: 'stack', panes, activePane: active, ...(recent ? { recent } : {}) }, activePane: active });
    const added = work.floating.length - 1;
    promoteFloating(added);
    // Normalizing may drop an emptied floating window before ours.
    const before = work.floating.length;
    normalize();
    const index = added - (before - work.floating.length);
    commit();
    announce(dockLabel(labels().tornOff, { title: title(active) }));
    beginFloatingDrag(event, index, root);
  };

  /** A consumer's `data-dock-drag-handle` inside a pane's content (#474 D12), and the pane it moves. */
  const dragHandleOf = (target: EventTarget | null): { handle: HTMLElement; pane: string } | null => {
    const handle = target instanceof Element ? target.closest<HTMLElement>('[data-dock-drag-handle]') : null;
    const host = handle?.closest<HTMLElement>('.dock-pane-content') ?? null;
    const pane = host?.dataset['pane'];
    return handle && host && pane && hosts.get(pane) === host && own(handle) ? { handle, pane } : null;
  };

  /** The stack showing `pane`, by its seated host. */
  const stackPathOf = (pane: string): DockPath | null => parsePath(hosts.get(pane)?.closest<HTMLElement>('.dock-stack')?.dataset['path']);

  /* ----- pane drag ----- */

  const captureTabDragMetrics = (event: PointerEvent, stack: HTMLElement | null) => {
    if (!stack || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) {
      pendingMetrics = null;
      return;
    }
    const host = hostRect();
    const rect = stack.getBoundingClientRect();
    // A tab of a maximised stack tears off at the size of the stack's place in the tree, under the pointer at the same
    // place across the stack (#507 S1, S3).
    const placeEl = placeOf(stack);
    const lifted = !!placeEl && placeEl !== stack;
    const place = lifted ? placeEl.getBoundingClientRect() : rect;
    const pointerOffsetX = lifted && rect.width > 0 ? ((event.clientX - rect.left) / rect.width) * place.width : event.clientX - rect.left;
    const pointerOffsetY = event.clientY - rect.top;
    pendingMetrics = {
      pointerOffsetX,
      pointerOffsetY,
      left: lifted ? event.clientX - host.left - pointerOffsetX : rect.left - host.left,
      top: rect.top - host.top,
      width: Number.isFinite(place.width) ? place.width : 0,
      height: Number.isFinite(place.height) ? place.height : 0,
      startClientX: event.clientX,
      startClientY: event.clientY,
    };
  };

  /** A mouse or pen arms after 5px of travel; touch after a 600ms hold (see armTouch). */
  const armPaneDrag = (start: PointerEvent, path: DockPath, pane: string, tab: HTMLElement) => {
    // A pane that may not move is never a drag source (#474 D7); it is still a drop target.
    if (!allows(pane, 'movable')) return;
    if (start.pointerType === 'touch') {
      armTouch(start, path, pane, tab);
      return;
    }
    if (start.pointerType === 'mouse' && start.button !== 0) return;
    if (!win) return;
    const { clientX: startX, clientY: startY, pointerId } = start;
    const cleanup = () => {
      win.removeEventListener('pointermove', onMove, true);
      win.removeEventListener('pointerup', onRelease, true);
      win.removeEventListener('pointercancel', onRelease, true);
      cleanups.delete(cleanup);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId || Math.hypot(event.clientX - startX, event.clientY - startY) < MOUSE_DRAG_THRESHOLD_PX) return;
      cleanup();
      beginPaneDrag(event, path, pane);
    };
    const onRelease = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      cleanup();
      pendingMetrics = null;
    };
    win.addEventListener('pointermove', onMove, true);
    win.addEventListener('pointerup', onRelease, true);
    win.addEventListener('pointercancel', onRelease, true);
    cleanups.add(cleanup);
  };

  /**
   * Touch: `.dock-tab` is `touch-action: none`, so the gesture is ours from the
   * first frame. A hold within the slop arms the drag; a mostly horizontal move
   * past it scrolls the strip from JS (touch-action is frozen at touchstart, so
   * native pan cannot take over later); anything else abandons.
   */
  const armTouch = (start: PointerEvent, path: DockPath, pane: string, tab: HTMLElement) => {
    if (!win) return;
    const { clientX: startX, clientY: startY, pointerId } = start;
    const strip = stripOf(tab.closest<HTMLElement>('.dock-stack'));
    const tabId = tab.dataset['tabId'] ?? null;
    let latestX = startX;
    let latestY = startY;
    let lastScrollX = startX;
    let scrolling = false;
    let resolved = false;
    const clearPressing = () => {
      if (api.state().visual.pressing === tabId) visual({ pressing: null });
    };
    const cleanup = () => {
      if (resolved) return;
      resolved = true;
      clearTimeout(longPress);
      clearTimeout(feedback);
      win.removeEventListener('pointermove', onMove, true);
      win.removeEventListener('pointerup', onEnd, true);
      win.removeEventListener('pointercancel', onEnd, true);
      cleanups.delete(cleanup);
      clearPressing();
    };
    const onMove = (event: PointerEvent) => {
      if (resolved || event.pointerId !== pointerId) return;
      if (scrolling) {
        if (strip) strip.scrollLeft -= event.clientX - lastScrollX;
        lastScrollX = event.clientX;
        return;
      }
      latestX = event.clientX;
      latestY = event.clientY;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.hypot(dx, dy) <= TOUCH_LONG_PRESS_SLOP_PX) return;
      pendingMetrics = null;
      if (Math.abs(dx) > Math.abs(dy) && strip && strip.scrollWidth > strip.clientWidth) {
        clearTimeout(longPress);
        clearTimeout(feedback);
        clearPressing();
        scrolling = true;
        lastScrollX = event.clientX;
        strip.scrollLeft -= dx;
        return;
      }
      cleanup();
    };
    const onEnd = (event: PointerEvent) => {
      if (resolved || event.pointerId !== pointerId) return;
      cleanup();
      pendingMetrics = null;
    };
    const longPress = setTimeout(() => {
      if (resolved) return;
      cleanup();
      try {
        root.setPointerCapture(pointerId);
      } catch {
        /* the pointer is gone; the drag ends on its next event */
      }
      try {
        navigator.vibrate?.(10);
      } catch {
        /* no haptics */
      }
      beginPaneDrag(new PointerEvent('pointermove', { pointerId, pointerType: 'touch', isPrimary: true, clientX: latestX, clientY: latestY }), path, pane);
    }, TOUCH_LONG_PRESS_MS);
    const feedback = setTimeout(() => {
      if (!resolved && tabId) visual({ pressing: tabId });
    }, TOUCH_PRESS_FEEDBACK_DELAY_MS);
    win.addEventListener('pointermove', onMove, true);
    win.addEventListener('pointerup', onEnd, true);
    win.addEventListener('pointercancel', onEnd, true);
    cleanups.add(cleanup);
  };

  const beginPaneDrag = (event: PointerEvent, path: DockPath, pane: string) => {
    const source = preparePaneDragSource(path, pane, event);
    const strip = stripOf(stackEl(path));
    const header = strip?.getBoundingClientRect() ?? null;
    const metrics = pendingMetrics;
    drag = {
      pane,
      sourcePath: clonePath(path),
      floatingIndex: source.floatingIndex,
      pointerOffsetX: source.pointerOffsetX,
      pointerOffsetY: source.pointerOffsetY,
      dropHandled: false,
      headerBounds: header ? { left: header.left, top: header.top, right: header.right, bottom: header.bottom } : null,
      startClientX: metrics && Number.isFinite(metrics.startClientX) ? metrics.startClientX : event.clientX,
      startClientY: metrics && Number.isFinite(metrics.startClientY) ? metrics.startClientY : event.clientY,
      sourceSize: metrics && metrics.width > 0 && metrics.height > 0 ? { width: metrics.width, height: metrics.height } : sizeOf(stackEl(path)),
      edge: null,
    };
    lastDragPoint = { x: drag.startClientX, y: drag.startClientY };
    visual({ edgeGuides: true });
    if (drag.floatingIndex !== null && drag.floatingIndex >= 0) visual({ draggingFloating: drag.floatingIndex });
    updateDragFromPoint(event.clientX, event.clientY);
    startDragTracking();
    // The only tab of a docked stack (or of one stack among several in a
    // floating window) tears off at once: there is nothing to reorder against.
    if (drag && drag.floatingIndex === -1) {
      const location = resolveStackLocation(drag.sourcePath);
      if (location && location.node.panes.length === 1) {
        const floating = location.context === 'floating' ? work.floating[location.index] : null;
        if (location.context === 'docked' || (floating?.root && countPanesInTree(floating.root) > 1)) {
          convertToFloating(event.clientX, event.clientY);
        }
      }
    }
  };

  /** The only pane of a floating window drags the window itself; anything else starts in its header. */
  const preparePaneDragSource = (path: DockPath, pane: string, event: PointerEvent) => {
    const none = { floatingIndex: null, pointerOffsetX: 0, pointerOffsetY: 0 };
    const location = resolveStackLocation(path);
    if (!location || !location.node.panes.includes(pane)) return none;
    const metrics = pendingMetrics;
    const floating = location.context === 'floating' ? work.floating[location.index] : null;
    const alone = !location.node.panes.some((p) => p !== pane);
    if (location.context === 'floating' && floating && alone && (floating.root ? countPanesInTree(floating.root) : 1) <= 1) {
      floating.activePane = pane;
      promoteFloating(location.index);
      liveFloating(location.index);
      const host = hostRect();
      const b = floatingBox(location.index) ?? resolveFloatingBox(floating.bounds);
      return {
        floatingIndex: location.index,
        pointerOffsetX: metrics ? metrics.pointerOffsetX + (metrics.left - b.left) : Number.isFinite(event.clientX) ? event.clientX - host.left - b.left : b.width / 2,
        pointerOffsetY: metrics ? metrics.pointerOffsetY + (metrics.top - b.top) : Number.isFinite(event.clientY) ? event.clientY - host.top - b.top : b.height / 2,
      };
    }
    return { floatingIndex: -1, pointerOffsetX: metrics?.pointerOffsetX ?? 0, pointerOffsetY: metrics?.pointerOffsetY ?? 0 };
  };

  const pointerOverSourceHeader = (x: number, y: number): boolean => {
    const strip = drag ? stripOf(stackEl(drag.sourcePath)) : null;
    // Unresolvable: treat as inside rather than tear off by accident.
    if (!strip) return true;
    const r = strip.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  const inSourceHeader = (x: number, y: number) =>
    !!drag && ((!!drag.headerBounds && isPointWithinBounds(drag.headerBounds, x, y)) || pointerOverSourceHeader(x, y));

  const updateDragFromPoint = (x: number, y: number) => {
    if (!drag || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (drag.floatingIndex === -1) {
      const outside = !(drag.headerBounds ? isPointWithinBounds(drag.headerBounds, x, y) : true) && !pointerOverSourceHeader(x, y);
      if (outside && Math.hypot(x - drag.startClientX, y - drag.startClientY) > TEAR_OFF_THRESHOLD_PX) convertToFloating(x, y);
    }
    updateDropTarget(x, y);
    const index = drag?.floatingIndex;
    if (!drag || index === null || index === undefined || index < 0) return;
    const floating = work.floating[index];
    if (!floating) return;
    const host = hostRect();
    floating.bounds = { ...floating.bounds, left: x - host.left - drag.pointerOffsetX, top: y - host.top - drag.pointerOffsetY };
    liveFloating(index);
  };

  /** The tab's slot while it is dragged inside its own strip: the placeholder's index among the other tabs. */
  const headerIndexAt = (stack: HTMLElement, x: number): number => {
    const strip = stripOf(stack);
    const placeholder = strip?.querySelector<HTMLElement>('[data-placeholder="true"]') ?? null;
    const targets = tabsIn(strip)
      .filter((tab) => tab.dataset['pane'] !== drag?.pane)
      .map(tabItemOf);
    if (targets.length === 0) return 0;
    const base = placeholder?.getBoundingClientRect() ?? null;
    const center = base && Number.isFinite(base.width) && base.width > 0 ? base.left + base.width / 2 : null;
    return headerInsertIndex(
      targets.map((t) => {
        const r = t.getBoundingClientRect();
        return r.left + r.width / 2;
      }),
      x,
      center,
    );
  };

  const setHeaderDrag = (stack: HTMLElement | null, index: number) => {
    if (!drag || !stack) {
      if (api.state().visual.headerDrag) visual({ headerDrag: null });
      return;
    }
    const current = api.state().visual.headerDrag;
    const path = stack.dataset['path'] ?? '';
    if (current && current.path === path && current.index === index) return;
    const tab = tabsIn(stripOf(stack)).find((el) => el.dataset['pane'] === drag?.pane);
    const width = current?.width ?? (tab ? tabItemOf(tab).offsetWidth : 0);
    visual({ headerDrag: { path, pane: drag.pane, index, width } });
  };

  const updateDropTarget = (x: number, y: number) => {
    if (!drag) return;
    drag.edge = edgeSideAt(x, y);
    if (drag.edge) {
      setHeaderDrag(null, 0);
      showEdgeIndicator(drag.edge, drag.sourceSize);
      return;
    }
    const stack = findStackAtPoint(x, y);
    const path = stack ? parsePath(stack.dataset['path']) : null;
    if (!stack || !path) {
      // Hit-testing misses transiently near the joystick: keep a visible one.
      if (!joystick) hideDropIndicator();
      setHeaderDrag(null, 0);
      return;
    }
    if (joystick && joystick.path !== stack.dataset['path']) joystick = null;
    // Inside its own strip a tab reorders: a placeholder follows the pointer.
    if (drag.floatingIndex === -1 && pathsEqual(path, drag.sourcePath) && inSourceHeader(x, y)) {
      setHeaderDrag(stack, headerIndexAt(stack, x));
      hideDropIndicator();
      return;
    }
    setHeaderDrag(null, 0);
    const zone = computeDropZone(stack, { clientX: x, clientY: y }, findDropZoneByPoint(x, y));
    showDropIndicator(stack, zone);
  };

  const convertToFloating = (x: number, y: number) => {
    const state = drag;
    if (!state || (state.floatingIndex !== null && state.floatingIndex >= 0)) return;
    // It can still dock elsewhere; a drop outside every zone snaps it back (#474 D7).
    if (!allows(state.pane, 'floatable')) return;
    setHeaderDrag(null, 0);
    const location = resolveStackLocation(state.sourcePath);
    if (!location) return;
    const host = hostRect();
    const stackRect = placeOf(stackEl(state.sourcePath))?.getBoundingClientRect() ?? null;
    const metrics = pendingMetrics;
    const width = metrics && metrics.width > 0 ? metrics.width : stackRect && stackRect.width > 0 ? stackRect.width : 320;
    const height = metrics && metrics.height > 0 ? metrics.height : stackRect && stackRect.height > 0 ? stackRect.height : 240;
    // In place of the stack it leaves (its border lined up with the stack's),
    // clamped so a tab torn off near an edge lands inside the dock.
    const bounds = clampBoundsToHost(
      {
        left: metrics ? metrics.left - FLOATING_BORDER : Number.isFinite(x) ? x - host.left - width / 2 : 0,
        top: metrics ? metrics.top - FLOATING_BORDER : Number.isFinite(y) ? y - host.top - height / 2 : 0,
        width,
        height,
      },
      hostSize(),
    );
    if (location.context === 'docked') leaveMaximized(location.node);
    removePaneFromLocation(location, state.pane);
    work.floating.push({ bounds, root: { kind: 'stack', panes: [state.pane], activePane: state.pane }, activePane: state.pane });
    const index = work.floating.length - 1;
    promoteFloating(index);
    // Normalizing may drop an emptied floating window before ours.
    const before = work.floating.length;
    normalize();
    const newIndex = index - (before - work.floating.length);
    state.sourcePath = { type: 'floating', index: newIndex, segments: [] };
    state.floatingIndex = newIndex;
    // The cursor keeps its offset into the new window: no jump on the next move.
    state.pointerOffsetX = Number.isFinite(x) ? x - host.left - bounds.left : bounds.width / 2;
    state.pointerOffsetY = Number.isFinite(y) ? y - host.top - bounds.top : bounds.height / 2;
    announce(dockLabel(labels().tornOff, { title: title(state.pane) }));
    commit();
    visual({ draggingFloating: newIndex });
    liveFloating(newIndex);
  };

  let dragTracking = false;
  const onDragMove = (event: PointerEvent) => {
    if (!drag) {
      stopDragTracking();
      return;
    }
    lastDragPoint = { x: event.clientX, y: event.clientY };
    updateDragFromPoint(event.clientX, event.clientY);
  };
  const onDragUp = (event: PointerEvent) => {
    if (drag) {
      const x = Number.isFinite(event.clientX) ? event.clientX : lastDragPoint?.x;
      const y = Number.isFinite(event.clientY) ? event.clientY : lastDragPoint?.y;
      if (x !== undefined && y !== undefined) finalizeDrop(x, y);
    }
    afterDragRelease();
  };
  /** An OS-level cancel ends the drag without committing a drop. */
  const onDragCancel = () => afterDragRelease();
  function startDragTracking() {
    if (dragTracking || !win) return;
    win.addEventListener('pointermove', onDragMove, true);
    win.addEventListener('pointerup', onDragUp, true);
    win.addEventListener('pointercancel', onDragCancel, true);
    dragTracking = true;
  }
  function stopDragTracking() {
    if (!dragTracking || !win) return;
    win.removeEventListener('pointermove', onDragMove, true);
    win.removeEventListener('pointerup', onDragUp, true);
    win.removeEventListener('pointercancel', onDragCancel, true);
    dragTracking = false;
    lastDragPoint = null;
  }

  const afterDragRelease = () => {
    if (!drag) {
      stopDragTracking();
      return;
    }
    if (pendingDragEnd !== null) return;
    // Deferred past the click that follows the pointerup.
    pendingDragEnd = setTimeout(() => {
      pendingDragEnd = null;
      endPaneDrag();
      pendingMetrics = null;
    }, 0);
  };

  const endPaneDrag = () => {
    if (pendingDragEnd !== null) {
      clearTimeout(pendingDragEnd);
      pendingDragEnd = null;
    }
    const state = drag;
    drag = null;
    joystick = null;
    stopDragTracking();
    visual({ headerDrag: null, indicator: null, joystick: null, draggingFloating: null, floatingLive: null, edgeGuides: false, edgeSide: null });
    if (state && state.floatingIndex !== null && !state.dropHandled) commit();
  };

  /** The dragged pane along an outer edge of the layout (#474 D17). */
  const dropPaneAtEdge = (side: DockTraySide) => {
    if (!drag) return;
    const { pane, sourcePath, sourceSize } = drag;
    const source = resolveStackLocation(sourcePath);
    if (!source) return;
    uncoverDocking();
    removePaneFromLocation(source, pane);
    normalize();
    dockAtEdge({ kind: 'stack', panes: [pane], activePane: pane }, side, sourceSize);
    normalize();
    commit();
    drag.dropHandled = true;
    announce(dockLabel(labels().dockedEdge, { title: title(pane), side: dockSideLabel(labels(), side) }));
  };

  const finalizeDrop = (x: number, y: number) => {
    if (!drag) return;
    const edge = edgeSideAt(x, y) ?? drag.edge;
    if (edge) {
      dropPaneAtEdge(edge);
      return;
    }
    const stack = findStackAtPoint(x, y);
    const stackPath = stack ? parsePath(stack.dataset['path']) : null;
    const path = (joystick ? parsePath(joystick.path) : null) ?? stackPath;
    const zone: DropZone | null = joystick?.zone ?? (stack ? computeDropZone(stack, { clientX: x, clientY: y }, null) : null);
    // Released inside its own strip with no side chosen: a reorder.
    if (drag.floatingIndex === -1 && stack && stackPath && pathsEqual(stackPath, drag.sourcePath) && (!zone || zone === 'center')) {
      const location = resolveStackLocation(stackPath);
      if (location) {
        reorderPaneInLocation(location, drag.pane, headerIndexAt(stack, x));
        drag.dropHandled = true;
        visual({ headerDrag: null });
        commit();
        return;
      }
    }
    if (path && zone) handleDrop(path, zone);
  };

  /** Drop the dragged pane on a stack's zone. Sets `drag.dropHandled` on success. */
  const handleDrop = (targetPath: DockPath, zone: DropZone) => {
    if (!drag) return;
    const { pane, sourcePath } = drag;
    const source = resolveStackLocation(sourcePath);
    const target = resolveStackLocation(targetPath);
    const done = () => {
      normalize();
      commit();
      if (drag) drag.dropHandled = true;
    };
    // The empty main area takes the pane as its only stack.
    if (!target && targetPath.type === 'docked' && !work.root) {
      if (!source) return;
      uncoverDocking();
      removePaneFromLocation(source, pane);
      work.root = { kind: 'stack', panes: [pane], activePane: pane };
      done();
      return;
    }
    if (!source || !target) return;
    // Docking shows where it lands, and leaving the maximised stack restores it (#507 D9, Q9). A drop in that
    // stack's own middle, or in a window, keeps it.
    if (!(zone === 'center' && pathsEqual(sourcePath, targetPath))) {
      if (source.context === 'docked') leaveMaximized(source.node);
      if (target.context === 'docked') uncoverDocking(zone === 'center' ? target.node : null);
    }
    if (zone === 'center' && pathsEqual(sourcePath, targetPath)) {
      if (!source.node.panes.includes(pane)) return;
      reorderPaneInLocation(source, pane);
      done();
      return;
    }
    // Rearranging inside a window with a size keeps that size; a pane from elsewhere grows the window (below). So does
    // a move that splits a window sized by its content (#492 D2): its splitter needs a size, and the stack it splits
    // keeps what it showed. Grown here, while the window still holds the panes it was measured with.
    const within = source.context === 'floating' && target.context === 'floating' && source.index === target.index;
    const splitting = within && target.context === 'floating' && zone !== 'center' ? work.floating[target.index] : undefined;
    const grownWithin =
      splitting && target.context === 'floating' && isAutoSized(splitting)
        ? growForMerge(target.index, targetPath, target.node, drag.sourceSize, zone)
        : undefined;
    removePaneFromLocation(source, pane);
    if (zone === 'center') {
      addPaneToLocation(target, pane);
      setActivePaneForLocation(target, pane);
      done();
      return;
    }
    const stack: DockStackNode = { kind: 'stack', panes: [pane], activePane: pane };
    if (target.context === 'docked') {
      work.root = dockNodeBeside(work.root, target.node, stack, zone);
      fit([pane]);
    } else {
      const floating = work.floating[target.index];
      if (!floating) {
        normalize();
        commit();
        return;
      }
      const share = within ? grownWithin : growForMerge(target.index, targetPath, target.node, drag.sourceSize, zone);
      floating.root = dockNodeBeside(floating.root, target.node, stack, zone, share);
      floating.activePane = pane;
    }
    done();
  };

  /**
   * A window about to hold a split, when nothing says how much it should grow, keeps the size it has on screen,
   * written into its layout (#492 D3): a splitter shares out the space it measures, and a window sized by its content
   * gives it none. An axis not measured yet stays unwritten, for `normalizeDockSnapshot` to size from the tree, rather
   * than 0. A window with both sizes is left as it is. Returns no share: the split halves the window.
   */
  const keepFloatingSize = (index: number): undefined => {
    const bounds = work.floating[index]?.bounds;
    const box = floatingBox(index);
    if (!bounds || !box || (bounds.width !== undefined && bounds.height !== undefined)) return undefined;
    setFloatingBox(index, box, { width: box.width > 0, height: box.height > 0 });
    return undefined;
  };

  /**
   * A floating window grows by what docks onto its edge (#474 D3), so nothing
   * it showed shrinks. Returns the newcomer's share of the split it joins.
   */
  const growForMerge = (index: number, targetPath: DockPath, targetNode: DockLayoutNode, incoming: DockSize | null, zone: DropZone): number | undefined => {
    const window = work.floating[index];
    const box = floatingBox(index);
    if (zone === 'center' || !window || !box) return undefined;
    if (!incoming) return keepFloatingSize(index);
    const horizontal = zone === 'left' || zone === 'right';
    // Spliced into a split along the same axis, the newcomer shares that split; otherwise the target's slot.
    const parent = findParentSplit(window.root, targetNode);
    const spliced = !!parent && parent.parent.direction === (horizontal ? 'horizontal' : 'vertical');
    const slotEl = spliced ? byPath('.dock-split', formatPath({ ...targetPath, segments: targetPath.segments.slice(0, -1) })) : stackEl(targetPath);
    const slot = sizeOf(slotEl) ?? box;
    const grown = growFloatingForMerge(box, incoming, horizontal ? slot.width : slot.height, zone, hostSize());
    setFloatingBox(index, grown.bounds, { width: true, height: true });
    return grown.share;
  };

  /** Drop a whole floating window onto a stack. */
  const handleFloatingStackDrop = (sourceIndex: number, targetPath: DockPath, zone: DropZone): boolean => {
    const source = work.floating[sourceIndex];
    if (!source?.root) return false;
    const target = resolveStackLocation(targetPath);
    const sourceRoot = source.root;
    const finish = () => {
      removeFloatingAt(sourceIndex);
      normalize();
      return true;
    };
    if (!target && targetPath.type === 'docked' && !work.root) {
      uncoverDocking();
      work.root = cloneLayoutNode(sourceRoot);
      return finish();
    }
    if (!target || (target.context === 'floating' && target.index === sourceIndex)) return false;
    // Docking shows where it lands (#507 D9, Q9).
    if (target.context === 'docked') uncoverDocking(zone === 'center' ? target.node : null);
    if (zone === 'center') {
      const panes = collectPaneNames(sourceRoot);
      if (panes.length === 0) return false;
      panes.forEach((pane) => addPaneToLocation(target, pane));
      const active = source.activePane && panes.includes(source.activePane) ? source.activePane : findFirstPaneName(sourceRoot) ?? panes[0];
      if (active) setActivePaneForLocation(target, active);
      return finish();
    }
    if (target.context === 'floating') {
      const floating = work.floating[target.index];
      if (!floating) return false;
      const share = growForMerge(target.index, targetPath, target.node, floatingBox(sourceIndex), zone);
      floating.root = dockNodeBeside(floating.root, target.node, sourceRoot, zone, share);
      floating.activePane = source.activePane ?? findFirstPaneName(sourceRoot) ?? undefined;
      return finish();
    }
    work.root = dockNodeBeside(work.root, target.node, sourceRoot, zone);
    fit(collectPaneNames(sourceRoot));
    return finish();
  };

  /* ----- tabs ----- */

  const activatePane = (path: DockPath, pane: string, walk = false) => {
    const location = resolveStackLocation(path);
    if (!location) return;
    const from = frontOf(location.node);
    setActivePaneForLocation(location, pane);
    commit();
    reportActivated(pane, from, walk);
  };

  const tabOrigin = (tab: HTMLElement): { pane: string; path: DockPath } | null => {
    const pane = tab.dataset['pane'];
    const path = parsePath(tab.closest<HTMLElement>('.dock-stack')?.dataset['path']);
    return pane && path ? { pane, path } : null;
  };

  const onTabKeyDown = (event: KeyboardEvent, tab: HTMLElement) => {
    const origin = tabOrigin(tab);
    if (!origin || event.key === 'Enter' || event.key === ' ') return;
    if (event.key === 'Delete') {
      // A held key closes one tab, not the row; a key the app already used closes none.
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !allows(origin.pane, 'closable')) return;
      event.preventDefault();
      closePanes([origin.pane]);
      return;
    }
    const tabs = tabsIn(tab.closest<HTMLElement>('.dock-stack__strip'));
    const rtl = (win?.getComputedStyle(root).direction ?? 'ltr') === 'rtl';
    const target = rovingTarget(
      event.key,
      { count: tabs.length, from: tabs.indexOf(tab), orientation: 'horizontal', wrap: true, rtl },
      { altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey },
    );
    if (target === null) return;
    event.preventDefault();
    const next = tabs[target];
    const pane = next?.dataset['pane'];
    if (!next || !pane) return;
    focusKey = { cls: 'dock-tab', pane };
    next.focus();
    activatePane(origin.path, pane, true);
  };

  /* ----- keyboard move mode ----- */

  /** The pane a focused tab, tool caption or tool window title stands for, and the stack it is in. */
  const focusedPaneOrigin = (target: EventTarget | null): { pane: string; path: DockPath; tab: boolean } | null => {
    const el = closestOwn(target, '.dock-tab[data-pane], .dock-caption__title[data-pane], .dock-floating__title[data-pane]');
    if (!el || el !== target) return null;
    const pane = el.dataset['pane'];
    const holder = el.closest<HTMLElement>(el.classList.contains('dock-floating__title') ? '.dock-floating' : '.dock-stack');
    const path = parsePath(holder?.dataset['path']);
    return pane && path ? { pane, path, tab: el.classList.contains('dock-tab') } : null;
  };

  /**
   * Move mode's targets, in the order the arrows cycle them: every stack but the pane's own, docked first, then those
   * of the floating windows, each with its middle and its four sides; then Float. The same targets a pointer drop
   * has (#492 D6): a floating window's stacks and joining a stack as a tab were missing. A toolbar window holds no
   * stack a pane can join.
   */
  const buildCandidates = (): PaneMoveCandidate[] => {
    const sourcePathStr = paneMove ? formatPath(paneMove.sourcePath) : null;
    const stacksOf = (node: DockLayoutNode | null, at: (segments: number[]) => DockPath) => {
      const found: { pathStr: string; targetTitles: string }[] = [];
      forEachStack(node, (stack, segments) => found.push({ pathStr: formatPath(at(segments)), targetTitles: titles(stack.panes) }));
      return found;
    };
    // Only what can be seen (#507 D9): under a maximised window nothing docked, nor a window below it; under a
    // maximised stack, that stack alone of the docked ones.
    const covered = dockCoveringWindow(work) !== null;
    const maximized = dockMaximizedStack(work);
    const maximizedPath = maximized ? layoutPathOf(maximized.panes[0]) : null;
    const shown = maximizedPath ? formatPath(maximizedPath) : null;
    const stacks = [
      ...(covered ? [] : stacksOf(work.root, (segments) => ({ type: 'docked', segments })).filter(({ pathStr }) => shown === null || pathStr === shown)),
      ...work.floating.flatMap((window, index) =>
        isToolbarWindow(window, paneOptions()) || isDockWindowCovered(work, index)
          ? []
          : stacksOf(window.root, (segments) => ({ type: 'floating', index, segments })),
      ),
    ].filter(({ pathStr }) => pathStr !== sourcePathStr);
    const float: PaneMoveCandidate[] = paneMove && allows(paneMove.paneName, 'floatable') ? [{ pathStr: null, zone: 'float', targetTitles: '' }] : [];
    return [...stacks.flatMap(({ pathStr, targetTitles }) => PANE_MOVE_ZONE_ORDER.map((zone) => ({ pathStr, zone, targetTitles }))), ...float];
  };

  const clearPaneMove = () => {
    paneMove = null;
    if (paneMoveIndex !== null) {
      paneMoveIndex = null;
      hideDropIndicator();
    }
  };

  /** A drop zone in the dock's language, as move mode announces it: a side, or the middle of a stack (#492 D6). */
  const zoneName = (zone: DropZone) => {
    const l = labels();
    return zone === 'center' ? l.zoneCenter : dockSideLabel(l, zone);
  };

  const cycleCandidate = (delta: number) => {
    const candidates = buildCandidates();
    if (candidates.length === 0) return;
    const current = paneMoveIndex;
    const next = current === null ? (delta > 0 ? 0 : candidates.length - 1) : (current + delta + candidates.length) % candidates.length;
    paneMoveIndex = next;
    const candidate = candidates[next];
    hideDropIndicator();
    const stack = candidate.zone === 'float' ? null : stackEl(candidate.pathStr);
    const rect = stack?.getBoundingClientRect();
    // A zero-size stack (not laid out) would draw at the origin; the announcement suffices.
    if (stack && rect && rect.width > 0 && rect.height > 0 && candidate.zone !== 'float') showDropIndicator(stack, candidate.zone);
    const l = labels();
    const zone = candidate.zone === 'float' ? '' : zoneName(candidate.zone);
    // The zone opens the sentence: "Center of Editor", "Top of Editor".
    const opening = zone.charAt(0).toLocaleUpperCase(l.locale || undefined) + zone.slice(1);
    const label = candidate.zone === 'float' ? l.float : dockLabel(l.candidateZone, { zone: opening, titles: candidate.targetTitles });
    announce(dockLabel(l.candidate, { label, position: next + 1, count: candidates.length }));
  };

  const commitMoveToZone = (zone: DropZone, targetPath?: DockPath | null) => {
    const move = paneMove;
    if (!move) return;
    drag = {
      pane: move.paneName,
      sourcePath: clonePath(move.sourcePath),
      floatingIndex: null,
      pointerOffsetX: 0,
      pointerOffsetY: 0,
      dropHandled: false,
      headerBounds: null,
      startClientX: 0,
      startClientY: 0,
      sourceSize: sizeOf(placeOf(stackEl(move.sourcePath))),
      edge: null,
    };
    handleDrop(targetPath ?? move.sourcePath, zone);
    // Announce what happened, not what was asked for.
    const succeeded = (drag as PaneDrag | null)?.dropHandled === true;
    drag = null;
    clearPaneMove();
    focusOn(move.paneName);
    announce(dockLabel(succeeded ? labels().docked : labels().moveFailed, { title: title(move.paneName), zone: zoneName(zone) }));
  };

  /** Shift with T, R, B or L in move mode (#474 D17): along that outer edge of the layout. */
  const commitMoveToEdge = (side: DockTraySide) => {
    const move = paneMove;
    if (!move) return;
    const source = resolveStackLocation(move.sourcePath);
    if (!source) {
      clearPaneMove();
      return;
    }
    const size = sizeOf(placeOf(stackEl(move.sourcePath)));
    uncoverDocking();
    removePaneFromLocation(source, move.paneName);
    normalize();
    dockAtEdge({ kind: 'stack', panes: [move.paneName], activePane: move.paneName }, side, size);
    normalize();
    commit();
    clearPaneMove();
    focusOn(move.paneName);
    announce(dockLabel(labels().dockedEdge, { title: title(move.paneName), side: dockSideLabel(labels(), side) }));
  };

  const commitMoveAsFloat = () => {
    const move = paneMove;
    if (!move) return;
    const source = resolveStackLocation(move.sourcePath);
    if (!source || !allows(move.paneName, 'floatable')) {
      clearPaneMove();
      announce(dockLabel(labels().moveFailed, { title: title(move.paneName) }));
      return;
    }
    if (source.context === 'docked') leaveMaximized(source.node);
    removePaneFromLocation(source, move.paneName);
    const offset = KEYBOARD_FLOAT_ORIGIN + work.floating.length * 24;
    // A tool pane takes its content's size (#474 D16); a document gets the classic window.
    const isDocument = dockPaneKind(paneOptions(), move.paneName) === 'document';
    work.floating.push({
      bounds: isDocument ?{ left: offset, top: offset, width: 320, height: 200 } : { left: offset, top: offset },
      root: { kind: 'stack', panes: [move.paneName], activePane: move.paneName },
      activePane: move.paneName,
    });
    normalize();
    // A window floated out of a maximised one comes up above it (#507 Q9).
    uncoverDockPane(work, move.paneName);
    commit();
    clearPaneMove();
    focusOn(move.paneName);
    announce(dockLabel(labels().tornOff, { title: title(move.paneName) }));
  };

  const commitHighlighted = () => {
    if (paneMoveIndex === null) return;
    const candidate = buildCandidates()[paneMoveIndex];
    if (!candidate) clearPaneMove();
    else if (candidate.zone === 'float') commitMoveAsFloat();
    else commitMoveToZone(candidate.zone, parsePath(candidate.pathStr));
  };

  const onMoveModeKey = (event: KeyboardEvent) => {
    const consume = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'Escape') {
      consume();
      clearPaneMove();
      announce(labels().moveCancelled);
      return;
    }
    // Letters typed into a pane's own field are text, not commands.
    if (isEditable(event.composedPath()[0] ?? null)) return;
    const delta = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number | undefined>)[event.key];
    if (delta) {
      consume();
      cycleCandidate(delta);
      return;
    }
    if (event.key === 'Enter') {
      // Nothing highlighted: leave Enter to the tab.
      if (paneMoveIndex === null) return;
      consume();
      commitHighlighted();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const choice = ({ t: 'top', r: 'right', b: 'bottom', l: 'left', f: 'float' } as Record<string, DropZone | 'float' | undefined>)[event.key.toLowerCase()];
    if (!choice) return;
    consume();
    if (choice === 'float') commitMoveAsFloat();
    else if (event.shiftKey) commitMoveToEdge(choice as DockTraySide);
    else commitMoveToZone(choice);
  };

  const beginPaneMove = (pane: string, path: DockPath) => {
    if (!allows(pane, 'movable')) return;
    // Move mode from the maximised stack or a maximised window restores it first, as a drag of its caption does: what
    // it can reach is then on screen (#507 D9). Its targets leave out only what something else still hides.
    const window = path.type === 'floating' ? work.floating[path.index] : undefined;
    const source = path.type === 'docked' ? resolveStackLocation(path) : null;
    if (window?.maximized) {
      delete window.maximized;
      commit();
    } else if (source && dockMaximizedStack(work) === source.node) {
      delete work.maximized;
      commit();
    }
    paneMove = { paneName: pane, sourcePath: path };
    paneMoveIndex = null;
    focusOn(pane);
    announce(dockLabel(labels().moveMode, { title: title(pane) }));
  };

  /* ----- delegated listeners ----- */

  /** The toolbar a floating window holds, when it is a toolbar window. */
  const toolbarOfWindow = (index: number): string | null => {
    const window = work.floating[index];
    return window && isToolbarWindow(window, paneOptions()) && window.root?.kind === 'stack' ? window.root.panes[0] : null;
  };

  /**
   * The toolbar whose floating window's caption was pressed last. That press starts a toolbar
   * drag, which captures the pointer on the root, so the click and dblclick that follow target
   * the root; and the window, click-through while dragged, may not be under the pointer either.
   */
  let captionPress: string | null = null;

  /**
   * The window moved under the press that just ended. Its click still comes, on the chrome that has the
   * pointer, and is no press on the caption (#486, measured in three browsers).
   */
  let windowMoved = false;

  const onPointerDown = (event: PointerEvent) => {
    const target = event.target;
    captionPress = null;
    windowMoved = false;
    pressType = event.pointerType;
    // Nothing in the menu starts a drag (#507 S5).
    if (closestOwn(target, '.dock-menu')) return;
    if (closestOwn(target, '.dock-floating__close, .dock-caption__close, .dock-caption__pin, .dock-tab__close, .dock-maximize')) {
      // The chrome or caption would otherwise start a drag on the close button.
      event.stopPropagation();
      return;
    }
    const slideOutResizer = closestOwn(target, '.dock-slideout__resizer');
    if (slideOutResizer) {
      beginSlideOutResize(event, slideOutResizer);
      return;
    }
    // Nothing in the slide-out starts a drag: its pane moves once pinned (#494 As built).
    if (closestOwn(target, '.dock-slideout__caption')) return;
    const resizer = closestOwn(target, '.dock-floating__resizer');
    if (resizer) {
      const index = floatingIndexOf(resizer);
      if (index >= 0) beginFloatingResize(event, index, resizer);
      return;
    }
    const thumb = closestOwn(target, '.dock-toolbar__thumb[data-pane]');
    if (thumb) {
      const pane = thumb.dataset['pane'] ?? '';
      armDrag(event, (ev) => startToolbarDrag(ev, pane));
      return;
    }
    const chrome = closestOwn(target, '.dock-floating__chrome');
    if (chrome) {
      // A right press opens the menu (#507 D8): it drags nothing.
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const index = floatingIndexOf(chrome);
      const toolbar = index >= 0 ? toolbarOfWindow(index) : null;
      if (toolbar) {
        event.stopPropagation();
        captionPress = toolbar;
        startToolbarDrag(event, toolbar);
      } else if (index >= 0 && work.floating[index]?.maximized) {
        // A maximised window stays put until the press travels (#507 D10, S3): a double-click moves nothing.
        event.stopPropagation();
        if (raiseWindow(index)) commit();
        const press = { x: event.clientX, y: event.clientY };
        armDrag(event, (ev) => dragMaximizedWindow(ev, press, index, chrome));
      } else if (index >= 0) beginFloatingDrag(event, index, chrome);
      return;
    }
    const handle = closestOwn(target, '.dock-intersection-handle');
    if (handle) {
      beginCornerResize(event, handle);
      return;
    }
    const caption = closestOwn(target, '.dock-caption__title');
    if (caption) {
      const path = parsePath(caption.closest<HTMLElement>('.dock-stack')?.dataset['path']);
      if (path) armDrag(event, (ev) => tearOffStack(ev, path));
      return;
    }
    const tab = closestOwn(target, '.dock-tab[data-pane]');
    const origin = tab ? tabOrigin(tab) : null;
    if (tab && origin) {
      // No preventDefault: on touch it would suppress the click that activates the tab.
      captureTabDragMetrics(event, tab.closest<HTMLElement>('.dock-stack'));
      armPaneDrag(event, origin.path, origin.pane, tab);
      return;
    }
    const grip = dragHandleOf(target);
    if (!grip || !allows(grip.pane, 'movable')) return;
    if (dockPaneKind(paneOptions(), grip.pane) === 'toolbar') {
      armDrag(event, (ev) => startToolbarDrag(ev, grip.pane));
      return;
    }
    const path = stackPathOf(grip.pane);
    if (!path) return;
    captureTabDragMetrics(event, stackEl(path));
    armDrag(event, (ev) => beginPaneDrag(ev, path, grip.pane));
  };

  const onClick = (event: MouseEvent) => {
    // The context menu's items, and the maximise buttons (#507).
    const item = closestOwn(event.target, '.dock-menu__item[data-command]');
    if (item) {
      runMenuCommand(item.dataset['command'] as DockMenuCommand);
      return;
    }
    const maximize = closestOwn(event.target, '.dock-maximize[data-pane]');
    if (maximize) {
      event.stopPropagation();
      toggleMaximize(maximize.dataset['pane'] ?? '');
      return;
    }
    const close = closestOwn(event.target, '.dock-floating__close');
    if (close) {
      event.stopPropagation();
      const index = floatingIndexOf(close);
      if (index >= 0) closeFloatingWindow(index);
      return;
    }
    const paneClose = closestOwn(event.target, '.dock-caption__close[data-pane], .dock-tab__close[data-pane], .dock-slideout__close[data-pane]');
    if (paneClose) {
      event.stopPropagation();
      closePanes([paneClose.dataset['pane'] ?? '']);
      return;
    }
    // Auto-hide (#494): the strip tabs and the two pin buttons.
    const stripTab = closestOwn(event.target, '.dock-strip__tab[data-pane]');
    if (stripTab) {
      pressStripTab(stripTab.dataset['pane'] ?? '', event.shiftKey);
      return;
    }
    const hide = closestOwn(event.target, '.dock-caption__pin[data-pane]');
    if (hide) {
      autoHidePane(hide.dataset['pane'] ?? '');
      return;
    }
    const pin = closestOwn(event.target, '.dock-slideout__pin[data-pane]');
    if (pin) {
      pinPane(pin.dataset['pane'] ?? '');
      return;
    }
    const tab = closestOwn(event.target, '.dock-tab[data-pane]');
    const origin = tab ? tabOrigin(tab) : null;
    if (origin) {
      activatePane(origin.path, origin.pane);
      return;
    }
    // A caption shows the pane that is in front already: the press is reported, and nothing changes (#486).
    const caption =
      closestOwn(event.target, '.dock-caption__title[data-pane]') ??
      closestOwn(event.target, '.dock-floating__chrome')?.querySelector<HTMLElement>('.dock-floating__title[data-pane]');
    if (caption && !windowMoved) reportActivated(caption.dataset['pane'] ?? '', null);
  };

  /** The tab a middle press may close (#487): any closable one, with a × of its own or not. */
  const middleTabPane = (event: MouseEvent): string | null => {
    const pane = event.button === 1 ? closestOwn(event.target, '.dock-tab-item')?.querySelector<HTMLElement>('.dock-tab[data-pane]')?.dataset['pane'] : undefined;
    return pane && allows(pane, 'closable') ? pane : null;
  };
  /** The browser would start its autoscroll on the press, and the next key would only end that. */
  const onMouseDown = (event: MouseEvent) => {
    if (event.button === 1 && closestOwn(event.target, '.dock-tab-item')) event.preventDefault();
  };
  const onAuxClick = (event: MouseEvent) => {
    const pane = middleTabPane(event);
    if (!pane) return;
    event.preventDefault();
    closePanes([pane]);
  };

  const onDblClick = (event: MouseEvent) => {
    const handle = closestOwn(event.target, '.dock-intersection-handle');
    if (handle) {
      onIntersectionDoubleClick(event, handle);
      return;
    }
    // A toolbar window's caption: its dblclick arrives on the root (see captionPress).
    const chrome = closestOwn(event.target, '.dock-floating__chrome');
    const index = chrome ? floatingIndexOf(chrome) : event.target === root && captionPress ? toolbarWindowIndex(captionPress) : -1;
    if (index >= 0 && toolbarOfWindow(index)) {
      dockToolbarBack(index);
      return;
    }
    // A tab, a tool caption's title or a window's caption maximises or restores its stack or window (#507 D8). The
    // menu target is the same set of places, and the buttons in them are no part of it.
    // A window whose second press dragged it moved; it did not ask for that.
    const found = menuTargetOf(event.target);
    if (found && !windowMoved) toggleMaximize(found.pane);
  };

  const isMoveKey = (event: KeyboardEvent, enter: boolean) =>
    !event.altKey && !event.ctrlKey && !event.metaKey && (event.key === 'm' || event.key === 'M' || (enter && (event.key === 'Enter' || event.key === ' ')));

  /** Capture phase: move mode sees its keys before anything inside a pane does. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (paneMove) {
      onMoveModeKey(event);
      return;
    }
    if (toolbarMove) {
      onToolbarMoveKey(event);
      return;
    }
    const target = event.target;
    const consume = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    // The context menu's own keys (#507 S5).
    const item = closestOwn(target, '.dock-menu__item');
    if (item) {
      onMenuKey(event, item);
      return;
    }
    // Shift+F10 or the ContextMenu key on a tab or caption opens its menu, under the control (#507 D8).
    if (((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const found = focusedPaneOrigin(target) ? menuTargetOf(target) : null;
      if (found) {
        const host = hostRect();
        const rect = found.anchor.getBoundingClientRect();
        if (openMenu(found.pane, found.origin, rect.left - host.left, rect.bottom - host.top, true)) consume();
        return;
      }
    }
    // Enter, Space or M on a toolbar's thumb (#474 D11).
    const thumb = closestOwn(target, '.dock-toolbar__thumb[data-pane]');
    if (thumb && thumb === target && isMoveKey(event, true)) {
      consume();
      beginToolbarMove(thumb.dataset['pane'] ?? '');
      return;
    }
    // M on a tab; Enter, Space or M on a tool caption or tool window title (#474 D8).
    const origin = focusedPaneOrigin(target);
    if (origin && isMoveKey(event, !origin.tab)) {
      consume();
      if (event.repeat) return;
      // Enter and Space are the caption's press, so they report the pane as a click does (#486).
      if (!origin.tab && event.key.toLowerCase() !== 'm') reportActivated(origin.pane, null);
      beginPaneMove(origin.pane, origin.path);
      return;
    }
    // M on a consumer's drag handle (#474 D12).
    const grip = !isEditable(target) && isMoveKey(event, false) ? dragHandleOf(target) : null;
    if (grip) {
      const toolbar = dockPaneKind(paneOptions(), grip.pane) === 'toolbar';
      const path = toolbar ? null : stackPathOf(grip.pane);
      if (toolbar || path) consume();
      if (toolbar) beginToolbarMove(grip.pane);
      else if (path) beginPaneMove(grip.pane, path);
      return;
    }
    const handle = closestOwn(target, '.dock-intersection-handle');
    if (handle) {
      onIntersectionKeyDown(event, handle);
      return;
    }
    const resizer = closestOwn(target, '.dock-floating__resizer');
    if (resizer) {
      const index = floatingIndexOf(resizer);
      if (index >= 0) onFloatingResizeKeydown(event, index, resizer);
      return;
    }
    const slideOutResizer = closestOwn(target, '.dock-slideout__resizer');
    if (slideOutResizer && slideOutResizer === target) {
      onSlideOutResizeKey(event, slideOutResizer);
      return;
    }
    const stripTab = closestOwn(target, '.dock-strip__tab[data-pane]');
    if (stripTab && stripTab === target) {
      onStripTabKey(event, stripTab);
      return;
    }
    const tab = closestOwn(target, '.dock-tab[data-pane]');
    if (tab && tab === target) onTabKeyDown(event, tab);
  };

  const focusKeyOf = (target: EventTarget | null): FocusKey | null =>
    FOCUS_CLASSES.map((cls) => ({ cls, pane: closestOwn(target, `.${cls}[data-pane]`)?.dataset['pane'] ?? '' })).find((key) => key.pane !== '') ?? null;

  const onFocusIn = (event: FocusEvent) => {
    focusKey = focusKeyOf(event.target);
    if (focusKey?.cls !== 'dock-tab') walking = false;
    // A strip's Tab stop follows its focus (§5.4).
    if (focusKey?.cls === 'dock-strip__tab' && api.state().visual.autoHideStop !== focusKey.pane) visual({ autoHideStop: focusKey.pane });
  };
  const onFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (next && !root.contains(next)) walking = false;
    // Focus leaving the slide-out is onOutsideFocus's (#494 D11): it hears focus that comes from an overlay too.
    // Focus leaving the dock entirely cancels an armed move.
    if (paneMove && next && !root.contains(next)) {
      clearPaneMove();
      announce(labels().moveCancelled);
    }
    // Toolbar move mode lives on its thumb: focus going anywhere else ends it where it stands.
    if (toolbarMove && next && focusKeyOf(next)?.pane !== toolbarMove.pane) endToolbarMove(false);
    // No next target: a re-render took the focused element; afterRender puts focus back.
    if (next) focusKey = focusKeyOf(next);
  };

  /* ----- after each render ----- */

  const parking = () => ownAll('.dock-parking')[0] ?? null;

  /**
   * Seat every pane host in the panel showing it; park the rest. A host the pointer is dragging
   * something out of is hidden where it is until the drag ends: moving it would disconnect the list
   * the item comes from, and the drag with it (#485).
   */
  const seatPaneHosts = () => {
    const bodies = new Map<string, HTMLElement>();
    ownAll('[data-dock-pane-body]').forEach((body) => bodies.set(body.dataset['dockPaneBody'] ?? '', body));
    const park = parking();
    hosts.forEach((host, name) => {
      const body = bodies.get(name);
      host.hidden = !body && host.isConnected && !!host.querySelector(`[${DRAGGING_ATTR}="pointer"]`);
      const home = body ?? park;
      if (!host.hidden && home && host.parentElement !== home) home.appendChild(host);
    });
  };

  const enabled = (el: HTMLElement) => !el.hasAttribute('disabled');

  /** The control of what a maximise shows (#507 D11): the topmost maximised window's pane, else the maximised stack's. */
  const coverFocusKey = (): FocusKey | null => {
    const cover = dockCoveringWindow(work);
    const window = cover ? work.floating[cover.index] : undefined;
    const pane = window ? (window.activePane ?? findFirstPaneName(window.root)) : frontOfMaximized();
    return pane ? { cls: 'dock-tab', pane } : null;
  };
  const frontOfMaximized = (): string | null => {
    const stack = dockMaximizedStack(work);
    return stack ? frontOf(stack) : null;
  };

  /**
   * Focus follows its pane through a re-render: the same control if it is
   * still there, else another one for that pane (a tab that became a caption).
   * After a close took the focused control, the first pane control left.
   */
  const restoreFocus = () => {
    // A slide-out the user opened takes the focus once it is there (#494 D10).
    const slideOut = focusSlideOut ? slideOutEl() : null;
    if (slideOut) {
      focusSlideOut = false;
      slideOut.focus();
      return;
    }
    // A menu just opened takes the focus once it is there (#507 S5).
    const menu = api.state().visual.menu;
    const menuItem = focusMenu && menu ? menuItems()[menu.active] : undefined;
    if (menuItem) {
      focusMenu = false;
      menuItem.focus();
      return;
    }
    const active = doc.activeElement;
    // Focus in a part a maximise now hides moves into what covers it (#507 D11): no hidden element holds it.
    const covered = !!active && root.contains(active) && hiddenByMaximize(active);
    if (covered) focusKey = coverFocusKey() ?? focusKey;
    // Focus in a host that was just hidden is about to be lost: the browser takes it away a frame later.
    if (active && active !== doc.body && !covered && ![...hosts.values()].some((host) => host.hidden && host.contains(active))) return;
    const key = focusKey;
    const found = key
      ? [key.cls, ...FOCUS_CLASSES.filter((cls) => cls !== key.cls)]
          .map((cls) => ownAll(`.${cls}[data-pane]`).find((el) => el.dataset['pane'] === key.pane && enabled(el) && !hiddenByMaximize(el)))
          .find((el): el is HTMLElement => !!el)
      : undefined;
    const fallback =
      !found && focusFallback
        ? ownAll('.dock-tab[tabindex="0"], .dock-caption__title, .dock-floating__title[data-pane], .dock-toolbar__thumb, .dock-strip__tab[tabindex="0"]').find(enabled)
        : undefined;
    focusFallback = false;
    (found ?? fallback)?.focus();
  };

  /** A pane of the layout that is not on screen: as a tab, a shown panel, a toolbar or a strip tab. */
  const unrenderedPane = (): string | undefined => {
    const rendered = new Set([
      ...ownAll('.dock-tab[data-pane], .dock-toolbar[data-pane], .dock-strip__tab[data-pane]').map((el) => el.dataset['pane']),
      ...ownAll('[data-dock-pane-body]').map((el) => el.dataset['dockPaneBody']),
    ]);
    return dockPaneNames(work).find((pane) => !rendered.has(pane));
  };
  /** A pane found missing, waiting for the frame that confirms it. */
  let integrityFrame: number | null = null;
  /**
   * Every pane in the layout is on screen. A front may render in several passes (Lit renders each nested element in
   * a microtask of its own, and the observer can wake between them), so a pane missing now is only an error when it
   * is still missing a frame later; the next pass that brings it wakes the observer again.
   */
  const verifyIntegrity = () => {
    if (!api.inputs().debugLayoutIntegrity || drag || integrityFrame !== null || !unrenderedPane()) return;
    integrityFrame = frame(() => {
      integrityFrame = null;
      const missing = api.inputs().debugLayoutIntegrity && !drag ? unrenderedPane() : undefined;
      if (missing) {
        throw new Error(
          `mp-dock-manager: pane "${missing}" is not rendered. The layout tree got into a state the renderer can't display — likely a missing normalize() or a render bug.`,
        );
      }
    }) as number;
  };

  /* ----- measured sizes: floating windows (#474 D16) and full tray rows (D10) ----- */

  const measureSizes = () => {
    const before = api.state().visual.floatingSizes;
    const floatingSizes = work.floating.map((window, index) => {
      // A maximised window is as large as the docked area: it keeps the size it restores to (#507 S2, S3).
      if (window.maximized) return before[index] ?? null;
      const el = byPath('.dock-floating', formatPath({ type: 'floating', index, segments: [] }));
      return el ? { width: el.offsetWidth, height: el.offsetHeight, panes: measuredPanes(window) } : null;
    });
    const overflowing = ownAll('.dock-tray .dock-toolbar[data-pane]')
      .filter((bar) => {
        const body = childrenWith(bar, 'dock-toolbar__body')[0];
        if (!body) return false;
        return bar.dataset['orientation'] === 'vertical' ? body.scrollHeight > body.clientHeight + 1 : body.scrollWidth > body.clientWidth + 1;
      })
      .map((bar) => bar.dataset['pane'] ?? '');
    const v = api.state().visual;
    const patch: Partial<DockVisualState> = {
      ...(JSON.stringify(floatingSizes) !== JSON.stringify(v.floatingSizes) ? { floatingSizes } : {}),
      ...(JSON.stringify(overflowing) !== JSON.stringify(v.overflowing) ? { overflowing } : {}),
    };
    if (Object.keys(patch).length > 0) visual(patch);
  };

  const observedSizes = new Set<Element>();
  const sizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measureSizes());
  /** Watch every window, every toolbar and every toolbar's content: each can change what fits. */
  const observeSizes = () => {
    if (!sizeObserver) return;
    const targets = new Set<Element>([...ownAll('.dock-floating'), ...ownAll('.dock-toolbar'), ...ownAll('.dock-toolbar .dock-pane-content')]);
    [...observedSizes]
      .filter((el) => !targets.has(el))
      .forEach((el) => {
        sizeObserver.unobserve(el);
        observedSizes.delete(el);
      });
    [...targets]
      .filter((el) => !observedSizes.has(el))
      .forEach((el) => {
        sizeObserver.observe(el);
        observedSizes.add(el);
      });
  };

  let rendered: number | null = null;
  // A frame queued before the dock was torn down does nothing: it would push this attach's weights into
  // splitters the next attach owns, and re-arm timers the disposer cleared.
  const frame = (fn: () => void) => {
    const run = () => {
      if (!api.signal.aborted) fn();
    };
    return win?.requestAnimationFrame ? win.requestAnimationFrame(run) : setTimeout(run, 16);
  };
  /** Next frame, once the framework has rendered: weights into the splitters, then measure. */
  const scheduleLayoutFrame = () => {
    if (rendered !== null) return;
    rendered = frame(() => {
      rendered = null;
      pushSplitSizes();
      fitPending();
      measureSizes();
      scheduleIntersections();
    }) as number;
  };
  /**
   * The DOM changed: seat the pane hosts in it, check it against the layout,
   * and push the weights of the splits it shows. Here, not in the next frame
   * (#504 S3): this runs after the render and before the browser paints it, in
   * every front, so a split the render reshaped (a merge, a pane added) or a
   * panel that stopped being content-sized (a fit) is never painted at the
   * sizes the splitter had before.
   */
  const afterRender = () => {
    seatPaneHosts();
    restoreFocus();
    verifyIntegrity();
    observeSizes();
    // The observer says nothing when another window of the same size takes over an element.
    if (work.floating.some((window, index) => isAutoSized(window) && !measuredFloatingSize(window, api.state().visual.floatingSizes[index]))) measureSizes();
    pushSplitSizes();
    scheduleLayoutFrame();
  };

  const insideHost = (node: Node) => [...hosts.values()].some((host) => host.contains(node));
  const observer = new MutationObserver((records) => {
    // Pane content changing is the consumer's business, not a relayout; unless the drag a hidden host waits for is over.
    if (records.every((r) => insideHost(r.target))) {
      if ([...hosts.values()].some((host) => host.hidden)) seatPaneHosts();
      return;
    }
    afterRender();
  });
  // A front may render a new layout into the elements of the old one, and a stack becomes content-sized by an
  // attribute: both wake the layout frame, so a fit waiting for its render measures once it is there (#498 D3).
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-dock-pane-body', DRAGGING_ATTR, 'data-children', 'data-size'],
  });

  const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    const size = hostSize();
    const current = api.state().visual.hostSize;
    if (!current || current.width !== size.width || current.height !== size.height) visual({ hostSize: size });
    measureSizes();
    scheduleIntersections();
    // A dock that was hidden when a pane was to be fitted gets its size now.
    if (api.state().visual.fitting.length > 0) scheduleLayoutFrame();
  });
  resizeObserver?.observe(root);

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('mousedown', onMouseDown);
  root.addEventListener('click', onClick);
  root.addEventListener('auxclick', onAuxClick);
  root.addEventListener('dblclick', onDblClick);
  root.addEventListener(DRAG_HOLD_EVENT, onDragHold);
  root.addEventListener('keydown', onKeyDown, { capture: true });
  root.addEventListener('keydown', onSlideOutEscape);
  root.addEventListener('keydown', onMaximizeKey);
  root.addEventListener('contextmenu', onContextMenu);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);

  engines.set(root, {
    splitResizeEnd: (pathStr, detail) => {
      const path = parsePath(pathStr);
      const node = path ? resolveSplitNode(path, work.root, work.floating) : null;
      const weights = node ? weightsFromPixels(node, detail?.sizes ?? []) : null;
      if (!node || !weights) return;
      // Only the flexible panels' weights change (#474 D13).
      node.sizes = weights;
      const splitter = splitterAt(path);
      if (splitter) pushed.set(splitter, pushKey(node));
      // Keyed before a merge: a split the merge reshapes is pushed again under its new signature.
      commitWeights();
      scheduleIntersections();
    },
    splitResizing: () => scheduleIntersections(),
    // A consumer layout is adopted unless a gesture owns the layout right now.
    adopt: (input) => {
      const before = dockFrontPanes(work, paneOptions());
      const snapshot = toDockSnapshot(input);
      const changed = replaceLayout(snapshot);
      // `showDockPane` on an auto-hidden pane asks for its slide-out (#494 S4); the model gets the layout back without it.
      if (revealSlideOut(snapshot.reveal, true) && !changed) commit();
      if (!changed) return;
      // A split the app gave no weights fits its sized panes (#493 D2).
      fit(dockFitPanes(snapshot, paneOptions()));
      // One pane brought forward is a switch the app made for the user; several are another layout (#487 D10).
      const after = dockFrontPanes(work, paneOptions());
      const came = after.filter((pane) => !before.includes(pane));
      if (came.length === 1) {
        trail = addTrailStep(trail, came[0], before.find((pane) => !after.includes(pane)) ?? (before.length === 1 ? before[0] : null));
        walking = false;
      }
      tellWays();
    },
    renormalize: () => {
      if (replaceLayout(work)) tellWays();
    },
    go,
  });

  /**
   * A layout from outside: from the consumer, or ours again after `panes`
   * changed (intake reads it). Dropped while a gesture owns the layout. Ends
   * by scheduling the layout frame: a change of weights alone moves no
   * element, so the MutationObserver never fires and nothing else would push
   * them into the splitters (#474 D1, gap 8). Not `afterRender` itself: the
   * new state is not rendered yet, so seating and the integrity check would
   * read the old DOM (and, with `debugLayoutIntegrity`, throw). Returns
   * whether the layout changed.
   */
  function replaceLayout(input: DockLayoutSnapshot): boolean {
    if (interacting()) return false;
    const next = normalizeDockSnapshot(cloneDockSnapshot(input), paneOptions());
    if (JSON.stringify(next) === JSON.stringify(work)) return false;
    work = next;
    syncPaneHosts();
    api.setState({ layout: cloneDockSnapshot(work) });
    dropStaleSlideOut();
    scheduleLayoutFrame();
    return true;
  }

  syncPaneHosts();
  visual({ hostSize: hostSize() });
  api.setState({ lang: root.closest('[lang]')?.getAttribute('lang') ?? '' });
  // A first layout that asks for a slide-out opens it once live (the server renders it closed), without taking the focus.
  if (revealSlideOut(toDockSnapshot(api.inputs().layout).reveal, false)) commit();
  afterRender();

  return () => {
    engines.delete(root);
    observer.disconnect();
    resizeObserver?.disconnect();
    sizeObserver?.disconnect();
    root.removeEventListener('pointerdown', onPointerDown);
    root.removeEventListener('mousedown', onMouseDown);
    root.removeEventListener('click', onClick);
    root.removeEventListener('auxclick', onAuxClick);
    root.removeEventListener('dblclick', onDblClick);
    root.removeEventListener(DRAG_HOLD_EVENT, onDragHold);
    root.removeEventListener('keydown', onKeyDown, { capture: true });
    root.removeEventListener('keydown', onSlideOutEscape);
    root.removeEventListener('keydown', onMaximizeKey);
    root.removeEventListener('contextmenu', onContextMenu);
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    watchOutside(false);
    watchMenu(false);
    endSwallow();
    endSlideOutResize();
    [...cleanups].forEach((cleanup) => cleanup());
    stopDragTracking();
    stopPointerTrackingIfIdle(true);
    if (intersectionTimer !== null) clearTimeout(intersectionTimer);
    if (pendingDragEnd !== null) clearTimeout(pendingDragEnd);
    // A gesture in progress goes with this attach: its guides, ghost, joystick and live bounds too (a re-attach
    // would keep them on screen with nothing left to end them).
    const v = api.state().visual;
    // An open context menu too (#507): nothing would be left to close it.
    if (
      v.headerDrag ||
      v.indicator ||
      v.joystick ||
      v.draggingFloating !== null ||
      v.floatingLive ||
      v.edgeGuides ||
      v.edgeSide ||
      v.resizingIntersection ||
      v.resizingFloating ||
      v.menu
    )
      visual({
        menu: null,
        headerDrag: null,
        indicator: null,
        joystick: null,
        draggingFloating: null,
        floatingLive: null,
        edgeGuides: false,
        edgeSide: null,
        resizingIntersection: null,
        resizingFloating: null,
      });
    // Destroyed first: it clears the announcement through the subscription.
    announcer.destroy();
    unsubscribe();
  };
}

export const dockCore = defineCore<DockInputs, DockState, { view: DockView }, DockEvents, undefined, undefined, DockMethods>({
  state: (inputs) => ({
    layout: normalizeDockSnapshot(cloneDockSnapshot(toDockSnapshot(inputs.layout)), inputs.panes),
    // A split the app gave no weights fits its sized panes on the first render, the server's too (#493 D2).
    visual: { ...DOCK_VISUAL_IDLE, fitting: dockFitPanes(toDockSnapshot(inputs.layout), inputs.panes) },
    paneHosts: [],
    announcement: '',
    lang: '',
  }),
  view: ({ inputs, state, id, hydrated, label, api }) => {
    const labels = mergeDockLabels(inputs.labels);
    const minPaneSize = Number(inputs.minPaneSize);
    return {
      view: connectDock({
        id,
        hydrated,
        label,
        labels,
        locale: labels.locale || state.lang,
        layout: state.layout,
        panes: inputs.panes,
        minPaneSize: Number.isFinite(minPaneSize) && minPaneSize > 0 ? minPaneSize : DEFAULT_MIN_PANE_PX,
        visual: state.visual,
        announcement: state.announcement,
        paneHosts: state.paneHosts,
        onResizeEnd: (path, detail) => engineOf(api())?.splitResizeEnd(path, detail),
        onResizing: () => engineOf(api())?.splitResizing(),
      }),
    };
  },
  attach: attachDock,
  inputsChanged: (api, prev) => {
    if (api.inputs().layout !== prev.layout) engineOf(api)?.adopt(api.inputs().layout);
    else if (api.inputs().panes !== prev.panes) engineOf(api)?.renormalize();
  },
  methods: {
    captureLayout: (api) => cloneDockSnapshot(api.state().layout),
    goBack: (api) => engineOf(api)?.go(-1),
    goForward: (api) => engineOf(api)?.go(1),
  },
});

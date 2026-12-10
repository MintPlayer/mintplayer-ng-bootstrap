import type { CoreBag } from '@mintplayer/ui-core/component';
import { defineContext } from '@mintplayer/ui-core/component';
import { hydratedAttr } from '@mintplayer/ui-core/store';

/**
 * The splitter (#437): panels laid out along one axis, with a divider between
 * every two that a pointer drag or the keyboard moves.
 *
 * The panels are the consumer's splitter panels. Each one renders its own
 * divider in front of its content, so no node is ever inserted between
 * framework-owned children; the first panel's divider is hidden by the sheet.
 * A panel's root is `display: contents`, which makes its divider and its pane
 * flex items of the splitter itself.
 *
 * Sizes are pixels and live in the core's engine, not in state: a drag writes
 * every frame, straight onto the panes' inline size. Before the first
 * measurement every pane has `flex: 1 1 0`, so the server render already
 * splits the space evenly.
 */
export const SPLITTER_SCOPE = 'splitter';

export type SplitterBag = CoreBag;
export type SplitterOrientation = 'horizontal' | 'vertical';
export type SplitterResizeKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

export interface SplitterResizeEventDetail {
  sizes: number[];
  orientation: SplitterOrientation;
}

/** Accessible names. `${before}` and `${after}` are the 1-based numbers of the panels a divider separates. */
export interface SplitterLabels {
  divider: string;
}

export const SPLITTER_LABELS: SplitterLabels = {
  divider: 'Resize between panel ${before} and panel ${after}',
};

export const splitterLabel = (template: string, vars: Record<string, number>): string =>
  template.replace(/\$\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));

export const parseSplitterOrientation = (value: unknown): SplitterOrientation => (value === 'vertical' ? 'vertical' : 'horizontal');

/** What a splitter hands its panels. */
export interface SplitterPanelsContext {
  readonly orientation: SplitterOrientation;
}

export const SPLITTER_PANELS = defineContext<SplitterPanelsContext>('splitter-panels', { orientation: 'horizontal' });

export interface SplitterOptions {
  readonly orientation: SplitterOrientation;
  readonly touchMode: boolean;
  /** A divider drag is in flight. */
  readonly resizing: boolean;
  readonly hydrated: boolean;
}

export interface SplitterView {
  readonly root: SplitterBag;
}

export function connectSplitter(options: SplitterOptions): SplitterView {
  const classes = ['splitter', options.orientation, options.touchMode ? 'touch-mode' : '', options.resizing ? 'resizing' : ''];
  return {
    root: { class: classes.filter(Boolean).join(' '), ...hydratedAttr(options.hydrated) },
  };
}

/** A panel's own size along the axis: `auto` (its content's) or fixed px. Null: the dividers size it. */
export type SplitterPanelSize = 'auto' | number | null;

/** The splitter-panel's inputs (#474 D13). All default to null: a plain, freely resized panel. */
export interface SplitterPanelInputs {
  size: SplitterPanelSize;
  /** The smallest a divider can make this panel, in px; overrides the splitter's `minPanelSize`. */
  minSize: number | null;
  /** The largest a divider can make this panel, in px. */
  maxSize: number | null;
  /**
   * The panel's size until a divider moves it (#481 D7): a number is px, a
   * string any CSS length or percentage. Unlike `size` it locks nothing, and no
   * limit reads it. The server HTML already has it, the first measurement adopts
   * it, and a changed value is applied again. It never takes more than leaves the
   * other panels their minimum.
   */
  initialSize?: number | string | null;
}

export interface SplitterPanelOptions {
  /** Deterministic: the pane's id, which the divider after it names in `aria-controls`. */
  readonly id: string;
  readonly orientation: SplitterOrientation;
  readonly hydrated: boolean;
  readonly size?: SplitterPanelSize;
  readonly minSize?: number | null;
  readonly maxSize?: number | null;
  readonly initialSize?: number | string | null;
}

export interface SplitterPanelView {
  readonly root: SplitterBag;
  readonly divider: SplitterBag;
  readonly pane: SplitterBag;
  /** A fixed panel's size, for the sheet's `flex-basis`, so the server render already has it. */
  readonly paneStyle: Record<string, string>;
}

/** The pane id a panel with this core id renders. */
export const splitterPaneId = (id: string): string => `${id}-pane`;

const pxValue = (value: number | null | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

/** A non-negative CSS length or percentage: what `initialSize` may be as a string. */
const CSS_SIZE = /^(\d+(\.\d+)?|\.\d+)(px|%|r?em|ch|ex|vw|vh|vmin|vmax|svw|svh|lvw|lvh|dvw|dvh|cqw|cqh|cqi|cqb|cm|mm|in|pt|pc)$/;

/** `initialSize` as CSS: a number is px; null for anything that is not a size. */
export function splitterInitialSize(value: number | string | null | undefined): string | null {
  if (typeof value === 'number') return pxValue(value) === null ? null : `${value}px`;
  const text = typeof value === 'string' ? value.trim() : '';
  return CSS_SIZE.test(text) ? text : null;
}

/**
 * One panel. Its divider is a separator across the splitter's axis. The
 * splitter makes it focusable once it is live and has seen both neighbours: a
 * divider beside a fixed or auto panel stays inert, and with JS off no divider
 * can move. The value attributes, `aria-controls` and the name are written by
 * the splitter too, since they depend on the panel's neighbours.
 *
 * The pane carries its own size and limits as data attributes, which the
 * splitter reads like everything else about its panels.
 */
export function connectSplitterPanel(options: SplitterPanelOptions): SplitterPanelView {
  const fixed = pxValue(options.size === 'auto' ? null : options.size);
  const min = pxValue(options.minSize);
  const max = pxValue(options.maxSize);
  // A fixed or auto size wins; the starting size is its own attribute, never one of the limits (#481 D7).
  const initial = options.size === 'auto' || fixed !== null ? null : splitterInitialSize(options.initialSize);
  return {
    root: { class: 'splitter-panel' },
    divider: {
      class: 'splitter-divider',
      role: 'separator',
      'aria-orientation': options.orientation === 'horizontal' ? 'vertical' : 'horizontal',
    },
    pane: {
      class: 'splitter-pane',
      id: splitterPaneId(options.id),
      'data-size': options.size === 'auto' ? 'auto' : fixed === null ? null : String(fixed),
      'data-min-size': min === null ? null : String(min),
      'data-max-size': max === null ? null : String(max),
      'data-initial-size': initial,
    },
    paneStyle:
      fixed !== null ? { '--mp-splitter-pane-size': `${fixed}px` } : initial !== null ? { '--mp-splitter-pane-initial-size': initial } : {},
  };
}

/** What the engine may do with one panel along the axis. `locked`: a fixed or auto panel, which no divider moves. */
export interface SplitterPanelLimit {
  readonly locked: boolean;
  readonly min: number;
  readonly max: number;
}

/** A divider beside a locked panel moves nothing: no grip, no focus, no drag. */
export const isDividerInert = (limits: readonly SplitterPanelLimit[], index: number): boolean =>
  !!(limits[index]?.locked || limits[index + 1]?.locked);

/**
 * The sizes after fitting the panels into `available` (the splitter minus its
 * dividers): a locked panel keeps its size, and the flexible ones share what
 * is left in proportion to their current sizes, each held inside its own
 * minimum and maximum. When the space cannot hold every minimum, the minimums
 * are dropped in proportion (#474 S1, S2). Null when nothing moves by 0.5px or
 * more, so the splitter does not chase its own writes.
 */
export function fitSizes(sizes: readonly number[], limits: readonly SplitterPanelLimit[], available: number): number[] | null {
  if (sizes.length === 0 || sizes.length !== limits.length || !Number.isFinite(available)) return null;
  const flexible = limits.map((limit, k) => (limit.locked ? -1 : k)).filter((k) => k >= 0);
  if (flexible.length === 0) return null;
  const lockedTotal = sizes.reduce((sum, size, k) => (limits[k].locked ? sum + size : sum), 0);
  const space = Math.max(0, available - lockedTotal);
  const minTotal = flexible.reduce((sum, k) => sum + limits[k].min, 0);
  const scale = minTotal > space && minTotal > 0 ? space / minTotal : 1;
  const min = (k: number) => limits[k].min * scale;
  const next = [...sizes];
  let free = [...flexible];
  let remaining = space;
  while (free.length > 0) {
    const weights = free.map((k) => Math.max(sizes[k], 0));
    const weightTotal = weights.reduce((sum, w) => sum + w, 0);
    const shares = free.map((k, i) => (weightTotal > 0 ? (remaining * weights[i]) / weightTotal : remaining / free.length));
    const violators = free.filter((k, i) => shares[i] < min(k) || shares[i] > limits[k].max);
    if (violators.length === 0) {
      free.forEach((k, i) => (next[k] = shares[i]));
      break;
    }
    violators.forEach((k) => {
      const share = shares[free.indexOf(k)];
      next[k] = share < min(k) ? min(k) : limits[k].max;
      remaining -= next[k];
    });
    free = free.filter((k) => !violators.includes(k));
  }
  return next.every((size, k) => Math.abs(size - sizes[k]) < 0.5) ? null : next;
}

/** The lowest and highest `before` may take when the pair it shares with `after` keeps its total. */
const pairRange = (limits: readonly SplitterPanelLimit[], index: number, pair: number) => ({
  lo: Math.max(limits[index].min, pair - limits[index + 1].max),
  hi: Math.min(limits[index].max, pair - limits[index + 1].min),
});

/**
 * The pixel sizes after dragging the divider between `index` and `index + 1` by `delta`, each side kept at `min` or more.
 * With `limits`, each side stays inside its own, and a divider beside a locked panel does not move.
 */
export function dragSizes(sizes: readonly number[], index: number, delta: number, min: number, limits?: readonly SplitterPanelLimit[]): number[] {
  const before = sizes[index];
  const after = sizes[index + 1];
  if (before === undefined || after === undefined) return [...sizes];
  if (limits) {
    if (!limits[index] || !limits[index + 1] || isDividerInert(limits, index)) return [...sizes];
    const { lo, hi } = pairRange(limits, index, before + after);
    if (lo > hi) return [...sizes];
    const next = [...sizes];
    next[index] = Math.min(Math.max(before + delta, lo), hi);
    next[index + 1] = before + after - next[index];
    return next;
  }
  let nextBefore = before + delta;
  let nextAfter = after - delta;
  if (nextBefore < min) {
    nextAfter -= min - nextBefore;
    nextBefore = min;
  }
  if (nextAfter < min) {
    nextBefore -= min - nextAfter;
    nextAfter = min;
  }
  const next = [...sizes];
  next[index] = Math.max(nextBefore, min);
  next[index + 1] = Math.max(nextAfter, min);
  return next;
}

/**
 * The pixel sizes after a key on the divider between `index` and `index + 1`:
 * the arrows along the axis move it by 10% of `total` (1% when `fine`), Home and
 * End push it to either limit. Null when the key does nothing (an off-axis
 * arrow, or a divider already at the limit).
 */
export function keySizes(
  sizes: readonly number[],
  index: number,
  key: string,
  options: {
    readonly orientation: SplitterOrientation;
    readonly total: number;
    readonly min: number;
    readonly fine: boolean;
    /** Per-panel limits; a divider beside a locked panel does nothing. */
    readonly limits?: readonly SplitterPanelLimit[];
  },
): number[] | null {
  const before = sizes[index];
  const after = sizes[index + 1];
  if (before === undefined || after === undefined || options.total <= 0) return null;
  const pair = before + after;
  const limits = options.limits;
  if (limits && (!limits[index] || !limits[index + 1] || isDividerInert(limits, index))) return null;
  const { lo, hi } = limits ? pairRange(limits, index, pair) : { lo: options.min, hi: pair - options.min };
  if (limits && lo > hi) return null;
  const horizontal = options.orientation === 'horizontal';
  const step = ((options.fine ? 1 : 10) / 100) * options.total;
  const delta: Record<string, number> = horizontal ? { ArrowRight: step, ArrowLeft: -step } : { ArrowDown: step, ArrowUp: -step };
  const nextBefore =
    key === 'Home' ? lo : key === 'End' ? hi : key in delta ? Math.min(Math.max(before + delta[key], lo), hi) : null;
  if (nextBefore === null || nextBefore === before) return null;
  const next = [...sizes];
  next[index] = nextBefore;
  next[index + 1] = pair - nextBefore;
  return next;
}

/**
 * Scale `sizes` proportionally to fill `available` (the splitter minus its
 * dividers). Null when there is nothing to do: no ratio to keep, a non-finite
 * space, or a change below 1px, which applying the sizes can itself cause, so
 * rescaling on it would chase the splitter's own writes. A negative space is 0.
 */
export function rescaleSizes(sizes: readonly number[], available: number): number[] | null {
  if (sizes.length === 0 || !Number.isFinite(available)) return null;
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (!(total > 0)) return null;
  const target = Math.max(0, available);
  if (Math.abs(target - total) < 1) return null;
  return sizes.map((size) => (size * target) / total);
}

/** The divider's value attributes: percent of `total`, the pair reading as text. */
export function dividerValues(sizes: readonly number[], index: number, total: number, min: number): SplitterBag | null {
  const before = sizes[index];
  const after = sizes[index + 1];
  if (before === undefined || after === undefined || total <= 0) return null;
  const pct = (px: number) => Math.round((px / total) * 100);
  return {
    'aria-valuenow': pct(before),
    'aria-valuemin': pct(min),
    'aria-valuemax': pct(before + after - min),
    'aria-valuetext': `${pct(before)}% / ${pct(after)}%`,
  };
}

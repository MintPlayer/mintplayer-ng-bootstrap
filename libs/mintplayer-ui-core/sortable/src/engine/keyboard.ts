import type { SortableOrientation } from './types';

/**
 * What a key does to a sortable item (#483 D3, Q2). Two ways in:
 * - **Alt chords**, from anything focused inside an item: Alt+Arrow one place along the list's axis,
 *   Alt+Home/End to either end, Alt+PageUp/PageDown to the end of the previous connected list or the
 *   start of the next one. Each one is a move at once.
 * - **Pick-up**, from a handle: Space picks the item up; the arrows, Home/End and PageUp/PageDown then
 *   move where it would land (past an end, into the neighbouring list), Enter or Space drops it,
 *   Escape puts it back and Tab abandons it. Only the drop is a move.
 */
export type SortableKeyIntent =
  | { readonly kind: 'step'; readonly delta: -1 | 1 }
  | { readonly kind: 'edge'; readonly edge: 'start' | 'end' }
  | { readonly kind: 'list'; readonly delta: -1 | 1 }
  | { readonly kind: 'pick' }
  | { readonly kind: 'drop' }
  | { readonly kind: 'cancel'; readonly keep: boolean };

export interface SortableKeyEvent {
  readonly key: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

function arrow(key: string, orientation: SortableOrientation, rtl: boolean): -1 | 1 | null {
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  if (orientation !== 'horizontal' && key === 'ArrowUp') return -1;
  if (orientation !== 'horizontal' && key === 'ArrowDown') return 1;
  if (orientation !== 'vertical' && key === back) return -1;
  if (orientation !== 'vertical' && key === forward) return 1;
  return null;
}

function travel(key: string, orientation: SortableOrientation, rtl: boolean): SortableKeyIntent | null {
  const delta = arrow(key, orientation, rtl);
  if (delta !== null) return { kind: 'step', delta };
  if (key === 'Home') return { kind: 'edge', edge: 'start' };
  if (key === 'End') return { kind: 'edge', edge: 'end' };
  if (key === 'PageUp') return { kind: 'list', delta: -1 };
  if (key === 'PageDown') return { kind: 'list', delta: 1 };
  return null;
}

/** The intent of `event`, or null when the engine leaves the key alone. */
export function sortableKey(
  event: SortableKeyEvent,
  orientation: SortableOrientation,
  options: { readonly rtl?: boolean; readonly picked: boolean; readonly onHandle: boolean },
): SortableKeyIntent | null {
  const rtl = options.rtl ?? false;
  if (event.ctrlKey || event.metaKey) return null;
  if (options.picked) {
    if (event.altKey) return null;
    if (event.key === 'Escape') return { kind: 'cancel', keep: false };
    if (event.key === 'Tab') return { kind: 'cancel', keep: true };
    if (event.key === 'Enter' || event.key === ' ') return { kind: 'drop' };
    return event.shiftKey ? null : travel(event.key, orientation, rtl);
  }
  if (event.altKey && !event.shiftKey) return travel(event.key, orientation, rtl);
  if (options.onHandle && event.key === ' ' && !event.altKey && !event.shiftKey) return { kind: 'pick' };
  return null;
}

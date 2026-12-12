import { describe, expect, it } from 'vitest';
import { sortableKey, type SortableKeyEvent } from './keyboard';

const key = (k: string, mods: Partial<SortableKeyEvent> = {}): SortableKeyEvent => ({ key: k, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });
const idle = { picked: false, onHandle: false };
const handle = { picked: false, onHandle: true };
const picked = { picked: true, onHandle: true };

/** #483 D3 and Q2. */
describe('sortableKey', () => {
  it('moves with Alt and the arrows along the axis only', () => {
    expect(sortableKey(key('ArrowDown', { altKey: true }), 'vertical', idle)).toEqual({ kind: 'step', delta: 1 });
    expect(sortableKey(key('ArrowUp', { altKey: true }), 'vertical', idle)).toEqual({ kind: 'step', delta: -1 });
    expect(sortableKey(key('ArrowRight', { altKey: true }), 'vertical', idle)).toBeNull();
    expect(sortableKey(key('ArrowRight', { altKey: true }), 'horizontal', idle)).toEqual({ kind: 'step', delta: 1 });
    expect(sortableKey(key('ArrowDown', { altKey: true }), 'horizontal', idle)).toBeNull();
    expect(sortableKey(key('ArrowDown', { altKey: true }), 'wrap', idle)).toEqual({ kind: 'step', delta: 1 });
  });

  it('mirrors the inline arrows right to left', () => {
    expect(sortableKey(key('ArrowLeft', { altKey: true }), 'horizontal', { ...idle, rtl: true })).toEqual({ kind: 'step', delta: 1 });
  });

  it('goes to the ends with Alt+Home/End and to the neighbouring list with Alt+PageUp/PageDown', () => {
    expect(sortableKey(key('Home', { altKey: true }), 'vertical', idle)).toEqual({ kind: 'edge', edge: 'start' });
    expect(sortableKey(key('End', { altKey: true }), 'vertical', idle)).toEqual({ kind: 'edge', edge: 'end' });
    expect(sortableKey(key('PageUp', { altKey: true }), 'vertical', idle)).toEqual({ kind: 'list', delta: -1 });
    expect(sortableKey(key('PageDown', { altKey: true }), 'vertical', idle)).toEqual({ kind: 'list', delta: 1 });
  });

  it('leaves plain arrows, Ctrl and Meta chords alone', () => {
    expect(sortableKey(key('ArrowDown'), 'vertical', idle)).toBeNull();
    expect(sortableKey(key('ArrowDown', { altKey: true, ctrlKey: true }), 'vertical', idle)).toBeNull();
    expect(sortableKey(key('ArrowDown', { altKey: true, metaKey: true }), 'vertical', idle)).toBeNull();
  });

  it('picks up with Space on a handle only', () => {
    expect(sortableKey(key(' '), 'vertical', handle)).toEqual({ kind: 'pick' });
    expect(sortableKey(key(' '), 'vertical', idle)).toBeNull();
  });

  it('while picked up: plain arrows travel, Enter and Space drop, Escape cancels, Tab abandons', () => {
    expect(sortableKey(key('ArrowDown'), 'vertical', picked)).toEqual({ kind: 'step', delta: 1 });
    expect(sortableKey(key('PageDown'), 'vertical', picked)).toEqual({ kind: 'list', delta: 1 });
    expect(sortableKey(key('Enter'), 'vertical', picked)).toEqual({ kind: 'drop' });
    expect(sortableKey(key(' '), 'vertical', picked)).toEqual({ kind: 'drop' });
    expect(sortableKey(key('Escape'), 'vertical', picked)).toEqual({ kind: 'cancel', keep: false });
    expect(sortableKey(key('Tab'), 'vertical', picked)).toEqual({ kind: 'cancel', keep: true });
  });
});

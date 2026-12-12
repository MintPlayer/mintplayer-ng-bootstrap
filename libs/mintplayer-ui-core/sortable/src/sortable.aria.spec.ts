import { describe, expect, it } from 'vitest';
import { hostCore } from '../../_conformance/host-core';
import { DEFAULT_SORTABLE_MESSAGES } from './engine';
import { sortableCore, sortableListCore, type SortableInputs, type SortableListInputs } from './sortable.core';

const COMMON = { connect: null, orientation: 'vertical', disabled: false, messages: null, itemLabel: null, canDrop: null, confirmDrop: null } as const;

const list = (hydrated: boolean, o: Partial<SortableListInputs> = {}) =>
  hostCore(sortableListCore, { ...COMMON, items: ['Apple', 'Banana'], trackBy: null, list: null, ...o } as SortableListInputs, { hydrated }).props().view;

const container = (hydrated: boolean, o: Partial<SortableInputs> = {}) =>
  hostCore(sortableCore, { ...COMMON, list: ['Apple'], ...o } as SortableInputs, { hydrated }).props() as Record<string, unknown>;

describe('sortable-list ARIA', () => {
  it('is a list, on the server too', () => {
    expect(list(false).list['role']).toBe('list');
    expect(list(true).list['role']).toBe('list');
    expect(container(false)['role']).toBe('list');
  });

  it('gives every item a named handle, described by the instructions', () => {
    const view = list(true);
    expect(view.rows.map((row) => row.handle?.['aria-label'])).toEqual(['Move Apple', 'Move Banana']);
    expect(view.rows.every((row) => row.handle?.['type'] === 'button' && row.handle['aria-describedby'] === view.help?.['id'])).toBe(true);
    expect(view.helpText).toBe(DEFAULT_SORTABLE_MESSAGES.instructions);
  });

  it('keeps the instructions one node: a closed popover, never a live region (Q18)', () => {
    const help = list(true).help;
    expect(help?.['popover']).toBe('manual');
    expect(help?.['role']).toBeUndefined();
    expect(help?.['aria-live']).toBeUndefined();
    expect(help?.['aria-hidden']).toBeUndefined();
  });

  it('renders no handle and no instructions before hydration (Tier 2)', () => {
    const view = list(false);
    expect(view.rows.map((row) => row.handle)).toEqual([null, null]);
    expect(view.help).toBeNull();
  });

  it('says when it is disabled, and offers no handle then', () => {
    const view = list(true, { disabled: true });
    expect(view.list['aria-disabled']).toBe('true');
    expect(view.rows.map((row) => row.handle)).toEqual([null, null]);
    expect(view.help).toBeNull();
    expect(list(true).list['aria-disabled']).toBeNull();
    expect(container(true, { disabled: true })['aria-disabled']).toBe('true');
  });

  it('takes every name from the messages and itemLabel', () => {
    const view = list(true, { itemLabel: (item) => `Fruit ${String(item)}`, messages: { handle: (item) => `Verplaats ${item}`, instructions: 'Druk op Alt' } });
    expect(view.rows[0].handle?.['aria-label']).toBe('Verplaats Fruit Apple');
    expect(view.helpText).toBe('Druk op Alt');
  });
});

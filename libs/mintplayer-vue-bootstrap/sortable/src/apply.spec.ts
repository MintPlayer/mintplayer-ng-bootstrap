import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { applySortableMove, BsSortableList, type SortableMove } from './index';

interface Task {
  readonly title: string;
}
interface Lane {
  readonly name: string;
  readonly tasks: readonly Task[];
}

/**
 * The lists of an app live in a plain `ref`, whose value is a reactive proxy, while a move names the
 * arrays the component works with, which are raw. `applySortableMove` has to match the two: without
 * that every move was silently dropped (#484, found by the e2e).
 */
describe('applySortableMove with a plain ref', () => {
  it('applies the move a BsSortableList reports', async () => {
    const fruits = ref<readonly string[]>(['Apple', 'Banana', 'Cherry']);
    const App = defineComponent({
      render: () => h(BsSortableList, { items: fruits.value, onMove: (move: SortableMove) => (fruits.value = applySortableMove(fruits.value, move)) }),
    });
    const wrapper = mount(App, { attachTo: document.body });
    await nextTick();
    const handle = wrapper.find<HTMLElement>('[data-sortable-handle]').element;
    handle.focus();
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true, cancelable: true }));
    await nextTick();
    expect(fruits.value).toEqual(['Banana', 'Apple', 'Cherry']);
    wrapper.unmount();
  });

  it('moves an object between two nested lists, and again after the first move', () => {
    const lanes = ref<readonly Lane[]>([
      { name: 'Backlog', tasks: [{ title: 'Dark mode' }, { title: 'Export' }] },
      { name: 'Done', tasks: [{ title: 'Docs' }] },
      { name: 'Later', tasks: [] },
    ]);
    const move = (from: number, index: number, to: number, at: number) => {
      // As the component reports it: the raw arrays it was given, or a directive's value as it is.
      const change = { item: lanes.value[from].tasks[index], from: { list: lanes.value[from].tasks, index }, to: { list: lanes.value[to].tasks, index: at } };
      lanes.value = lanes.value.map((lane) => {
        const tasks = applySortableMove(lane.tasks, change);
        return tasks === lane.tasks ? lane : { ...lane, tasks };
      });
    };
    const titles = () => lanes.value.map((lane) => lane.tasks.map((task) => task.title));
    const later = lanes.value[2];
    move(0, 0, 1, 0);
    expect(titles()).toEqual([['Export'], ['Dark mode', 'Docs'], []]);
    // A list the move does not name comes back as it is, so nothing redraws there.
    expect(lanes.value[2]).toBe(later);
    move(1, 0, 2, 0);
    expect(titles()).toEqual([['Export'], ['Docs'], ['Dark mode']]);
  });

  it('returns the list itself for a move that does not concern it', () => {
    const list = ref<readonly Task[]>([{ title: 'Docs' }]);
    const move: SortableMove = { item: 'x', from: { list: ['x'], index: 0 }, to: { list: [], index: 0 } };
    expect(applySortableMove(list.value, move)).toBe(list.value);
  });
});

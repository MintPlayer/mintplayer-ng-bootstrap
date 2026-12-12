<script setup lang="ts">
import { ref } from 'vue';
import { BsCodeSnippet } from '@mintplayer/vue-bootstrap/code-snippet';
import {
  applySortableMove,
  BsSortableList,
  vBsSortable,
  vBsSortableHandle,
  vBsSortableItem,
  type SortableMove,
} from '@mintplayer/vue-bootstrap/sortable';

interface Task {
  readonly title: string;
}

interface Lane {
  readonly name: string;
  readonly tasks: readonly Task[];
}

const fruits = ref<readonly string[]>(['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry']);
const todo = ref<readonly Task[]>([{ title: 'Write the spec' }, { title: 'Review the PRD' }, { title: 'Book the room' }]);
const done = ref<readonly Task[]>([{ title: 'Pick a name' }]);
const lanes = ref<readonly Lane[]>([
  { name: 'Backlog', tasks: [{ title: 'Dark mode' }, { title: 'Export to CSV' }] },
  { name: 'Doing', tasks: [{ title: 'Sortable list' }] },
  { name: 'Done', tasks: [{ title: 'Dock helpers' }, { title: 'Overflow core' }] },
]);
const lastMove = ref<string | null>(null);

function report(move: SortableMove): void {
  const item = move.item as string | Task | Lane;
  const name = typeof item === 'string' ? item : 'title' in item ? item.title : item.name;
  lastMove.value = `${name}: ${move.from.index + 1} → ${move.to.index + 1}${move.from.list === move.to.list ? '' : ', to another list'}`;
}

function moveFruit(move: SortableMove): void {
  fruits.value = applySortableMove(fruits.value, move);
  report(move);
}

/** Both lists get the move: each takes its own half (the one it left, the one it joined). */
function moveTask(move: SortableMove): void {
  todo.value = applySortableMove(todo.value, move);
  done.value = applySortableMove(done.value, move);
  report(move);
}

/** The directive's `move` is a DOM event that bubbles: `.self` keeps the lanes' own moves apart. */
function moveLane(event: Event): void {
  const move = (event as CustomEvent<SortableMove>).detail;
  lanes.value = applySortableMove(lanes.value, move);
  report(move);
}

function moveCard(move: SortableMove): void {
  lanes.value = lanes.value.map((lane) => {
    const tasks = applySortableMove(lane.tasks, move);
    return tasks === lane.tasks ? lane : { ...lane, tasks };
  });
  report(move);
}

const LIST_SOURCE = `<BsSortableList aria-label="Fruit" :items="fruits" @move="(move) => (fruits = applySortableMove(fruits, move))">
  <template #itemTemplate="{ item }"><span>{{ item }}</span></template>
</BsSortableList>`;

const CONNECTED_SOURCE = `<!-- Lists with the same connect key exchange items. Give both the move. -->
<BsSortableList aria-label="To do" connect="tasks" :items="todo" @move="moveTask" />
<BsSortableList aria-label="Done" connect="tasks" :items="done" @move="moveTask" />`;

const DIRECTIVE_SOURCE = `<!-- Your own markup: the container, its items and (for the keyboard) a handle. -->
<div v-bs-sortable="{ list: lanes, orientation: 'horizontal' }" aria-label="Lanes" @move.self="moveLane">
  <section v-for="lane in lanes" :key="lane.name" v-bs-sortable-item="{ item: lane }">
    <button type="button" v-bs-sortable-handle :aria-label="'Move lane ' + lane.name">⠿</button>
    <BsSortableList connect="cards" :items="lane.tasks" :aria-label="lane.name" @move="moveCard" />
  </section>
</div>`;
</script>

<template>
  <div class="demo-page">
    <h1>Sortable</h1>
    <p class="text-body-secondary">
      Lists the user reorders by dragging (a mouse after 4px, a finger after a 600 ms hold), by keyboard, or by picking an
      item up. Connected lists exchange items. The list reports each move; your data stays yours.
    </p>

    <details class="mb-3" open>
      <summary>Keyboard</summary>
      <ul class="mb-0">
        <li><kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd> (<kbd>←</kbd> / <kbd>→</kbd> in a row) moves the focused item one place.</li>
        <li><kbd>Alt</kbd>+<kbd>Home</kbd> / <kbd>End</kbd> moves it to either end; <kbd>Alt</kbd>+<kbd>Page Up</kbd> / <kbd>Page Down</kbd> to the previous or next connected list.</li>
        <li><kbd>Space</kbd> on a handle picks the item up: the arrows show where it will land, <kbd>Enter</kbd> or <kbd>Space</kbd> drops it, <kbd>Escape</kbd> puts it back.</li>
        <li>While the keyboard is on an item, these keys show below the list; <kbd>Escape</kbd> hides them.</li>
      </ul>
    </details>

    <p class="small" data-testid="last-move">Last move: {{ lastMove ?? 'none' }}</p>

    <section>
      <h2>One list</h2>
      <BsSortableList aria-label="Fruit" data-testid="fruit" :items="fruits" @move="moveFruit">
        <template #itemTemplate="{ item }"><span>{{ item }}</span></template>
      </BsSortableList>
      <BsCodeSnippet :code="LIST_SOURCE" language="html" />
    </section>

    <section>
      <h2>Two connected lists</h2>
      <div class="sortable-demo__columns">
        <BsSortableList aria-label="To do" data-testid="todo" connect="tasks" :items="todo" @move="moveTask" />
        <BsSortableList aria-label="Done" data-testid="done" connect="tasks" :items="done" @move="moveTask" />
      </div>
      <BsCodeSnippet :code="CONNECTED_SOURCE" language="html" />
    </section>

    <section>
      <h2>Two levels, your own markup</h2>
      <p>Lanes move by their handle; cards move inside a lane and between lanes.</p>
      <div
        v-bs-sortable="{ list: lanes, orientation: 'horizontal' }"
        class="sortable-demo__lanes"
        data-testid="lanes"
        aria-label="Lanes"
        @move.self="moveLane"
      >
        <section v-for="lane in lanes" :key="lane.name" v-bs-sortable-item="{ item: lane }" class="sortable-demo__lane">
          <header class="sortable-demo__lane-header">
            <button v-bs-sortable-handle type="button" class="btn btn-sm btn-link" :aria-label="'Move lane ' + lane.name">⠿</button>
            <span>{{ lane.name }}</span>
          </header>
          <BsSortableList connect="cards" :items="lane.tasks" :aria-label="lane.name" @move="moveCard" />
        </section>
      </div>
      <BsCodeSnippet :code="DIRECTIVE_SOURCE" language="html" />
    </section>
  </div>
</template>

<style scoped>
.sortable-demo__columns,
.sortable-demo__lanes {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 1rem;
}

.sortable-demo__columns > *,
.sortable-demo__lane {
  flex: 1 1 12rem;
  min-width: 12rem;
  padding: 0.5rem;
  border: 1px solid var(--bs-border-color);
  border-radius: var(--bs-border-radius);
}

.sortable-demo__lane-header {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-weight: 600;
}
</style>

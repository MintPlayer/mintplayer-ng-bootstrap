import { useState } from 'react';
import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
import {
  applySortableMove,
  BsSortableList,
  useBsSortable,
  useBsSortableHandle,
  useBsSortableItem,
  type SortableMove,
} from '@mintplayer/react-bootstrap/sortable';
import './SortablePage.css';

interface Task {
  readonly title: string;
}

interface Lane {
  readonly name: string;
  readonly tasks: readonly Task[];
}

const LIST_SOURCE = `const [fruits, setFruits] = useState(['Apple', 'Banana', 'Cherry']);

<BsSortableList aria-label="Fruit" items={fruits}
  onMove={(move) => setFruits((list) => applySortableMove(list, move))}
  itemTemplate={({ item }) => <span>{item}</span>} />`;

const CONNECTED_SOURCE = `// Lists with the same connect key exchange items. Give both the move.
const onMove = (move: SortableMove) => {
  setTodo((list) => applySortableMove(list, move));
  setDone((list) => applySortableMove(list, move));
};

<BsSortableList aria-label="To do" connect="tasks" items={todo} onMove={onMove} />
<BsSortableList aria-label="Done" connect="tasks" items={done} onMove={onMove} />`;

const HOOKS_SOURCE = `// Your own markup: the container, its items and (for the keyboard) a handle.
function Lanes({ lanes, onMove }) {
  return <div {...useBsSortable({ list: lanes, orientation: 'horizontal', onMove })} aria-label="Lanes">
    {lanes.map((lane) => <LaneCard key={lane.name} lane={lane} />)}
  </div>;
}
function LaneCard({ lane }) {
  return <section {...useBsSortableItem({ item: lane })}>
    <button type="button" {...useBsSortableHandle()} aria-label={'Move lane ' + lane.name}>⠿</button>
    <BsSortableList connect="cards" items={lane.tasks} aria-label={lane.name} onMove={onCardMove} />
  </section>;
}`;

const OPTIONS_SOURCE = `// At most three tasks in progress; reordering inside the list is always fine.
<BsSortableList aria-label="Doing" connect="tasks" items={doing} onMove={onMove}
  canDrop={(item, from, to) => from.list === to.list || doing.length < 3} />

// Ask the server once, at the drop: the item stays busy until it answers.
<BsSortableList aria-label="Done" connect="tasks" items={done} onMove={onMove}
  confirmDrop={async (move) => (await fetch('/api/tasks/finish', { method: 'POST', body: JSON.stringify(move.item) })).ok} />`;

function describe(move: SortableMove): string {
  const item = move.item as string | Task | Lane;
  const name = typeof item === 'string' ? item : 'title' in item ? item.title : item.name;
  return `${name}: ${move.from.index + 1} → ${move.to.index + 1}${move.from.list === move.to.list ? '' : ', to another list'}`;
}

function LaneCard({ lane, onCardMove }: { lane: Lane; onCardMove: (move: SortableMove) => void }) {
  const item = useBsSortableItem({ item: lane });
  const handle = useBsSortableHandle();
  return (
    <section className="sortable-demo__lane" {...item}>
      <header className="sortable-demo__lane-header">
        <button type="button" className="btn btn-sm btn-link" {...handle} aria-label={`Move lane ${lane.name}`}>
          ⠿
        </button>
        <span>{lane.name}</span>
      </header>
      <BsSortableList connect="cards" items={lane.tasks} aria-label={lane.name} onMove={onCardMove} />
    </section>
  );
}

function Lanes({ lanes, onMove, onCardMove }: { lanes: readonly Lane[]; onMove: (move: SortableMove) => void; onCardMove: (move: SortableMove) => void }) {
  const sortable = useBsSortable({ list: lanes, orientation: 'horizontal', onMove });
  return (
    <div className="sortable-demo__lanes" data-testid="lanes" aria-label="Lanes" {...sortable}>
      {lanes.map((lane) => (
        <LaneCard key={lane.name} lane={lane} onCardMove={onCardMove} />
      ))}
    </div>
  );
}

export function SortablePage() {
  const [fruits, setFruits] = useState<readonly string[]>(['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry']);
  const [todo, setTodo] = useState<readonly Task[]>([{ title: 'Write the spec' }, { title: 'Review the PRD' }, { title: 'Book the room' }]);
  const [done, setDone] = useState<readonly Task[]>([{ title: 'Pick a name' }]);
  const [lanes, setLanes] = useState<readonly Lane[]>([
    { name: 'Backlog', tasks: [{ title: 'Dark mode' }, { title: 'Export to CSV' }] },
    { name: 'Doing', tasks: [{ title: 'Sortable list' }] },
    { name: 'Done', tasks: [{ title: 'Dock helpers' }, { title: 'Overflow core' }] },
  ]);
  const [lastMove, setLastMove] = useState<string | null>(null);

  const moveTask = (move: SortableMove) => {
    setTodo((list) => applySortableMove(list, move));
    setDone((list) => applySortableMove(list, move));
    setLastMove(describe(move));
  };
  const moveCard = (move: SortableMove) => {
    setLanes((all) =>
      all.map((lane) => {
        const tasks = applySortableMove(lane.tasks, move);
        return tasks === lane.tasks ? lane : { ...lane, tasks };
      }),
    );
    setLastMove(describe(move));
  };

  return (
    <div className="demo-page">
      <h1>Sortable</h1>
      <p className="text-body-secondary">
        Lists the user reorders by dragging (a mouse after 4px, a finger after a 600 ms hold), by keyboard, or by picking
        an item up. Connected lists exchange items. The list reports each move; your data stays yours.
      </p>

      <details className="mb-3" open>
        <summary>Keyboard</summary>
        <ul className="mb-0">
          <li><kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd> (<kbd>←</kbd> / <kbd>→</kbd> in a row) moves the focused item one place.</li>
          <li><kbd>Alt</kbd>+<kbd>Home</kbd> / <kbd>End</kbd> moves it to either end; <kbd>Alt</kbd>+<kbd>Page Up</kbd> / <kbd>Page Down</kbd> to the previous or next connected list.</li>
          <li><kbd>Space</kbd> on a handle picks the item up: the arrows show where it will land, <kbd>Enter</kbd> or <kbd>Space</kbd> drops it, <kbd>Escape</kbd> puts it back.</li>
          <li>When the item cannot move any further, the list still keeps these keys and announces its position. An arrow across the list is the browser's: <kbd>Alt</kbd>+<kbd>←</kbd> goes back a page in a vertical list.</li>
          <li>While the keyboard is on an item, these keys show below the list; <kbd>Escape</kbd> hides them.</li>
        </ul>
      </details>

      <p className="small" data-testid="last-move">Last move: {lastMove ?? 'none'}</p>

      <section>
        <h2>One list</h2>
        <BsSortableList
          aria-label="Fruit"
          data-testid="fruit"
          items={fruits}
          onMove={(move) => {
            setFruits((list) => applySortableMove(list, move));
            setLastMove(describe(move));
          }}
          itemTemplate={({ item }) => <span>{item as string}</span>}
        />
        <BsCodeSnippet language="tsx" code={LIST_SOURCE} />
      </section>

      <section>
        <h2>Two connected lists</h2>
        <div className="sortable-demo__columns">
          <BsSortableList aria-label="To do" data-testid="todo" connect="tasks" items={todo} onMove={moveTask} />
          <BsSortableList aria-label="Done" data-testid="done" connect="tasks" items={done} onMove={moveTask} />
        </div>
        <BsCodeSnippet language="tsx" code={CONNECTED_SOURCE} />
      </section>

      <section>
        <h2>Two levels, your own markup</h2>
        <p>Lanes move by their handle; cards move inside a lane and between lanes.</p>
        <Lanes
          lanes={lanes}
          onMove={(move) => {
            setLanes((all) => applySortableMove(all, move));
            setLastMove(describe(move));
          }}
          onCardMove={moveCard}
        />
        <BsCodeSnippet language="tsx" code={HOOKS_SOURCE} />
      </section>

      <section>
        <h2>Refusing a move, and other options</h2>
        <ul>
          <li><code>canDrop</code> is asked while an item hovers over a place, and for each keyboard step: the item cannot land where it returns <code>false</code>. The list the item would land in answers.</li>
          <li><code>confirmDrop</code> is asked once, at the drop. It may return a promise: the item stays busy until it settles, and <code>false</code> puts it back.</li>
          <li><code>trackBy</code> gives each item a key. Without one, items are matched by object identity, so set it when every fetch builds new objects.</li>
          <li><code>disabled</code> stops dragging and moving by keyboard.</li>
          <li><code>itemLabel</code> names an item in announcements, and <code>messages</code> replaces the English texts: the key hint, the handle's name and every announcement.</li>
        </ul>
        <BsCodeSnippet language="tsx" code={OPTIONS_SOURCE} />
      </section>
    </div>
  );
}

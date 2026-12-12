import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { BsCodeSnippetComponent } from '@mintplayer/ng-bootstrap/code-snippet';
import {
  applySortableMove,
  BsSortableDirective,
  BsSortableHandleDirective,
  BsSortableItemDirective,
  BsSortableListComponent,
  BsSortableListItemTemplateDirective,
  type SortableMove,
} from '@mintplayer/ng-bootstrap/sortable';
import { dedent } from 'ts-dedent';

interface Task {
  readonly title: string;
}

interface Lane {
  readonly name: string;
  readonly tasks: readonly Task[];
}

@Component({
  selector: 'demo-sortable',
  templateUrl: './sortable.component.html',
  styleUrls: ['./sortable.component.scss'],
  imports: [
    BsCodeSnippetComponent,
    BsSortableDirective,
    BsSortableHandleDirective,
    BsSortableItemDirective,
    BsSortableListComponent,
    BsSortableListItemTemplateDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortableComponent {
  readonly fruits = signal<readonly string[]>(['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry']);

  readonly todo = signal<readonly Task[]>([{ title: 'Write the spec' }, { title: 'Review the PRD' }, { title: 'Book the room' }]);
  readonly done = signal<readonly Task[]>([{ title: 'Pick a name' }]);

  readonly lanes = signal<readonly Lane[]>([
    { name: 'Backlog', tasks: [{ title: 'Dark mode' }, { title: 'Export to CSV' }] },
    { name: 'Doing', tasks: [{ title: 'Sortable list' }] },
    { name: 'Done', tasks: [{ title: 'Dock helpers' }, { title: 'Overflow core' }] },
  ]);

  readonly lastMove = signal<string | null>(null);

  /** Both lists get the move: each takes its own half (the one it left, the one it joined). */
  moveTask(move: SortableMove): void {
    this.todo.update((list) => applySortableMove(list, move));
    this.done.update((list) => applySortableMove(list, move));
    this.report(move);
  }

  moveFruit(move: SortableMove): void {
    this.fruits.update((list) => applySortableMove(list, move));
    this.report(move);
  }

  moveLane(move: SortableMove): void {
    this.lanes.update((lanes) => applySortableMove(lanes, move));
    this.report(move);
  }

  /** A card moved between lanes: every lane whose list the move names gets a new one. */
  moveCard(move: SortableMove): void {
    this.lanes.update((lanes) =>
      lanes.map((lane) => {
        const tasks = applySortableMove(lane.tasks, move);
        return tasks === lane.tasks ? lane : { ...lane, tasks };
      }),
    );
    this.report(move);
  }

  private report(move: SortableMove): void {
    const item = move.item as string | Task | Lane;
    const name = typeof item === 'string' ? item : 'title' in item ? item.title : item.name;
    this.lastMove.set(`${name}: ${move.from.index + 1} → ${move.to.index + 1}${move.from.list === move.to.list ? '' : ', to another list'}`);
  }

  protected readonly snippetListHtml = dedent`
    <!-- The list reports each move; apply it to your array. -->
    <bs-sortable-list aria-label="Fruit" [items]="fruits()" (move)="fruits.set(applySortableMove(fruits(), $event))">
      <span *bsSortableListItemTemplate="let fruit">{{ fruit }}</span>
    </bs-sortable-list>
  `;

  protected readonly snippetConnectedHtml = dedent`
    <!-- Lists with the same connect key exchange items. Give both the move. -->
    <bs-sortable-list aria-label="To do" connect="tasks" [items]="todo()" (move)="moveTask($event)" />
    <bs-sortable-list aria-label="Done" connect="tasks" [items]="done()" (move)="moveTask($event)" />
  `;

  protected readonly snippetConnectedTs = dedent`
    import { applySortableMove, type SortableMove } from '@mintplayer/ng-bootstrap/sortable';

    // Each list takes its own half: the one the item left, and the one it joined.
    moveTask(move: SortableMove): void {
      this.todo.update((list) => applySortableMove(list, move));
      this.done.update((list) => applySortableMove(list, move));
    }
  `;

  protected readonly snippetOptionsHtml = dedent`
    <bs-sortable-list aria-label="Doing" connect="tasks" [items]="doing()" [canDrop]="hasRoom" (move)="moveTask($event)" />
    <bs-sortable-list aria-label="Done" connect="tasks" [items]="done()" [confirmDrop]="mayFinish" (move)="moveTask($event)" />
  `;

  protected readonly snippetOptionsTs = dedent`
    // At most three tasks in progress; reordering inside the list is always fine.
    readonly hasRoom = (item: unknown, from: SortablePosition, to: SortablePosition) =>
      from.list === to.list || this.doing().length < 3;

    // Ask the server once, at the drop.
    readonly mayFinish = (move: SortableMove) =>
      firstValueFrom(this.http.post<boolean>('/api/tasks/finish', move.item));
  `;

  protected readonly snippetDirectiveHtml = dedent`
    <!-- Your own markup: the container, its items and (for the keyboard) a handle. -->
    <div [bsSortable]="lanes()" orientation="horizontal" aria-label="Lanes" (move)="moveLane($event)">
      @for (lane of lanes(); track lane) {
        <section [bsSortableItem]="lane">
          <button type="button" bsSortableHandle [attr.aria-label]="'Move lane ' + lane.name">⠿</button>
          <bs-sortable-list connect="cards" [items]="lane.tasks" [attr.aria-label]="lane.name" (move)="moveCard($event)" />
        </section>
      }
    </div>
  `;
}

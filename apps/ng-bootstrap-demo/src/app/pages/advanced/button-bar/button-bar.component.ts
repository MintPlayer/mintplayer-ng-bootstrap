import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import {
  applyButtonBarChange,
  BsButtonBarComponent,
  BsButtonBarIconTemplateDirective,
  type ButtonBarChange,
  type ButtonBarClick,
  type ButtonBarCommand,
  type ButtonBarGroup,
  type ButtonBarMode,
} from '@mintplayer/ng-bootstrap/button-bar';
import { BsCodeSnippetComponent } from '@mintplayer/ng-bootstrap/code-snippet';
import { BsResizableComponent } from '@mintplayer/ng-bootstrap/resizable';
import { dedent } from 'ts-dedent';

/** Every command a bar may show: the catalog "Add command" lists, by category. */
const COMMANDS: ButtonBarCommand[] = [
  { id: 'new', label: 'New', icon: '🗋', category: 'File' },
  { id: 'open', label: 'Open', icon: '📂', category: 'File' },
  { id: 'save', label: 'Save', icon: '💾', category: 'File' },
  { id: 'print', label: 'Print', icon: '🖶', category: 'File' },
  { id: 'undo', label: 'Undo', icon: '↶', category: 'Edit' },
  { id: 'redo', label: 'Redo', icon: '↷', category: 'Edit' },
  { id: 'cut', label: 'Cut', icon: '✂', category: 'Edit' },
  { id: 'copy', label: 'Copy', icon: '⎘', category: 'Edit' },
  { id: 'paste', label: 'Paste', icon: '📋', category: 'Edit' },
  { id: 'find', label: 'Find', icon: '🔍', category: 'Edit' },
  { id: 'bold', label: 'Bold', icon: '𝐁', category: 'Format' },
  { id: 'italic', label: 'Italic', icon: '𝐼', category: 'Format' },
  { id: 'underline', label: 'Underline', icon: 'U̲', category: 'Format' },
  { id: 'comment', label: 'Comment', icon: '💬', category: 'Review' },
];

const STANDARD: ButtonBarGroup[] = [
  { label: 'File', buttons: [{ command: 'new' }, { command: 'open' }, { command: 'save', priority: 1 }] },
  { label: 'Edit', buttons: [{ command: 'undo', priority: 2 }, { command: 'redo', priority: 3 }, { command: 'cut' }, { command: 'copy' }, { command: 'paste' }] },
  { label: 'Format', buttons: [{ command: 'bold', priority: 4 }, { command: 'italic' }, { command: 'underline' }] },
];

const REVIEW: ButtonBarGroup[] = [{ label: 'Review', buttons: [{ command: 'comment' }, { command: 'find' }] }];

@Component({
  selector: 'demo-button-bar',
  templateUrl: './button-bar.component.html',
  styleUrls: ['./button-bar.component.scss'],
  imports: [BsButtonBarComponent, BsButtonBarIconTemplateDirective, BsCodeSnippetComponent, BsResizableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonBarComponent {
  /** Toggles are commands with `pressed` set: the app owns the state and the bar shows it. */
  readonly formatting = signal({ bold: true, italic: false, underline: false });
  readonly commands = computed<readonly ButtonBarCommand[]>(() => {
    const f = this.formatting();
    return COMMANDS.map((c) =>
      c.id === 'bold' || c.id === 'italic' || c.id === 'underline' ? { ...c, pressed: f[c.id] } : c.id === 'print' ? { ...c, disabled: true } : c,
    );
  });

  readonly standard = signal<readonly ButtonBarGroup[]>(STANDARD);
  readonly review = signal<readonly ButtonBarGroup[]>(REVIEW);
  /** Does either bar differ from its preset? Reset asks first only then. */
  readonly changed = computed(() => this.standard() !== STANDARD || this.review() !== REVIEW);
  readonly mode = signal<ButtonBarMode>('use');
  readonly lastCommand = signal<string | null>(null);

  run(click: ButtonBarClick): void {
    this.lastCommand.set(click.command.label);
    const id = click.command.id;
    if (id === 'bold' || id === 'italic' || id === 'underline') this.formatting.update((f) => ({ ...f, [id]: !f[id] }));
  }

  /** One change, given to every bar that shares the connect key: each applies its own half. */
  customize(change: ButtonBarChange): void {
    if (change.type === 'reset') {
      this.standard.set(STANDARD);
      this.review.set(REVIEW);
      return;
    }
    this.standard.update((groups) => applyButtonBarChange(groups, change));
    this.review.update((groups) => applyButtonBarChange(groups, change));
  }

  protected readonly snippetHtml = dedent`
    <bs-button-bar aria-label="Standard" connect="editor" [commands]="commands()" [groups]="standard()" [(mode)]="mode"
                   [changed]="changed()" (buttonClick)="run($event)" (customizeChange)="customize($event)">
      <span *bsButtonBarIconTemplate="let command">{{ command.icon }}</span>
    </bs-button-bar>
  `;

  protected readonly snippetTs = dedent`
    import { applyButtonBarChange, type ButtonBarChange, type ButtonBarCommand, type ButtonBarGroup } from '@mintplayer/ng-bootstrap/button-bar';

    // The catalog: every command, with its label (the accessible name), icon and category.
    readonly commands: ButtonBarCommand[] = [
      { id: 'save', label: 'Save', icon: '💾', category: 'File' },
      { id: 'bold', label: 'Bold', icon: '𝐁', category: 'Format', pressed: true },  // a toggle
    ];
    // The groups: placements of commands. A lower priority stays visible longer.
    readonly standard = signal<readonly ButtonBarGroup[]>([{ label: 'File', buttons: [{ command: 'save', priority: 1 }] }]);
    readonly changed = computed(() => this.standard() !== PRESET);  // Reset asks first only then

    customize(change: ButtonBarChange): void {
      if (change.type === 'reset') this.standard.set(PRESET);
      else this.standard.update((groups) => applyButtonBarChange(groups, change));
    }
  `;
}

import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import {
  applyButtonBarChange,
  BsButtonBarComponent,
  BsButtonBarIconTemplateDirective,
  type ButtonBarButton,
  type ButtonBarChange,
  type ButtonBarClick,
  type ButtonBarCommand,
  type ButtonBarFold,
  type ButtonBarGroup,
  type ButtonBarMode,
} from '@mintplayer/ng-bootstrap/button-bar';
import { BsCodeSnippetComponent } from '@mintplayer/ng-bootstrap/code-snippet';
import { BsDockManagerComponent, BsDockManagerPaneDirective, type DockLayoutInput, type DockPanesOptions } from '@mintplayer/ng-bootstrap/dock';
import { BsResizableComponent } from '@mintplayer/ng-bootstrap/resizable';
import { dedent } from 'ts-dedent';

/** Every command a bar may show: the catalog "Add command" lists, by category. */
const COMMANDS: ButtonBarCommand[] = [
  { id: 'new', label: 'New', icon: '🗋', category: 'File' },
  { id: 'open', label: 'Open', icon: '📂', category: 'File' },
  { id: 'save', label: 'Save', icon: '💾', category: 'File', title: 'Save (Ctrl+S)' },
  { id: 'print', label: 'Print', icon: '🖶', category: 'File' },
  { id: 'undo', label: 'Undo', icon: '↶', category: 'Edit', title: 'Undo (Ctrl+Z)' },
  { id: 'redo', label: 'Redo', icon: '↷', category: 'Edit', title: 'Redo (Ctrl+Y)' },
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

/** A tool window: one group of sixteen icon-only buttons, with tooltips that name the shortcut. */
const TOOLS: ButtonBarCommand[] = [
  { id: 'select', label: 'Select', icon: '⬚', title: 'Select (Esc)' },
  { id: 'line', label: 'Line', icon: '╱', title: 'Line (L)' },
  { id: 'polyline', label: 'Polyline', icon: '⌇', title: 'Polyline (P)' },
  { id: 'rectangle', label: 'Rectangle', icon: '▭', title: 'Rectangle (R)' },
  { id: 'circle', label: 'Circle', icon: '◯', title: 'Circle (C)' },
  { id: 'arc', label: 'Arc', icon: '◠' },
  { id: 'spline', label: 'Spline', icon: '∿' },
  { id: 'point', label: 'Point', icon: '•' },
  { id: 'text', label: 'Text', icon: 'T', title: 'Text (T)' },
  { id: 'dimension', label: 'Dimension', icon: '↔' },
  { id: 'hatch', label: 'Hatch', icon: '▨' },
  { id: 'move', label: 'Move', icon: '✥', title: 'Move (M)' },
  { id: 'rotate', label: 'Rotate', icon: '⟳' },
  { id: 'mirror', label: 'Mirror', icon: '⇋' },
  { id: 'scale', label: 'Scale', icon: '⤢' },
  { id: 'trim', label: 'Trim', icon: '✂' },
];
const TOOL_WINDOW: ButtonBarGroup[] = [{ label: 'Drawing', buttons: TOOLS.map((tool) => ({ command: tool.id })) }];

/** A tool window with several groups, stacked. */
const MODIFY: ButtonBarCommand[] = [
  { id: 'copy', label: 'Copy', icon: '⎘' },
  { id: 'offset', label: 'Offset', icon: '⫽' },
  { id: 'array', label: 'Array', icon: '⠿' },
  { id: 'stretch', label: 'Stretch', icon: '⇔' },
  { id: 'extend', label: 'Extend', icon: '⇥' },
  { id: 'fillet', label: 'Fillet', icon: '⌒' },
  { id: 'chamfer', label: 'Chamfer', icon: '◺' },
  { id: 'break', label: 'Break', icon: '⌿' },
  { id: 'join', label: 'Join', icon: '⋈' },
  { id: 'explode', label: 'Explode', icon: '✳' },
  { id: 'erase', label: 'Erase', icon: '⌫', title: 'Erase (Delete)' },
];
const VIEW: ButtonBarCommand[] = [
  { id: 'zoom-in', label: 'Zoom in', icon: '⊕', title: 'Zoom in (+)' },
  { id: 'zoom-out', label: 'Zoom out', icon: '⊖', title: 'Zoom out (-)' },
  { id: 'zoom-fit', label: 'Zoom to fit', icon: '⛶' },
  { id: 'pan', label: 'Pan', icon: '✢' },
];
const STACKED_TOOLS = [...MODIFY, ...TOOLS, ...VIEW];
const STACKED_WINDOW: ButtonBarGroup[] = [
  { label: 'Modify', buttons: MODIFY.map((tool) => ({ command: tool.id })) },
  ...TOOL_WINDOW,
  { label: 'View', buttons: VIEW.map((tool) => ({ command: tool.id })) },
];

/** A tool window with fewer buttons (flyouts) and groups that fold under their names. */
const flyout = (...commands: string[]): ButtonBarButton => ({ command: commands[0], flyout: commands.map((command) => ({ command })) });
const FLYOUTS: ButtonBarGroup[] = [
  { label: 'Draw', buttons: [flyout('line', 'polyline', 'spline'), { command: 'rectangle' }, flyout('circle', 'arc'), { command: 'text' }], folded: false },
  { label: 'Modify', buttons: [flyout('move', 'rotate', 'mirror', 'scale'), flyout('trim', 'extend', 'break'), { command: 'erase' }], folded: false },
  { label: 'View', buttons: [{ command: 'zoom-fit' }, { command: 'pan' }], folded: true },
];
/** The bar only says what a press on a name asks for. */
const foldGroup = (groups: readonly ButtonBarGroup[], { group, folded }: ButtonBarFold) => groups.map((g) => (g === group ? { ...g, folded } : g));

/** Three bars in the panes of a dock (#485): two are tabs of one window. */
const DOCKED_BARS: Readonly<Record<string, readonly ButtonBarGroup[]>> = {
  draw: [{ label: 'Shapes', buttons: [{ command: 'line' }, { command: 'rectangle' }, { command: 'circle' }] }],
  change: [{ label: 'Edits', buttons: [{ command: 'move' }, { command: 'rotate' }, { command: 'mirror' }] }],
  view: [{ label: 'Zoom', buttons: [{ command: 'zoom-in' }, { command: 'zoom-out' }, { command: 'zoom-fit' }] }],
};
const DOCKED_PANES: DockPanesOptions = {
  draw: { title: 'Draw', kind: 'tool', closable: false },
  change: { title: 'Change', kind: 'tool', closable: false },
  view: { title: 'View', kind: 'tool', closable: false },
};
const DOCKED_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    children: [
      { kind: 'stack', panes: ['draw', 'change'], activePane: 'draw' },
      { kind: 'stack', panes: ['view'] },
    ],
  },
};

/** The catalog, each command with a note: the groups it stands in now. */
const dockedCatalog = (bars: Readonly<Record<string, readonly ButtonBarGroup[]>>): ButtonBarCommand[] => {
  const groups = Object.values(bars).flat();
  return [...TOOLS, ...VIEW].map((command) => {
    const places = groups.filter((group) => group.buttons.some((button) => button.command === command.id)).map((group) => group.label);
    return { ...command, note: places.length ? `In ${places.join(', ')}` : null };
  });
};
/** One change, given to every bar: each applies its own half. */
const changeDocked = (bars: Readonly<Record<string, readonly ButtonBarGroup[]>>, change: ButtonBarChange) =>
  change.type === 'reset' ? DOCKED_BARS : Object.fromEntries(Object.entries(bars).map(([pane, groups]) => [pane, applyButtonBarChange(groups, change)]));

@Component({
  selector: 'demo-button-bar',
  templateUrl: './button-bar.component.html',
  styleUrls: ['./button-bar.component.scss'],
  imports: [BsButtonBarComponent, BsButtonBarIconTemplateDirective, BsCodeSnippetComponent, BsDockManagerComponent, BsDockManagerPaneDirective, BsResizableComponent],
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
  protected readonly tools = TOOLS;
  protected readonly toolWindow = TOOL_WINDOW;
  protected readonly stackedTools = STACKED_TOOLS;
  protected readonly stackedWindow = STACKED_WINDOW;
  readonly lastCommand = signal<string | null>(null);

  readonly flyouts = signal<readonly ButtonBarGroup[]>(FLYOUTS);
  readonly flyoutsChanged = computed(() => this.flyouts() !== FLYOUTS);
  readonly flyoutsMode = signal<ButtonBarMode>('use');

  protected readonly dockedPanes = DOCKED_PANES;
  readonly dockedLayout = signal<DockLayoutInput>(DOCKED_LAYOUT);
  readonly dockedBars = signal(DOCKED_BARS);
  readonly dockedCommands = computed(() => dockedCatalog(this.dockedBars()));
  readonly dockedChanged = computed(() => this.dockedBars() !== DOCKED_BARS);
  readonly dockedMode = signal<ButtonBarMode>('use');

  fold(fold: ButtonBarFold): void {
    this.flyouts.update((groups) => foldGroup(groups, fold));
  }
  customizeFlyouts(change: ButtonBarChange): void {
    this.flyouts.update((groups) => (change.type === 'reset' ? FLYOUTS : applyButtonBarChange(groups, change)));
  }

  customizeDocked(change: ButtonBarChange): void {
    this.dockedBars.update((bars) => changeDocked(bars, change));
  }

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

    // The catalog: every command, with its label (the accessible name), icon, category and tooltip.
    readonly commands: ButtonBarCommand[] = [
      { id: 'save', label: 'Save', icon: '💾', category: 'File', title: 'Save (Ctrl+S)' },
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

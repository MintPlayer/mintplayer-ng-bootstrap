import { useMemo, useState } from 'react';
import {
  applyButtonBarChange,
  BsButtonBar,
  type ButtonBarButton,
  type ButtonBarChange,
  type ButtonBarClick,
  type ButtonBarCommand,
  type ButtonBarFold,
  type ButtonBarGroup,
  type ButtonBarMode,
} from '@mintplayer/react-bootstrap/button-bar';
import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
import { BsDockManager, type DockLayoutInput, type DockPanesOptions } from '@mintplayer/react-bootstrap/dock';
import { BsResizable } from '@mintplayer/react-bootstrap/resizable';
import './ButtonBarPage.css';

/** Every command a bar may show: the catalog "Add command" lists, by category. */
const COMMANDS: ButtonBarCommand[] = [
  { id: 'new', label: 'New', icon: '🗋', category: 'File' },
  { id: 'open', label: 'Open', icon: '📂', category: 'File' },
  { id: 'save', label: 'Save', icon: '💾', category: 'File', title: 'Save (Ctrl+S)' },
  { id: 'print', label: 'Print', icon: '🖶', category: 'File', disabled: true },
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

type Toggle = 'bold' | 'italic' | 'underline';
const isToggle = (id: string): id is Toggle => id === 'bold' || id === 'italic' || id === 'underline';

const SOURCE = `import { applyButtonBarChange, BsButtonBar, type ButtonBarCommand, type ButtonBarGroup } from '@mintplayer/react-bootstrap/button-bar';

// The catalog: every command, with its label (the accessible name), icon, category and tooltip.
const commands: ButtonBarCommand[] = [
  { id: 'save', label: 'Save', icon: '💾', category: 'File', title: 'Save (Ctrl+S)' },
  { id: 'bold', label: 'Bold', icon: '𝐁', category: 'Format', pressed: true },  // a toggle
];
// The groups: placements of commands. A lower priority stays visible longer.
const PRESET: ButtonBarGroup[] = [{ label: 'File', buttons: [{ command: 'save', priority: 1 }] }];

const [groups, setGroups] = useState<readonly ButtonBarGroup[]>(PRESET);

<BsButtonBar aria-label="Standard" connect="editor" commands={commands} groups={groups}
  mode={mode} onModeChange={setMode} changed={groups !== PRESET}
  onButtonClick={(click) => run(click.command.id)}
  onCustomizeChange={(change) => setGroups((g) => change.type === 'reset' ? PRESET : applyButtonBarChange(g, change))}
  iconTemplate={({ command }) => <span aria-hidden="true">{command.icon}</span>} />`;

export function ButtonBarPage() {
  /** Toggles are commands with `pressed` set: the app owns the state and the bar shows it. */
  const [formatting, setFormatting] = useState<Record<Toggle, boolean>>({ bold: true, italic: false, underline: false });
  const commands = useMemo(() => COMMANDS.map((c) => (isToggle(c.id) ? { ...c, pressed: formatting[c.id] } : c)), [formatting]);
  const [standard, setStandard] = useState<readonly ButtonBarGroup[]>(STANDARD);
  const [review, setReview] = useState<readonly ButtonBarGroup[]>(REVIEW);
  /** Does either bar differ from its preset? Reset asks first only then. */
  const changed = standard !== STANDARD || review !== REVIEW;
  const [mode, setMode] = useState<ButtonBarMode>('use');
  const [lastCommand, setLastCommand] = useState<string | null>(null);
  const [flyouts, setFlyouts] = useState<readonly ButtonBarGroup[]>(FLYOUTS);
  const [flyoutsMode, setFlyoutsMode] = useState<ButtonBarMode>('use');
  const [dockedLayout, setDockedLayout] = useState<DockLayoutInput>(DOCKED_LAYOUT);
  const [dockedBars, setDockedBars] = useState(DOCKED_BARS);
  const dockedCommands = useMemo(() => dockedCatalog(dockedBars), [dockedBars]);
  const [dockedMode, setDockedMode] = useState<ButtonBarMode>('use');

  const run = (click: ButtonBarClick) => {
    setLastCommand(click.command.label);
    const id = click.command.id;
    if (isToggle(id)) setFormatting((f) => ({ ...f, [id]: !f[id] }));
  };
  /** One change, given to every bar that shares the connect key: each applies its own half. */
  const customize = (change: ButtonBarChange) => {
    if (change.type === 'reset') {
      setStandard(STANDARD);
      setReview(REVIEW);
      return;
    }
    setStandard((groups) => applyButtonBarChange(groups, change));
    setReview((groups) => applyButtonBarChange(groups, change));
  };

  return (
    <div className="demo-page">
      <h1>Button bar</h1>
      <p className="text-body-secondary">
        A toolbar drawn from data. Buttons that do not fit move into a "More" menu, least important first. In customize
        mode the user adds commands from your catalog, and removes, moves and regroups them; the bar reports every change
        and your app applies it.
      </p>

      <details className="mb-3" open>
        <summary>Keyboard</summary>
        <ul className="mb-0">
          <li><kbd>Tab</kbd> enters the bar; <kbd>←</kbd> / <kbd>→</kbd> move between its buttons, <kbd>Home</kbd> / <kbd>End</kbd> to either end.</li>
          <li><kbd>↓</kbd>, <kbd>Enter</kbd> or <kbd>Space</kbd> on More opens it; a toggle there keeps it open, <kbd>Escape</kbd> closes it.</li>
          <li><kbd>↓</kbd> on a flyout opens its list (<kbd>→</kbd> in a vertical bar), as <kbd>Shift</kbd>+<kbd>F10</kbd> and the menu key do; <kbd>Enter</kbd> runs its first command.</li>
          <li>Customize mode: <kbd>Enter</kbd> on a button or a group name opens its options (Move to…, Move with the arrow keys, Rename, Remove).</li>
          <li>Customize mode: <kbd>Alt</kbd>+arrows move the focused button or group; <kbd>Alt</kbd>+<kbd>Page Up</kbd> / <kbd>Page Down</kbd> to the previous or next group.</li>
          <li>Customize mode: <kbd>Delete</kbd> or <kbd>Backspace</kbd> removes the focused button, or the group when its name has the focus; a group with buttons asks first.</li>
          <li>Customize mode: while the keyboard is on a button or a group name, these keys show beside the bar; <kbd>Escape</kbd> hides them.</li>
        </ul>
      </details>

      <p className="small" data-testid="last-command">Last command: {lastCommand ?? 'none'}</p>

      <section>
        <h2>Resize me</h2>
        <p>Drag the handle on the right: buttons move into More, by priority, from the end.</p>
        <BsResizable vertical={false} corners={false}>
          <div className="p-2 border rounded">
            <BsButtonBar aria-label="Formatting" data-testid="resizable-bar" commands={commands} groups={standard} onButtonClick={run} />
          </div>
        </BsResizable>
      </section>

      <section className="mt-4">
        <h2>Wrapped, text only</h2>
        <p>With <code>wrap</code> nothing moves into More: the bar takes another line instead. Narrow the window to see it.</p>
        <BsButtonBar aria-label="Wrapped" display="text" variant="outline-primary" wrap commands={commands} groups={standard} onButtonClick={run} />
      </section>

      <section className="mt-4">
        <h2>Tool windows</h2>
        <p>With <code>wrap</code>, a group wider than the bar wraps its own buttons too, and a vertical bar wraps into columns. Point at a button for its tooltip.</p>
        <p>With <code>stack</code>, each group gets a line of its own, with a rule between them. Smaller button padding, set from the bar, puts six buttons on a line.</p>
        <div className="button-bar-demo__tools">
          <div className="button-bar-demo__tool-window" data-testid="tool-window">
            <BsButtonBar
              aria-label="Drawing"
              display="icon"
              wrap
              commands={TOOLS}
              groups={TOOL_WINDOW}
              onButtonClick={run}
              iconTemplate={({ command }) => <span className="button-bar-demo__icon">{command.icon}</span>}
            />
          </div>
          <div className="button-bar-demo__tool-window button-bar-demo__tool-window--dense" data-testid="tool-window-stacked">
            <BsButtonBar
              aria-label="Modify"
              display="icon"
              stack
              commands={STACKED_TOOLS}
              groups={STACKED_WINDOW}
              onButtonClick={run}
              iconTemplate={({ command }) => <span className="button-bar-demo__icon">{command.icon}</span>}
            />
          </div>
          <div className="button-bar-demo__tool-window button-bar-demo__tool-window--vertical" data-testid="tool-window-vertical">
            <BsButtonBar
              aria-label="Drawing, vertical"
              display="icon"
              orientation="vertical"
              wrap
              commands={TOOLS}
              groups={TOOL_WINDOW}
              onButtonClick={run}
              iconTemplate={({ command }) => <span className="button-bar-demo__icon">{command.icon}</span>}
            />
          </div>
        </div>
      </section>

      <section className="mt-4">
        <h2>Flyouts and folding groups</h2>
        <p>
          With <code>flyout</code>, one button holds several commands, with a mark in its corner: a press runs the first, and a
          right click, a hold by touch or <kbd>↓</kbd> lists them all. In a <code>stack</code> bar, a group with
          <code>folded</code> set shows its name, and a press on it folds its buttons away.
        </p>
        <p>
          <button
            type="button"
            className="btn btn-secondary"
            data-testid="customize-flyouts"
            aria-pressed={flyoutsMode === 'customize'}
            onClick={() => setFlyoutsMode((m) => (m === 'customize' ? 'use' : 'customize'))}
          >
            Customize the tools
          </button>
        </p>
        <div className="button-bar-demo__tool-window button-bar-demo__tool-window--dense">
          <BsButtonBar
            aria-label="Tools"
            display="icon"
            stack
            commands={STACKED_TOOLS}
            groups={flyouts}
            mode={flyoutsMode}
            onModeChange={setFlyoutsMode}
            changed={flyouts !== FLYOUTS}
            onButtonClick={run}
            onGroupFold={(fold) => setFlyouts((groups) => foldGroup(groups, fold))}
            onCustomizeChange={(change) => setFlyouts((groups) => (change.type === 'reset' ? FLYOUTS : applyButtonBarChange(groups, change)))}
            iconTemplate={({ command }) => <span className="button-bar-demo__icon">{command.icon}</span>}
          />
        </div>
      </section>

      <section className="mt-4">
        <h2>Customize</h2>
        <p>
          Two connected bars: drag buttons and groups between them, or use each item's options. The groups live in this
          page's state through <code>applyButtonBarChange</code>; Reset puts the preset back, and asks first when something changed.
        </p>
        <p>
          <button
            type="button"
            className="btn btn-secondary"
            data-testid="customize"
            aria-pressed={mode === 'customize'}
            onClick={() => setMode((m) => (m === 'customize' ? 'use' : 'customize'))}
          >
            Customize toolbars
          </button>
        </p>
        <div className="d-flex flex-column gap-2 mb-3">
          <BsButtonBar
            aria-label="Standard"
            data-testid="standard-bar"
            connect="editor"
            commands={commands}
            groups={standard}
            mode={mode}
            onModeChange={setMode}
            changed={changed}
            onButtonClick={run}
            onCustomizeChange={customize}
            iconTemplate={({ command }) => <span aria-hidden="true">{command.icon}</span>}
          />
          <BsButtonBar
            aria-label="Review"
            data-testid="review-bar"
            connect="editor"
            commands={commands}
            groups={review}
            mode={mode}
            onModeChange={setMode}
            changed={changed}
            onButtonClick={run}
            onCustomizeChange={customize}
          />
        </div>
        <BsCodeSnippet language="tsx" code={SOURCE} />
      </section>

      <section className="mt-4">
        <h2>Bars in tabs</h2>
        <p>
      Three connected bars in a dock: Draw and Change are tabs of one window, and View stands beside them. Drag a button
      onto the tab at the back and hold it there for half a second: that pane comes forward, and you can drop the button in its
      bar. "Add a command" says in which groups each command already stands.
        </p>
        <p>
          <button
            type="button"
            className="btn btn-secondary"
            data-testid="customize-docked"
            aria-pressed={dockedMode === 'customize'}
            onClick={() => setDockedMode((current) => (current === 'customize' ? 'use' : 'customize'))}
          >
            Customize the bars in the dock
          </button>
        </p>
        <BsDockManager
          className="button-bar-demo__dock"
          aria-label="Bars in tabs"
          layout={dockedLayout}
          onLayoutChange={setDockedLayout}
          panes={DOCKED_PANES}
          pane={({ pane }) => (
            <div className="p-2">
              <BsButtonBar
                aria-label={`${DOCKED_PANES[pane]?.title} bar`}
                display="icon"
                connect="docked"
                commands={dockedCommands}
                groups={dockedBars[pane]}
                mode={dockedMode}
                onModeChange={setDockedMode}
                changed={dockedBars !== DOCKED_BARS}
                onButtonClick={run}
                onCustomizeChange={(change) => setDockedBars((bars) => changeDocked(bars, change))}
                iconTemplate={({ command }) => <span className="button-bar-demo__icon">{command.icon}</span>}
              />
            </div>
          )}
        />
      </section>

      <section className="mt-4">
        <h2>Data and options</h2>
        <ul>
          <li><code>commands</code> is your catalog. A command's <code>label</code> is always its accessible name, also when only the icon shows. Its <code>title</code> is its tooltip, in the bar and in More; without one an icon-only button shows its label. Set <code>pressed</code> to make it a toggle; a <code>disabled</code> command stays focusable and reports no click. A command's <code>note</code> shows beside it in the "Add a command" list and is part of its name there, for where it already stands, say. The filter does not search it.</li>
          <li><code>groups</code> places commands in the bar. A lower <code>priority</code> stays visible longer; buttons without one move into More first, from the end.</li>
          <li><code>flyout</code> on a button holds placements of its own; the first is what a press runs. In More they all show. In customize mode a flyout is a box among the group's buttons: a button's options make one of it, and buttons go in and out like between groups.</li>
          <li><code>folded</code> on a group (true or false) shows its name above its buttons in a <code>stack</code> bar, as a button that folds them. Your app sets it in its handler of <code>groupFold</code>.</li>
          <li><code>display</code> is <code>icon</code>, <code>text</code> or <code>icon-text</code>, <code>variant</code> a Bootstrap button variant, and <code>orientation</code> horizontal or vertical.</li>
          <li><code>wrap</code> takes more lines instead of moving buttons into More. A group wider than the bar wraps its own buttons too; a vertical bar wraps into columns.</li>
          <li><code>stack</code> wraps too, and puts each group on a line of its own with a rule between them. A vertical bar's groups are stacked already.</li>
          <li>CSS: <code>--mp-button-bar-btn-padding-x</code> and <code>--mp-button-bar-btn-padding-y</code> set the buttons' padding, <code>--mp-button-bar-gap</code> the space between groups. Set them on the bar or on any element around it.</li>
          <li><code>connect</code>: bars with the same key exchange buttons and groups. "Move to…" lists the connected bars that are in customize mode too, so give them one <code>mode</code>. The keys skip a bar that is not displayed, such as one in a background tab; "Move to…" still lists it.</li>
          <li><code>changed</code> tells the bar whether its groups differ from your preset. Reset asks first, unless it is <code>false</code>.</li>
          <li><code>trackBy</code> gives each group and button a key. Without one they are matched by object identity.</li>
          <li><code>messages</code> replaces the English texts, the key hint and the Reset question included.</li>
          <li>Until the page is live every button is disabled, on one row cut off at the bar's edge, so nothing jumps when More appears.</li>
        </ul>
      </section>
    </div>
  );
}

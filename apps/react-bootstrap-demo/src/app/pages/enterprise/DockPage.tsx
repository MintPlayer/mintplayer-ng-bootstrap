import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BsDockManager,
  autoHideAllDockPanes,
  closeDockPane,
  dockGoBack,
  dockGoForward,
  dockOpenPanes,
  isDockPaneOpen,
  openDockPane,
  reconcileDockLayout,
  showDockPane,
} from '@mintplayer/react-bootstrap/dock';
import {
  applyButtonBarChange,
  BsButtonBar,
  type ButtonBarChange,
  type ButtonBarCommand,
  type ButtonBarGroup,
  type ButtonBarMode,
} from '@mintplayer/react-bootstrap/button-bar';
import { BsCodeSnippet } from '@mintplayer/react-bootstrap/code-snippet';
import { BsPriorityNav, type PriorityNavItem } from '@mintplayer/react-bootstrap/priority-nav';
import type { DockLayoutInput, DockPanesOptions } from '@mintplayer/react-bootstrap/dock';
import './DockPage.css';

const INITIAL_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 2],
    children: [
      { kind: 'stack', panes: ['panel-1', 'panel-2'], activePane: 'panel-1' },
      { kind: 'stack', panes: ['panel-3'] },
    ],
  },
  floating: [],
};

/** Titles and kinds live beside the layout, never in it (#474). */
const PANE_OPTIONS: DockPanesOptions = {
  'panel-1': { title: 'Panel 1', closable: false },
  'panel-2': { title: 'Panel 2' },
  // A maximise button at the end of its tab strip (#507); every other stack maximises by the gestures.
  'panel-3': { title: 'Panel 3', maximizeButton: true },
};

const CONTENT: Record<string, ReactNode> = {
  'panel-1': <div className="p-3"><h3>Panel 1</h3><p>Every pane is rendered by one function, keyed on the pane's name.</p></div>,
  'panel-2': <div className="p-3"><h3>Panel 2</h3><p>Drag this tab to dock it elsewhere.</p></div>,
  'panel-3': <div className="p-3"><h3>Panel 3</h3><p>Press <kbd>M</kbd> on a focused tab to enter move mode.</p></div>,
};

/* ----- a CAD-like shell: trays, palettes, a locked drawing (#474) ----- */

const CAD_PANES: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  draw: { title: 'Draw', kind: 'tool', size: 'auto', maximizeButton: true },
  modify: { title: 'Modify', kind: 'tool', size: 'auto' },
  properties: { title: 'Properties', kind: 'tool' },
  standard: { title: 'Standard', kind: 'toolbar' },
  status: { title: 'Status bar', kind: 'toolbar', closable: false },
};

// No `sizes`: the dock fits Draw to its content once, then it resizes like any other (#493).
// Properties starts auto-hidden on the right (#494): a tab on the strip slides it out.
const CAD_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    children: [
      { kind: 'stack', panes: ['draw'] },
      { kind: 'stack', panes: ['drawing'] },
    ],
  },
  floating: [{ bounds: { left: 420, top: 64 }, root: { kind: 'stack', panes: ['modify'] } }],
  autoHidden: [{ side: 'right', panes: ['properties'], at: [], share: 0.22 }],
  toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
};

const CAD_PROPERTIES = [
  { name: 'Layer', value: '0' },
  { name: 'Colour', value: 'ByLayer' },
  { name: 'Line type', value: 'Continuous' },
  { name: 'Line weight', value: '0.25 mm' },
];

const DRAW_TOOLS = [
  { name: 'Line', glyph: '╱' },
  { name: 'Rectangle', glyph: '▭' },
  { name: 'Circle', glyph: '◯' },
  { name: 'Polygon', glyph: '⬠' },
];
const MODIFY_TOOLS = [
  { name: 'Move', glyph: '✥' },
  { name: 'Rotate', glyph: '⟳' },
  { name: 'Mirror', glyph: '⇋' },
];
/** The Standard toolbar is a button bar: what does not fit moves into its More menu (#483 D10). */
const CAD_COMMANDS: ButtonBarCommand[] = [
  { id: 'new', label: 'New', category: 'File' },
  { id: 'open', label: 'Open', category: 'File' },
  { id: 'save', label: 'Save', category: 'File' },
  { id: 'undo', label: 'Undo', category: 'Edit' },
  { id: 'redo', label: 'Redo', category: 'Edit' },
  { id: 'cut', label: 'Cut', category: 'Edit' },
  { id: 'copy', label: 'Copy', category: 'Edit' },
  { id: 'paste', label: 'Paste', category: 'Edit' },
  { id: 'zoom-in', label: 'Zoom in', category: 'View' },
  { id: 'zoom-out', label: 'Zoom out', category: 'View' },
  { id: 'zoom-fit', label: 'Zoom to fit', category: 'View' },
];

/** The Standard toolbar's preset: what Reset goes back to. */
const STANDARD_GROUPS: ButtonBarGroup[] = [
  { label: 'File', buttons: [{ command: 'new' }, { command: 'open' }, { command: 'save', priority: 1 }] },
  { label: 'Edit', buttons: [{ command: 'undo', priority: 1 }, { command: 'redo', priority: 2 }, { command: 'cut' }, { command: 'copy' }, { command: 'paste' }] },
  { label: 'View', buttons: [{ command: 'zoom-in' }, { command: 'zoom-out' }, { command: 'zoom-fit' }] },
];

/** A layout saved by an older version of the app: it has a Layers palette, and no Modify palette yet. */
const STALE_CAD_LAYOUT = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 5],
    children: [
      { kind: 'stack', panes: ['draw', 'layers'] },
      { kind: 'stack', panes: ['drawing'] },
    ],
  },
  toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
};

const WINDOWS = ['draw', 'modify', 'properties', 'standard'];

const PHONE_PANES: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  draw: { title: 'Draw', kind: 'tool', size: 'auto' },
  modify: { title: 'Modify', kind: 'tool', size: 'auto' },
};

/** A phone's layout before the dock has a size: the drawing alone (#498). */
const PHONE_BARE: DockLayoutInput = { root: { kind: 'stack', panes: ['drawing'] } };

/** Once it has one: the palettes as one stack below the drawing. No `sizes`: the dock fits the stack to its content. */
const PHONE_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'vertical',
    children: [
      { kind: 'stack', panes: ['drawing'] },
      { kind: 'stack', panes: ['draw', 'modify'] },
    ],
  },
};

/** Two layouts of one app (#511). To read: the widths the app chose. */
const READ_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    sizes: [1, 8, 1],
    children: [
      { kind: 'stack', panes: ['sheets'] },
      { kind: 'stack', panes: ['drawing'] },
      { kind: 'split', direction: 'vertical', sizes: [1, 1], children: [{ kind: 'stack', panes: ['notes'] }, { kind: 'stack', panes: ['scale'] }] },
    ],
  },
  toolbars: { top: [{ panes: ['actions'] }] },
};

/** To draw: palettes where the other panes stood. No `sizes`: the dock fits each palette to its content. */
const DRAW_LAYOUT: DockLayoutInput = {
  root: {
    kind: 'split',
    direction: 'horizontal',
    children: [
      { kind: 'stack', panes: ['draw'] },
      { kind: 'stack', panes: ['drawing'] },
      { kind: 'split', direction: 'vertical', children: [{ kind: 'stack', panes: ['modify'] }, { kind: 'stack', panes: ['properties'] }] },
    ],
  },
  toolbars: { top: [{ panes: ['actions'] }] },
};

const TASK_PANES: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  sheets: { title: 'Sheets', kind: 'tool' },
  notes: { title: 'Notes', kind: 'tool' },
  scale: { title: 'Scale', kind: 'tool' },
  properties: { title: 'Properties', kind: 'tool' },
  draw: { title: 'Draw', kind: 'tool', size: 'auto' },
  modify: { title: 'Modify', kind: 'tool', size: 'auto' },
  actions: { title: 'Actions', kind: 'toolbar' },
};
const TASK_ACTIONS: PriorityNavItem[] = ['New', 'Open', 'Save', 'Print', 'Undo', 'Redo', 'Zoom in', 'Zoom out', 'Zoom to fit', 'Layers', 'Measure', 'Comments', 'Share', 'Export'].map((label) => ({ key: label, label }));

function Palette({ label, tools, vertical }: { label: string; tools: typeof DRAW_TOOLS; vertical: boolean }) {
  return (
    <div className={`cad-palette${vertical ? ' cad-palette--vertical' : ''}`} role="group" aria-label={label}>
      {tools.map((tool) => (
        <button key={tool.name} type="button" className="cad-tool" aria-label={tool.name} title={tool.name}>{tool.glyph}</button>
      ))}
    </div>
  );
}

function cadContent(pane: string, orientation: 'horizontal' | 'vertical', standard: (orientation: 'horizontal' | 'vertical') => ReactNode): ReactNode {
  switch (pane) {
    case 'drawing':
      return <div className="cad-drawing" role="img" aria-label="Drawing canvas" />;
    case 'draw':
      return <Palette label="Draw tools" tools={DRAW_TOOLS} vertical={orientation === 'vertical'} />;
    case 'modify':
      return <Palette label="Modify tools" tools={MODIFY_TOOLS} vertical={orientation === 'vertical'} />;
    case 'properties':
      return (
        <dl className="cad-properties">
          {CAD_PROPERTIES.map((property) => (
            <Fragment key={property.name}>
              <dt>{property.name}</dt>
              <dd>{property.value}</dd>
            </Fragment>
          ))}
        </dl>
      );
    case 'sheets':
      return <p className="p-2 mb-0 small">Plan, cut, roof</p>;
    case 'scale':
      return <p className="p-2 mb-0 small">1 : 50</p>;
    case 'notes':
      return <p className="p-2 mb-0 small">Check the north wall.</p>;
    case 'standard':
      return standard(orientation);
    case 'status':
      return <div className={`cad-status${orientation === 'vertical' ? ' cad-status--vertical' : ''}`}>Ready · Snap: on · Grid: 10 mm</div>;
    default:
      return null;
  }
}

const SOURCE = `const dock = useRef<HTMLDivElement>(null);
const [history, setHistory] = useState({ back: false, forward: false });

// aria-disabled, not disabled: a disabled button would drop the focus at the end of the way back
<button type="button" aria-disabled={!history.back} onClick={() => dockGoBack(dock.current)}>Back</button>
<button type="button" aria-disabled={!history.forward} onClick={() => dockGoForward(dock.current)}>Forward</button>

<BsDockManager
  ref={dock}
  layout={layout}
  onLayoutChange={setLayout}
  panes={{ 'panel-1': { title: 'Panel 1', closable: false }, … }} // no ×: the user cannot close it
  pane={({ pane }) => CONTENT[pane]}
  onHistoryChange={setHistory}
  onPaneActivated={({ pane }) => setActive(pane)}
  onPanesClosed={({ panes }) => closed(panes)}
/>`;

const TOOLS_SOURCE = `const PANES: DockPanesOptions = {
  drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
  // starts as wide (or tall) as its content; the user resizes it, and its content scrolls when it is too small;
  // maximizeButton puts a maximise button in its caption (every pane maximises by a double-click, Shift+Alt+Enter
  // and its menu anyway; maximizable: false stops that)
  draw: { title: 'Draw', kind: 'tool', size: 'auto', maximizeButton: true },
  // a tool beside the documents can auto-hide: its caption has a pin button; canAutoHide: false keeps it pinned
  properties: { title: 'Properties', kind: 'tool' },
  standard: { title: 'Standard', kind: 'toolbar' },
};

// a tab on the right strip; its slide-out takes 22% of the docked area
const layout = { …, autoHidden: [{ side: 'right', panes: ['properties'], at: [], share: 0.22 }] };

// every palette beside the documents to its strip; pinDockPane puts one back
const autoHideAll = () => setLayout((layout) => autoHideAllDockPanes(layout, PANES));

<BsDockManager
  layout={layout}
  onLayoutChange={setLayout}
  panes={PANES}
  // 'vertical' beside the drawing, 'horizontal' above or below it, or floating
  pane={({ pane, orientation }) => pane === 'standard'
    // a button bar moves what does not fit into its More menu
    ? <BsButtonBar aria-label="Standard commands" commands={commands} groups={groups} orientation={orientation} />
    : <MyPalette pane={pane} orientation={orientation} />}
/>

// A Windows menu: pure functions over the layout, in every framework.
const toggle = (pane: string) =>
  setLayout((layout) => isDockPaneOpen(layout, pane)
    ? closeDockPane(layout, pane, PANES)
    : openDockPane(layout, pane, PANES)); // back where it stood`;

const TASK_SOURCE = `// One layout per task. Where a split has no sizes, the dock fits the panes with a size to their content.
<BsDockManager
  layout={drawing ? DRAW_LAYOUT : READ_LAYOUT}
  panes={PANES}
  pane={({ pane }) => pane === 'actions'
    ? <BsPriorityNav label="Actions" items={actions}
        itemTemplate={({ item }) => <button type="button" onClick={() => run(item)}>{item.label}</button>} />
    : CONTENT[pane]}
/>`;

const SHOW_SOURCE = `import { reconcileDockLayout, showDockPane } from '@mintplayer/react-bootstrap/dock';

// "Show Draw": open it where it stood, or bring it to the front.
const show = (pane: string) => setLayout((layout) => showDockPane(layout, pane, PANES));

// A layout saved by an older version of the app.
const { layout, dropped, added } = reconcileDockLayout(saved, {
  panes: Object.keys(PANES),   // every pane the app has now
  paneOptions: PANES,
  place: (pane) => pane === 'modify' ? { kind: 'floating', bounds: { left: 420, top: 64 } } : 'closed',
});`;

export function DockPage() {
  const [layout, setLayout] = useState<DockLayoutInput>(INITIAL_LAYOUT);
  const dock = useRef<HTMLDivElement>(null);
  /** Which way Back and Forward lead somewhere (#487); the dock says when it changes. */
  const [history, setHistory] = useState({ back: false, forward: false });
  const [cadLayout, setCadLayout] = useState<DockLayoutInput>(CAD_LAYOUT);
  const open = useMemo(() => new Set(dockOpenPanes(cadLayout)), [cadLayout]);
  const [standardGroups, setStandardGroups] = useState<readonly ButtonBarGroup[]>(STANDARD_GROUPS);
  const [standardMode, setStandardMode] = useState<ButtonBarMode>('use');
  const [lastCommand, setLastCommand] = useState<string | null>(null);
  const [report, setReport] = useState<{ dropped: string[]; added: string[] } | null>(null);

  const toggleWindow = (pane: string) =>
    setCadLayout((current) => (isDockPaneOpen(current, pane) ? closeDockPane(current, pane, CAD_PANES) : openDockPane(current, pane, CAD_PANES)));
  const showWindow = (pane: string) => setCadLayout((current) => showDockPane(current, pane, CAD_PANES));
  /** Every palette beside the drawing goes to its strip (#494). */
  const autoHideAll = () => setCadLayout((current) => autoHideAllDockPanes(current, CAD_PANES));
  const onStandardChange = (change: ButtonBarChange) =>
    setStandardGroups((groups) => (change.type === 'reset' ? STANDARD_GROUPS : applyButtonBarChange(groups, change)));
  const restoreStaleLayout = () => {
    const result = reconcileDockLayout(STALE_CAD_LAYOUT, {
      panes: Object.keys(CAD_PANES),
      paneOptions: CAD_PANES,
      place: (pane) =>
        pane === 'modify' ? { kind: 'floating', bounds: { left: 420, top: 64 } } : pane === 'properties' ? { kind: 'autoHidden', side: 'right' } : 'closed',
    });
    setCadLayout(result.layout);
    setReport({ dropped: result.dropped, added: result.added });
  };
  // As an app that knows its layout only once the dock is on screen (#498): the drawing alone, then, in an effect
  // after that render, the palettes below it with Draw in front. `showDockPane` hands the split back without weights.
  const [phoneLayout, setPhoneLayout] = useState<DockLayoutInput>(PHONE_BARE);
  const [arrangement, setArrangement] = useState(0);
  useEffect(() => setPhoneLayout(showDockPane(PHONE_LAYOUT, 'draw', PHONE_PANES)), [arrangement]);
  const arrangePhone = () => {
    setPhoneLayout(PHONE_BARE);
    setArrangement((count) => count + 1);
  };
  // A layout that replaces another (#511), and More in a toolbar (#512).
  const [drawing, setDrawing] = useState(false);
  const [taskLayout, setTaskLayout] = useState<DockLayoutInput>(READ_LAYOUT);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const switchTask = () => {
    setDrawing(!drawing);
    setTaskLayout(drawing ? READ_LAYOUT : DRAW_LAYOUT);
  };
  const standardBar = (orientation: 'horizontal' | 'vertical') => (
    <BsButtonBar
      aria-label="Standard commands"
      display="text"
      variant="light"
      commands={CAD_COMMANDS}
      groups={standardGroups}
      mode={standardMode}
      onModeChange={setStandardMode}
      changed={standardGroups !== STANDARD_GROUPS}
      orientation={orientation}
      onButtonClick={(click) => setLastCommand(click.command.label)}
      onCustomizeChange={onStandardChange}
    />
  );

  return (
    <div className="demo-page">
      <h1>Dock manager</h1>
      <p className="text-body-secondary">
        IDE-style dockable workspace built on splitters and tab stacks.
        Panes can be dragged between stacks, torn off into floating
        windows, and the arrangement is round-trippable as a JSON
        <code> DockLayoutSnapshot</code>.
      </p>

      <details className="mb-2">
        <summary>Keyboard shortcuts</summary>
        <ul className="mb-0">
          <li><kbd>Tab</kbd> / <kbd>Shift</kbd> + <kbd>Tab</kbd> — move focus through tab strips, splitter dividers, intersection handles, and floating-pane close buttons</li>
          <li>On a tab strip: <kbd>←</kbd> / <kbd>→</kbd> move between tabs, <kbd>Home</kbd> / <kbd>End</kbd> jump to the first / last one, <kbd>Enter</kbd> / <kbd>Space</kbd> activate the focused tab</li>
          <li><kbd>Delete</kbd> on a tab, its ×, or a middle click — close its pane. The tab you used before it comes forward, with the focus. A pane with <code>closable: false</code> stays.</li>
          <li>On a splitter divider: <kbd>←</kbd> / <kbd>→</kbd> (or <kbd>↑</kbd> / <kbd>↓</kbd> for a vertical split) resize by 10% — <kbd>Shift</kbd> makes it 1% — and <kbd>Home</kbd> / <kbd>End</kbd> drive it to its limits</li>
          <li>On an intersection handle (the glyph where two splits cross): <kbd>←</kbd> / <kbd>→</kbd> drive the vertical divider and <kbd>↑</kbd> / <kbd>↓</kbd> the horizontal one; <kbd>Home</kbd> / <kbd>End</kbd> drive the vertical one; <kbd>Shift</kbd> is again the 1% fine step</li>
          <li>On a floating pane's edge or corner handle: arrows resize along that handle's axis (10px per step, <kbd>Shift</kbd> for 1px)</li>
          <li>Floating-pane close button — <kbd>Enter</kbd> / <kbd>Space</kbd> closes the window</li>
          <li><kbd>M</kbd> on a focused tab — arm pane move mode. Only the bare key arms it; <kbd>Ctrl</kbd>/<kbd>Alt</kbd>/<kbd>⌘</kbd> + <kbd>M</kbd> is left to the browser or the app.</li>
          <li><kbd>Enter</kbd> / <kbd>Space</kbd> / <kbd>M</kbd> on a tool window's title — arm move mode for that pane; its × closes the pane.</li>
          <li>In move mode: <kbd>T</kbd> / <kbd>R</kbd> / <kbd>B</kbd> / <kbd>L</kbd> dock the pane to the top / right / bottom / left of the current stack · <kbd>Shift</kbd> with <kbd>T</kbd> / <kbd>R</kbd> / <kbd>B</kbd> / <kbd>L</kbd> docks it along that outer edge of the whole dock · <kbd>F</kbd> tears it off into a floating window · <kbd>Esc</kbd> cancels</li>
          <li>In move mode, to reach a stack other than the current one: <kbd>→</kbd> / <kbd>↓</kbd> and <kbd>←</kbd> / <kbd>↑</kbd> cycle forward and backward through every drop target — the middle (join it as a tab) and the four sides of each other stack, docked ones first, then those of the floating windows, then “float” — announcing “<em>Center</em> or <em>side</em> of <em>pane names</em>, option N of M” and outlining the target. <kbd>Enter</kbd> commits the highlighted target; it lands exactly where the equivalent mouse drop would.</li>
          <li>Move mode stays armed while focus moves around inside the dock and cancels once focus leaves it; the commit always applies to the pane that was focused when <kbd>M</kbd> was pressed. Letters typed into an <code>input</code>, <code>textarea</code>, <code>select</code> or <code>contenteditable</code> inside a pane stay text and commit nothing.</li>
          <li>Maximise: double-click a tab or a window's caption, or press <kbd>Shift+Alt+Enter</kbd> with the focus in a pane. The stack, or the window, fills the dock; the same again restores it. Panel 3's stack has a button for it at the end of its tabs.</li>
          <li>The pane menu: right-click a tab or a caption, or press <kbd>Shift+F10</kbd> (or the menu key) on it. It holds Maximize or Restore, Move, Float, Auto-hide and Close, where the pane allows them. <kbd>↑</kbd> / <kbd>↓</kbd> / <kbd>Home</kbd> / <kbd>End</kbd> move through it, <kbd>Esc</kbd> closes it.</li>
          <li>While dragging a pane or a window, four edge guides appear at the dock's edges: dropping on one docks it along that whole edge.</li>
        </ul>
      </details>

      <section>
        <h2>Basic usage</h2>
        <p>
          A document's tab has a ×. Panel 1 has <code>closable: false</code>, so it has none and stays. Back and Forward walk
          through the panes you were in, also from one stack to another.
        </p>
        <div className="dock-demo__windows" role="group" aria-label="History">
          <button type="button" className={`btn btn-secondary${history.back ? '' : ' disabled'}`} aria-disabled={!history.back} onClick={() => dockGoBack(dock.current)}>Back</button>
          <button type="button" className={`btn btn-secondary${history.forward ? '' : ' disabled'}`} aria-disabled={!history.forward} onClick={() => dockGoForward(dock.current)}>Forward</button>
          <button type="button" className="btn btn-secondary" onClick={() => setLayout(INITIAL_LAYOUT)}>Reset the layout</button>
        </div>
        <BsDockManager
          ref={dock}
          className="dock-demo__basic"
          layout={layout}
          onLayoutChange={setLayout}
          panes={PANE_OPTIONS}
          pane={({ pane }) => CONTENT[pane]}
          onHistoryChange={setHistory}
        />
      </section>

      <section>
        <h2>Captured layout</h2>
        <BsCodeSnippet code={JSON.stringify(layout, null, 2)} language="json" />
      </section>

      <section>
        <h2>Source</h2>
        <BsCodeSnippet code={SOURCE} language="tsx" />
      </section>

      <section className="dock-demo__tools">
        <h2>Tool windows and toolbars</h2>
        <p>
          A CAD-like shell. Toolbars live in trays along the edges (drag one by its dotted thumb, or out of
          every tray to float it); tool palettes get a caption and lay out in a column beside the drawing and
          in a row above or below it. The drawing cannot be moved or closed. The Windows buttons close a pane
          and reopen it where it stood; the Show buttons open it or bring it to the front.
        </p>
        <p>
          A toolbar does not scroll: its content gets the toolbar's width, and what does not fit is cut off. The Standard
          toolbar holds a button bar, so there the extra buttons move into a More menu instead, and the user can customize it.
        </p>
        <details className="mb-2">
          <summary>Keyboard shortcuts</summary>
          <ul className="mb-0">
            <li><kbd>Enter</kbd> / <kbd>Space</kbd> / <kbd>M</kbd> on a toolbar's thumb — arm toolbar move mode.</li>
            <li>In toolbar move mode: <kbd>T</kbd> / <kbd>B</kbd> / <kbd>L</kbd> / <kbd>R</kbd> moves it to the top / bottom / left / right tray · <kbd>←</kbd> / <kbd>→</kbd> along its row (<kbd>↑</kbd> / <kbd>↓</kbd> in a side tray) · the other two arrows to the next row in or out · <kbd>F</kbd> floats it · <kbd>Enter</kbd> finishes · <kbd>Esc</kbd> puts it back.</li>
            <li><kbd>Enter</kbd> / <kbd>Space</kbd> / <kbd>M</kbd> on a palette's caption title — arm pane move mode, with the keys above.</li>
            <li>Double-click a floating toolbar's caption to put it back in its tray.</li>
            <li>The Standard toolbar is a button bar: <kbd>←</kbd> / <kbd>→</kbd> between its buttons (<kbd>↑</kbd> / <kbd>↓</kbd> in a side tray), <kbd>Home</kbd> / <kbd>End</kbd> to either end, <kbd>Enter</kbd> on More opens it.</li>
            <li>Auto-hide: the pin button in a palette's caption sends the palette to the strip on its side. Only a palette beside the drawing has one.</li>
            <li>On a strip: <kbd>Tab</kbd> reaches it once, <kbd>↑</kbd> / <kbd>↓</kbd> (<kbd>←</kbd> / <kbd>→</kbd> on a top or bottom strip) and <kbd>Home</kbd> / <kbd>End</kbd> move along its tabs, <kbd>Enter</kbd> / <kbd>Space</kbd> slides the pane out and moves the focus into it, and the same keys on that tab slide it back. <kbd>Shift</kbd> + click pins the pane.</li>
            <li>In the slide-out: <kbd>Esc</kbd> slides it back and returns to its tab, and so does moving the focus or pressing outside it. Its pin button puts the palette back where it stood. On its inner edge, the arrow keys resize it (<kbd>Shift</kbd>: bigger steps), and <kbd>Home</kbd> / <kbd>End</kbd> go to its limits.</li>
            <li>Maximise: the button in Draw's caption, a double-click on a palette's caption or on Modify's window, <kbd>Shift+Alt+Enter</kbd>, or the pane menu (right-click, <kbd>Shift+F10</kbd>). A maximised palette fills the space beside the strips; a maximised window covers the strips too, never the toolbars. Drag a maximised window's caption to restore it under the pointer.</li>
          </ul>
        </details>
        <div className="dock-demo__windows" role="group" aria-label="Windows">
          {WINDOWS.map((pane) => (
            <button key={pane} type="button" className="btn btn-secondary" aria-pressed={open.has(pane)} onClick={() => toggleWindow(pane)}>
              {CAD_PANES[pane]?.title ?? pane}
            </button>
          ))}
        </div>
        <div className="dock-demo__windows" role="group" aria-label="Show">
          {WINDOWS.map((pane) => (
            <button key={pane} type="button" className="btn btn-secondary" onClick={() => showWindow(pane)}>
              Show {CAD_PANES[pane]?.title ?? pane}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-secondary"
            aria-pressed={standardMode === 'customize'}
            onClick={() => setStandardMode((mode) => (mode === 'customize' ? 'use' : 'customize'))}
          >
            Customize the Standard toolbar
          </button>
          <button type="button" className="btn btn-secondary" onClick={restoreStaleLayout}>Restore a stale layout</button>
          <button type="button" className="btn btn-secondary" onClick={autoHideAll}>Auto-hide palettes</button>
        </div>
        {report && (
          <p className="small" data-testid="reconcile-report">
            Dropped: {report.dropped.join(', ') || 'none'} · Added: {report.added.join(', ') || 'none'}
          </p>
        )}
        {lastCommand && <p className="small" data-testid="last-command">Last command: {lastCommand}</p>}
        <BsDockManager
          className="dock-demo__cad"
          aria-label="Drawing workspace"
          layout={cadLayout}
          onLayoutChange={setCadLayout}
          panes={CAD_PANES}
          pane={({ pane, orientation }) => cadContent(pane, orientation, standardBar)}
        />
        <BsCodeSnippet code={TOOLS_SOURCE} language="tsx" />
      </section>

      <section>
        <h2>A layout that arrives late</h2>
        <p>
          An app often knows its layout only once the dock is on screen: on a phone the palettes go below the drawing, on
          a wide screen they float beside it. Here the drawing stands alone until the dock has rendered; then the
          palettes come as one stack below it, Draw in front (<code>showDockPane</code>). Their split has
          no <code>sizes</code>, so the dock fits the stack to its content once it is on screen, however late the layout
          arrives. After that it is a weight like any other, and its divider moves.
        </p>
        <div className="dock-demo__windows" role="group" aria-label="Phone layout">
          <button type="button" className="btn btn-secondary" onClick={arrangePhone}>Arrange again</button>
        </div>
        <BsDockManager
          className="dock-demo__phone"
          aria-label="Phone workspace"
          layout={phoneLayout}
          onLayoutChange={setPhoneLayout}
          panes={PHONE_PANES}
          pane={({ pane, orientation }) => cadContent(pane, orientation, () => null)}
        />
      </section>

      <section>
        <h2>A layout that replaces another</h2>
        <p>
          An app can have a layout per task, and swap it while the dock is on screen. Here the panes to read by have the widths
          the app chose, and the palettes to draw with take their place without <code>sizes</code>: each is fitted to its own
          content, whatever stood there before. Modify stands in a split inside another, where the pane before it was narrow, and
          its tools wrap: one row where the column is wide enough.
        </p>
        <p>
          The toolbar holds a priority nav. What does not fit moves into More, and its panel opens over the dock, where neither
          the toolbar nor the dock cuts it off. Drag the toolbar to the bottom edge: the panel opens upwards.
        </p>
        <div className="dock-demo__windows" role="group" aria-label="Task">
          <button type="button" className="btn btn-secondary" onClick={switchTask}>{drawing ? 'Switch to reading' : 'Switch to drawing'}</button>
        </div>
        {lastAction && <p className="small" data-testid="last-action">Last action: {lastAction}</p>}
        <BsDockManager
          className="dock-demo__task"
          aria-label="Task workspace"
          layout={taskLayout}
          onLayoutChange={setTaskLayout}
          panes={TASK_PANES}
          pane={({ pane, orientation }) =>
            pane === 'actions' ? (
              <BsPriorityNav
                label="Actions"
                items={TASK_ACTIONS}
                itemTemplate={({ item }) => (
                  <button type="button" className="btn btn-sm btn-light" onClick={() => setLastAction(item.label ?? null)}>{item.label}</button>
                )}
              />
            ) : pane === 'modify' ? (
              <Palette label="Modify tools" tools={MODIFY_TOOLS} vertical={false} />
            ) : (
              cadContent(pane, orientation, () => null)
            )
          }
        />
        <BsCodeSnippet code={TASK_SOURCE} language="tsx" />
      </section>

      <section>
        <h2>Show a pane, restore a stale layout</h2>
        <p>
          <code>showDockPane</code> opens a closed pane where it stood, or brings an open one to the front. An auto-hidden
          one slides out, and stays auto-hidden.
          <code> reconcileDockLayout</code> takes a layout an older version of the app saved: panes the app no longer has
          are dropped, and new ones are placed (or recorded as closed).
        </p>
        <BsCodeSnippet code={SHOW_SOURCE} language="tsx" />
      </section>
    </div>
  );
}

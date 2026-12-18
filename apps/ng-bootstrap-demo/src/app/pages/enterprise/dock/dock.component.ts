import { CommonModule } from '@angular/common';
import { afterNextRender, Component, computed, inject, Injector, isDevMode, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { BsBadgeComponent } from '@mintplayer/ng-bootstrap/badge';
import {
  BsDockManagerComponent,
  BsDockManagerPaneDirective,
  DockHistoryChangeEventDetail,
  DockLayoutInput,
  DockLayoutSnapshot,
  DockPanesOptions,
  autoHideAllDockPanes,
  closeDockPane,
  dockOpenPanes,
  isDockPaneOpen,
  openDockPane,
  reconcileDockLayout,
  showDockPane,
} from '@mintplayer/ng-bootstrap/dock';
import { Color } from '@mintplayer/ng-bootstrap';
import {
  applyButtonBarChange,
  BsButtonBarComponent,
  type ButtonBarChange,
  type ButtonBarCommand,
  type ButtonBarGroup,
  type ButtonBarMode,
} from '@mintplayer/ng-bootstrap/button-bar';
import { BsButtonTypeDirective } from '@mintplayer/ng-bootstrap/button-type';
import { BsCodeSnippetComponent } from '@mintplayer/ng-bootstrap/code-snippet';
import { BsPriorityNavComponent, BsPriorityNavItemTemplateDirective, type PriorityNavItem } from '@mintplayer/ng-bootstrap/priority-nav';
import { dedent } from 'ts-dedent';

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

@Component({
  selector: 'demo-dock',
  templateUrl: './dock.component.html',
  styleUrls: ['./dock.component.scss'],
  imports: [CommonModule, BsButtonTypeDirective, BsButtonBarComponent, BsDockManagerComponent, BsDockManagerPaneDirective, BsBadgeComponent, BsCodeSnippetComponent, BsPriorityNavComponent, BsPriorityNavItemTemplateDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DockComponent {
  readonly dockManager = viewChild(BsDockManagerComponent);

  readonly Color = Color;
  readonly isDevMode = isDevMode();

  layout = signal<DockLayoutInput>({
    root: {
      kind: 'split',
      direction: 'horizontal',
      sizes: [1, 2],
      children: [
        {
          kind: 'stack',
          panes: ['panel-1', 'panel-2'],
          activePane: 'panel-1',
        },
        {
          kind: 'split',
          direction: 'vertical',
          sizes: [2, 1],
          children: [
            {
              kind: 'stack',
              panes: ['panel-3'],
            },
            {
              kind: 'stack',
              panes: ['panel-4'],
              activePane: 'panel-4',
            },
          ],
        },
      ],
    },
    floating: [
      {
        id: 'floating-panel-5',
        root: {
          kind: 'stack',
          panes: ['panel-5'],
          activePane: 'panel-5',
        },
        activePane: 'panel-5',
        bounds: { left: 680, top: 96, width: 320, height: 220 },
      },
      {
        id: 'floating-secondary',
        root: {
          kind: 'stack',
          panes: ['panel-floating'],
          activePane: 'panel-floating',
        },
        activePane: 'panel-floating',
        bounds: { left: 520, top: 320, width: 300, height: 210 },
      },
    ],
  });

  private readonly initialLayout = this.layout();

  /** Which way Back and Forward lead somewhere (#487); the dock says when it changes. */
  readonly history = signal<DockHistoryChangeEventDetail>({ back: false, forward: false });

  /** Closed panes come back, at their first place. */
  resetLayout(): void {
    this.layout.set(this.initialLayout);
  }

  /** Titles and kinds live beside the layout, never in it (#474). The floating ones are tool windows. */
  readonly panes: DockPanesOptions = {
    'panel-1': { title: 'Panel 1', closable: false },
    'panel-2': { title: 'Panel 2' },
    // A maximise button at the end of its tab strip (#507); every other stack maximises by the gestures.
    'panel-3': { title: 'Panel 3', maximizeButton: true },
    'panel-4': { title: 'Panel 4' },
    'panel-5': { title: 'Panel 5', kind: 'tool' },
    'panel-floating': { title: 'Floating Utilities', kind: 'tool' },
  };

  /* ----- a CAD-like shell: trays, palettes, a locked drawing (#474) ----- */

  readonly cadPanes: DockPanesOptions = {
    drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
    draw: { title: 'Draw', kind: 'tool', size: 'auto', maximizeButton: true },
    modify: { title: 'Modify', kind: 'tool', size: 'auto' },
    properties: { title: 'Properties', kind: 'tool' },
    standard: { title: 'Standard', kind: 'toolbar' },
    status: { title: 'Status bar', kind: 'toolbar', closable: false },
  };

  // No `sizes`: the dock fits Draw to its content once, then it resizes like any other (#493).
  // Properties starts auto-hidden on the right (#494): a tab on the strip slides it out.
  readonly cadLayout = signal<DockLayoutInput>({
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
  });

  readonly cadProperties = [
    { name: 'Layer', value: '0' },
    { name: 'Colour', value: 'ByLayer' },
    { name: 'Line type', value: 'Continuous' },
    { name: 'Line weight', value: '0.25 mm' },
  ];

  /** Every palette beside the drawing goes to its strip (#494): a pure function, like the Windows menu. */
  autoHideAll(): void {
    this.cadLayout.set(autoHideAllDockPanes(this.cadLayout(), this.cadPanes));
  }

  readonly drawTools = [
    { name: 'Line', glyph: '╱' },
    { name: 'Rectangle', glyph: '▭' },
    { name: 'Circle', glyph: '◯' },
    { name: 'Polygon', glyph: '⬠' },
  ];
  readonly modifyTools = [
    { name: 'Move', glyph: '✥' },
    { name: 'Rotate', glyph: '⟳' },
    { name: 'Mirror', glyph: '⇋' },
  ];
  /** The Standard toolbar is a button bar: what does not fit moves into its More menu (#483 D10). */
  readonly cadCommands: ButtonBarCommand[] = [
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
  readonly standardGroups = signal<readonly ButtonBarGroup[]>(STANDARD_GROUPS);
  readonly standardChanged = computed(() => this.standardGroups() !== STANDARD_GROUPS);
  readonly standardMode = signal<ButtonBarMode>('use');
  readonly lastCommand = signal<string | null>(null);

  onStandardChange(change: ButtonBarChange): void {
    this.standardGroups.update((groups) => (change.type === 'reset' ? STANDARD_GROUPS : applyButtonBarChange(groups, change)));
  }

  private readonly cadWindowNames = ['draw', 'modify', 'properties', 'standard'];

  /** Opens a closed pane where it stood, or brings an open one to the front (a floating one is raised, an auto-hidden one slides out). */
  showWindow(pane: string): void {
    this.cadLayout.set(showDockPane(this.cadLayout(), pane, this.cadPanes));
  }

  readonly reconcileReport = signal<{ dropped: string[]; added: string[] } | null>(null);

  /** Restores a layout saved by an older version: unknown panes go, new ones get a place. */
  restoreStaleLayout(): void {
    const result = reconcileDockLayout(STALE_CAD_LAYOUT, {
      panes: Object.keys(this.cadPanes),
      paneOptions: this.cadPanes,
      place: (pane) =>
        pane === 'modify' ? { kind: 'floating', bounds: { left: 420, top: 64 } } : pane === 'properties' ? { kind: 'autoHidden', side: 'right' } : 'closed',
    });
    this.cadLayout.set(result.layout);
    this.reconcileReport.set({ dropped: result.dropped, added: result.added });
  }

  /** The Windows menu: one toggle per pane that can close, ticked while it is open. */
  readonly cadWindows = computed(() => {
    const open = new Set(dockOpenPanes(this.cadLayout()));
    return this.cadWindowNames.map((pane) => ({ pane, title: this.cadPanes[pane]?.title ?? pane, open: open.has(pane) }));
  });

  toggleWindow(pane: string): void {
    const layout = this.cadLayout();
    this.cadLayout.set(isDockPaneOpen(layout, pane) ? closeDockPane(layout, pane, this.cadPanes) : openDockPane(layout, pane, this.cadPanes));
  }

  /* ----- a layout that arrives late (#498) ----- */

  private readonly injector = inject(Injector);

  readonly phonePanes: DockPanesOptions = {
    drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
    draw: { title: 'Draw', kind: 'tool', size: 'auto' },
    modify: { title: 'Modify', kind: 'tool', size: 'auto' },
  };

  readonly phoneLayout = signal<DockLayoutInput>(PHONE_BARE);

  constructor() {
    afterNextRender(() => this.arrangePhone());
  }

  /**
   * As an app that knows its layout only once the dock is on screen: the drawing alone, then, after the next
   * render, the palettes below it with Draw in front. `showDockPane` hands the split back without weights, so the
   * dock still fits it, however late it arrives.
   */
  arrangePhone(): void {
    this.phoneLayout.set(PHONE_BARE);
    afterNextRender(() => this.phoneLayout.set(showDockPane(PHONE_LAYOUT, 'draw', this.phonePanes)), { injector: this.injector });
  }

  /* ----- a layout that replaces another (#511), and More in a toolbar (#512) ----- */

  readonly taskPanes: DockPanesOptions = {
    drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
    sheets: { title: 'Sheets', kind: 'tool' },
    notes: { title: 'Notes', kind: 'tool' },
    scale: { title: 'Scale', kind: 'tool' },
    properties: { title: 'Properties', kind: 'tool' },
    draw: { title: 'Draw', kind: 'tool', size: 'auto' },
    modify: { title: 'Modify', kind: 'tool', size: 'auto' },
    actions: { title: 'Actions', kind: 'toolbar' },
  };
  readonly drawing = signal(false);
  readonly taskLayout = signal<DockLayoutInput>(READ_LAYOUT);
  readonly taskActions: PriorityNavItem[] = ['New', 'Open', 'Save', 'Print', 'Undo', 'Redo', 'Zoom in', 'Zoom out', 'Zoom to fit', 'Layers', 'Measure', 'Comments', 'Share', 'Export'].map((label) => ({ key: label, label }));
  readonly lastAction = signal<string | null>(null);

  switchTask(): void {
    this.drawing.update((drawing) => !drawing);
    this.taskLayout.set(this.drawing() ? DRAW_LAYOUT : READ_LAYOUT);
  }

  liveLayout = signal<DockLayoutInput | undefined>(undefined);
  savedLayout = signal<DockLayoutSnapshot | undefined>(undefined);

  saveLayout(): void {
    if (!this.dockManager()) {
      return;
    }

    this.savedLayout.set(this.dockManager()!.captureLayout());
  }

  readonly layoutError = signal<string | null>(null);

  /** Restores a layout from JSON, e.g. one captured above. */
  applyLayout(json: string): void {
    try {
      this.layout.set(JSON.parse(json));
      this.layoutError.set(null);
    } catch (error) {
      this.layoutError.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected readonly snippetBasicHtml = dedent`
    <bs-dock-manager [(layout)]="layout" [panes]="panes">
      <ng-container *bsDockManagerPane="let pane">
        @switch (pane) {
          @case ('panel-1') { <div class="p-3"><h3>Panel 1</h3></div> }
          @case ('panel-2') { <div class="p-3"><h3>Panel 2</h3></div> }
          @case ('panel-3') { <div class="p-3"><h3>Panel 3</h3></div> }
        }
      </ng-container>
    </bs-dock-manager>
  `;

  protected readonly snippetHistoryHtml = dedent`
    <!-- aria-disabled, not disabled: a disabled button would drop the focus at the end of the way back -->
    <button type="button" [attr.aria-disabled]="!history().back" (click)="dock.goBack()">Back</button>
    <button type="button" [attr.aria-disabled]="!history().forward" (click)="dock.goForward()">Forward</button>

    <bs-dock-manager #dock [(layout)]="layout" [panes]="panes"
                     (historyChange)="history.set($event)" (paneActivated)="active.set($event.pane)"
                     (panesClosed)="closed($event.panes)">
      …
    </bs-dock-manager>
  `;

  protected readonly snippetBasicTs = dedent`
    import { Component, signal } from '@angular/core';
    import {
      BsDockManagerComponent,
      BsDockManagerPaneDirective,
      DockLayoutInput,
      DockPanesOptions,
    } from '@mintplayer/ng-bootstrap/dock';

    @Component({
      selector: 'my-workspace',
      templateUrl: './my-workspace.component.html',
      imports: [BsDockManagerComponent, BsDockManagerPaneDirective],
    })
    export class MyWorkspaceComponent {
      layout = signal<DockLayoutInput>({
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
      });

      // Titles and options are set by code, never stored in the layout.
      readonly panes: DockPanesOptions = {
        'panel-1': { title: 'Panel 1', closable: false }, // no ×: the user cannot close it
        'panel-2': { title: 'Panel 2' },
        'panel-3': { title: 'Panel 3' },
      };
    }
  `;

  protected readonly snippetToolsTs = dedent`
    // Pane kinds: 'document' (the default), 'tool' (a caption on top, small tabs
    // at the bottom) and 'toolbar' (lives in a tray along an edge, or floats).
    readonly panes: DockPanesOptions = {
      drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
      // Starts as wide (or tall) as its content; the user resizes it, and its content scrolls when it is too small.
      // To pin a width, give it the same minWidth and maxWidth. maximizeButton puts a maximise button in its caption;
      // every pane maximises by a double-click, Shift+Alt+Enter and its menu anyway (maximizable: false stops that).
      draw: { title: 'Draw', kind: 'tool', size: 'auto', maximizeButton: true },
      // A tool beside the documents can auto-hide: its caption has a pin button. canAutoHide: false keeps it pinned.
      properties: { title: 'Properties', kind: 'tool' },
      standard: { title: 'Standard', kind: 'toolbar' },
      status: { title: 'Status bar', kind: 'toolbar', closable: false },
    };

    layout = signal<DockLayoutInput>({
      root: {
        kind: 'split',
        direction: 'horizontal',
        children: [{ kind: 'stack', panes: ['draw'] }, { kind: 'stack', panes: ['drawing'] }],
      },
      // A window with no width or height takes its content's size.
      floating: [{ bounds: { left: 420, top: 64 }, root: { kind: 'stack', panes: ['modify'] } }],
      // A tab on the right strip; its slide-out takes 22% of the docked area.
      autoHidden: [{ side: 'right', panes: ['properties'], at: [], share: 0.22 }],
      toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
    });

    // Every palette beside the documents to its strip; pinDockPane puts one back.
    autoHideAll() {
      this.layout.set(autoHideAllDockPanes(this.layout(), this.panes));
    }

    // A Windows menu: pure functions over the layout, in every framework.
    toggle(pane: string) {
      const layout = this.layout();
      this.layout.set(isDockPaneOpen(layout, pane)
        ? closeDockPane(layout, pane, this.panes)
        : openDockPane(layout, pane, this.panes)); // back where it stood
    }
  `;

  protected readonly snippetToolsHtml = dedent`
    <bs-dock-manager [(layout)]="layout" [panes]="panes">
      <ng-container *bsDockManagerPane="let pane; let orientation = orientation">
        @switch (pane) {
          <!-- 'vertical' beside the drawing, 'horizontal' above or below it, or floating -->
          @case ('draw') { <my-palette [orientation]="orientation" /> }
          <!-- a button bar moves what does not fit into its More menu -->
          @case ('standard') {
            <bs-button-bar aria-label="Standard commands" [commands]="commands" [groups]="groups()" [orientation]="orientation" />
          }
        }
      </ng-container>
    </bs-dock-manager>
  `;

  protected readonly snippetFloatingTs = dedent`
    // Floating panes are tear-off windows positioned in screen pixels.
    // Drag a tab out of its stack — or press M then F on a focused tab —
    // and the dock writes back a layout with the pane moved into the floating[] array.
    layout = signal<DockLayoutInput>({
      root: {
        kind: 'stack',
        panes: ['main'],
        activePane: 'main',
      },
      floating: [
        {
          id: 'floating-inspector',
          root: { kind: 'stack', panes: ['inspector'], activePane: 'inspector' },
          activePane: 'inspector',
          bounds: { left: 680, top: 96, width: 320, height: 220 },
        },
      ],
    });
    readonly panes: DockPanesOptions = {
      main: { title: 'Editor' },
      inspector: { title: 'Inspector', kind: 'tool' },
    };
  `;

  protected readonly snippetCaptureTs = dedent`
    // Persist the user's arrangement. captureLayout() returns a fresh
    // DockLayoutSnapshot you can JSON.stringify into localStorage / a DB.
    readonly dockManager = viewChild(BsDockManagerComponent);

    saveLayout(): void {
      const snapshot = this.dockManager()?.captureLayout();
      if (snapshot) localStorage.setItem('dock-layout', JSON.stringify(snapshot));
    }

    restoreLayout(): void {
      const raw = localStorage.getItem('dock-layout');
      if (raw) this.layout.set(JSON.parse(raw));
    }
  `;

  protected readonly snippetTaskHtml = dedent`
    <!-- One layout per task. Where a split has no sizes, the dock fits the panes with a size to their content. -->
    <bs-dock-manager [(layout)]="layout" [panes]="panes">
      <ng-container *bsDockManagerPane="let pane">
        @switch (pane) {
          @case ('actions') {
            <bs-priority-nav label="Actions" [items]="actions">
              <button *bsPriorityNavItemTemplate="let item" type="button" class="btn btn-sm btn-light" (click)="run(item)">{{ item.label }}</button>
            </bs-priority-nav>
          }
        }
      </ng-container>
    </bs-dock-manager>
  `;

  protected readonly snippetShowTs = dedent`
    import { reconcileDockLayout, showDockPane } from '@mintplayer/ng-bootstrap/dock';

    // "Show Draw": open it where it stood, or bring it to the front.
    show(pane: string): void {
      this.layout.set(showDockPane(this.layout(), pane, this.panes));
    }

    // A layout saved by an older version of the app.
    restore(saved: unknown): void {
      const { layout, dropped, added } = reconcileDockLayout(saved, {
        panes: Object.keys(this.panes),   // every pane the app has now
        paneOptions: this.panes,
        place: (pane) => pane === 'modify' ? { kind: 'floating', bounds: { left: 420, top: 64 } } : 'closed',
      });
      this.layout.set(layout);
      console.log('dropped', dropped, 'added', added);
    }
  `;
}

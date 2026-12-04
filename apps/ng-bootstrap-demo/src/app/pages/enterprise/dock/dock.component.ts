import { CommonModule } from '@angular/common';
import { Component, computed, isDevMode, signal, viewChild, ChangeDetectionStrategy} from '@angular/core';
import { BsBadgeComponent } from '@mintplayer/ng-bootstrap/badge';
import {
  BsDockManagerComponent,
  BsDockManagerPaneDirective,
  DockLayoutInput,
  DockLayoutSnapshot,
  DockPanesOptions,
  closeDockPane,
  dockOpenPanes,
  isDockPaneOpen,
  openDockPane,
} from '@mintplayer/ng-bootstrap/dock';
import { Color } from '@mintplayer/ng-bootstrap';
import { BsButtonTypeDirective } from '@mintplayer/ng-bootstrap/button-type';
import { BsCodeSnippetComponent } from '@mintplayer/ng-bootstrap/code-snippet';
import { dedent } from 'ts-dedent';

@Component({
  selector: 'demo-dock',
  templateUrl: './dock.component.html',
  styleUrls: ['./dock.component.scss'],
  imports: [CommonModule, BsButtonTypeDirective, BsDockManagerComponent, BsDockManagerPaneDirective, BsBadgeComponent, BsCodeSnippetComponent],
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

  /** Titles and kinds live beside the layout, never in it (#474). The floating ones are tool windows. */
  readonly panes: DockPanesOptions = {
    'panel-1': { title: 'Panel 1' },
    'panel-2': { title: 'Panel 2' },
    'panel-3': { title: 'Panel 3' },
    'panel-4': { title: 'Panel 4' },
    'panel-5': { title: 'Panel 5', kind: 'tool' },
    'panel-floating': { title: 'Floating Utilities', kind: 'tool' },
  };

  /* ----- a CAD-like shell: trays, palettes, a locked drawing (#474) ----- */

  readonly cadPanes: DockPanesOptions = {
    drawing: { title: 'Drawing', chrome: 'none', closable: false, movable: false, floatable: false },
    draw: { title: 'Draw', kind: 'tool', size: 'auto' },
    modify: { title: 'Modify', kind: 'tool', size: 'auto' },
    standard: { title: 'Standard', kind: 'toolbar' },
    status: { title: 'Status bar', kind: 'toolbar', closable: false },
  };

  readonly cadLayout = signal<DockLayoutInput>({
    root: {
      kind: 'split',
      direction: 'horizontal',
      sizes: [1, 5],
      children: [
        { kind: 'stack', panes: ['draw'] },
        { kind: 'stack', panes: ['drawing'] },
      ],
    },
    floating: [{ bounds: { left: 420, top: 64 }, root: { kind: 'stack', panes: ['modify'] } }],
    toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
  });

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
  readonly standardCommands = ['New', 'Open', 'Save', 'Undo', 'Redo', 'Cut', 'Copy', 'Paste', 'Zoom in', 'Zoom out', 'Zoom to fit'];

  private readonly cadWindowNames = ['draw', 'modify', 'standard'];

  /** The Windows menu: one toggle per pane that can close, ticked while it is open. */
  readonly cadWindows = computed(() => {
    const open = new Set(dockOpenPanes(this.cadLayout()));
    return this.cadWindowNames.map((pane) => ({ pane, title: this.cadPanes[pane]?.title ?? pane, open: open.has(pane) }));
  });

  toggleWindow(pane: string): void {
    const layout = this.cadLayout();
    this.cadLayout.set(isDockPaneOpen(layout, pane) ? closeDockPane(layout, pane, this.cadPanes) : openDockPane(layout, pane, this.cadPanes));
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
        'panel-1': { title: 'Panel 1' },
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
      draw: { title: 'Draw', kind: 'tool', size: 'auto' }, // as wide (or tall) as its content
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
      toolbars: { top: [{ panes: ['standard'] }], bottom: [{ panes: ['status'] }] },
    });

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
          @case ('standard') { <my-toolbar /> }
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
}

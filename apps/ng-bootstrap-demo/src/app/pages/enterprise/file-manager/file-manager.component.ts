/// <reference types="../../../../types" />

import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { useBootstrap } from '@mintplayer/ng-bootstrap/machine';
import { bootstrapFormsPage } from '@mintplayer/ui-core/bootstrap/forms';
import { bootstrapAlertPage } from '@mintplayer/ui-core/bootstrap/alert';
import { bootstrapBadgePage } from '@mintplayer/ui-core/bootstrap/badge';
import { FormsModule } from '@angular/forms';
import {
  BsFileManagerCellTemplateDirective,
  BsFileManagerComponent,
  DEFAULT_FILE_MANAGER_MESSAGES,
  type ConflictResolver,
  type DialogResolver,
  type FileManagerMessages,
  type FileSystemNode,
  type FileManagerSelectionMode,
  type FileManagerViewMode,
  type OperationEventDetail,
  type UploadCancelEventDetail,
  type UploadEntry,
  type UploadRequestEventDetail,
  type FileManagerIconResolver,
} from '@mintplayer/ng-bootstrap/file-manager';
import type { FileManagerInputs } from '@mintplayer/ui-core/file-manager';
import { BsCheckboxComponent } from '@mintplayer/ng-bootstrap/checkbox';
import { BsSelectComponent, BsSelectOption } from '@mintplayer/ng-bootstrap/select';
import { BsGridComponent, BsGridRowDirective, BsGridColumnDirective } from '@mintplayer/ng-bootstrap/grid';
import { BsCodeSnippetComponent } from '@mintplayer/ng-bootstrap/code-snippet';
import { dedent } from 'ts-dedent';
import { makeMockFileSystem } from './mock-data';
import {
  LIBRARY_COLUMNS,
  LIBRARY_COMMANDS,
  LIBRARY_INITIAL_SORT,
  LIBRARY_NODES,
  LIBRARY_TREE_SIZE,
  addUploadedDrawing,
  applyOperation,
  commandText,
  createUploadSimulator,
  errorText,
  libraryHref,
  libraryIcon,
  libraryMessages,
  libraryNamesClash,
  libraryRenameOnLeave,
  libraryUploadName,
  sortText,
  treeSizeText,
} from './drawing-library';

type DemoLocale = 'en' | 'nl' | 'fr';

/** The language switch's locale for dates and numbers. */
const INTL_LOCALES: Record<DemoLocale, string> = { en: 'en', nl: 'nl-BE', fr: 'fr-BE' };

@Component({
  selector: 'demo-file-manager',
  templateUrl: './file-manager.component.html',
  styleUrls: ['./file-manager.component.scss'],
  imports: [
    FormsModule,
    BsFileManagerComponent,
    BsFileManagerCellTemplateDirective,
    BsCheckboxComponent,
    BsSelectComponent,
    BsSelectOption,
    BsGridComponent,
    BsGridRowDirective,
    BsGridColumnDirective,
    BsCodeSnippetComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FileManagerDemoComponent {
  private readonly icons = signal<Map<string, string>>(new Map());

  // ─── Demo state ──────────────────────────────────────────────────────────
  readonly nodes = signal<FileSystemNode[]>(makeMockFileSystem());
  readonly currentFolderId = signal<string | null>(null);
  readonly selectedIds = signal<string[]>([]);

  // Toggleable B2B feature switches.
  readonly allowUpload = signal<boolean>(true);
  readonly viewMode = signal<FileManagerViewMode>('list');
  readonly selectionMode = signal<FileManagerSelectionMode>('multiple');
  readonly useCustomDialog = signal<boolean>(false);
  readonly useConflictResolver = signal<boolean>(false);
  readonly readOnlyDocs = signal<boolean>(false);
  readonly lazyMode = signal<boolean>(false);
  readonly locale = signal<DemoLocale>('en');
  readonly intlLocale = computed(() => INTL_LOCALES[this.locale()]);

  // ─── i18n ────────────────────────────────────────────────────────────────
  /** Messages overrides per locale. Strings the consumer doesn't override
   *  fall back to DEFAULT_FILE_MANAGER_MESSAGES. */
  readonly messages = computed<Partial<FileManagerMessages>>(() => {
    switch (this.locale()) {
      case 'nl':
        return {
          home: 'Start',
          newFolder: 'Nieuwe map',
          rename: 'Hernoemen',
          delete: 'Verwijderen',
          cut: 'Knippen',
          copy: 'Kopiëren',
          paste: 'Plakken',
          upload: 'Uploaden',
          searchPlaceholder: 'Zoeken…',
          loading: 'Bezig met laden…',
          noFilesOrFolders: 'Geen bestanden of mappen',
          dropFilesToUpload: '↓ Sleep bestanden hierheen om te uploaden ↓',
          name: 'Naam',
          size: 'Grootte',
          modified: 'Gewijzigd',
          type: 'Type',
          location: 'Locatie',
          folder: 'Map',
          file: 'Bestand',
          folders: 'Mappen',
          itemCount: (n) => `${n} item${n === 1 ? '' : 's'}`,
          deleteConfirm: (nodes) => (nodes.length === 1 ? `"${nodes[0].name}" verwijderen?` : `${nodes.length} items verwijderen?`),
          folderNamePrompt: 'Mapnaam',
          defaultNewFolderName: 'Nieuwe map',
          nameTaken: (name) => `Er bestaat hier al een item met de naam ${name}.`,
        };
      case 'fr':
        return {
          home: 'Accueil',
          newFolder: 'Nouveau dossier',
          rename: 'Renommer',
          delete: 'Supprimer',
          cut: 'Couper',
          copy: 'Copier',
          paste: 'Coller',
          upload: 'Téléverser',
          searchPlaceholder: 'Rechercher…',
          loading: 'Chargement…',
          noFilesOrFolders: 'Aucun fichier ou dossier',
          dropFilesToUpload: '↓ Déposez les fichiers ici pour les téléverser ↓',
          name: 'Nom',
          size: 'Taille',
          modified: 'Modifié',
          type: 'Type',
          location: 'Emplacement',
          folder: 'Dossier',
          file: 'Fichier',
          folders: 'Dossiers',
          itemCount: (n) => `${n} élément${n === 1 ? '' : 's'}`,
          deleteConfirm: (nodes) => (nodes.length === 1 ? `Supprimer « ${nodes[0].name} » ?` : `Supprimer ${nodes.length} éléments ?`),
          folderNamePrompt: 'Nom du dossier',
          defaultNewFolderName: 'Nouveau dossier',
          nameTaken: (name) => `Un élément nommé ${name} existe déjà ici.`,
        };
      default:
        return DEFAULT_FILE_MANAGER_MESSAGES;
    }
  });

  // ─── Per-node permissions ───────────────────────────────────────────────
  /** When `readOnlyDocs` is true, the "Documents" folder rejects every
   *  mutating operation. Demonstrates `FileSystemNode.allowOperations`. */
  readonly effectiveNodes = computed<FileSystemNode[]>(() => {
    const ns = this.nodes();
    if (!this.readOnlyDocs()) return ns;
    return ns.map((n) =>
      n.id === 'docs' || this.isDescendantOf(n, 'docs', ns)
        ? { ...n, allowOperations: { rename: false, delete: false, cut: false, newFolder: false, paste: false, upload: false } }
        : n,
    );
  });

  // ─── Lazy tree ───────────────────────────────────────────────────────────
  /** In lazy mode the demo only seeds the top-level folders. Expansion of
   *  any folder triggers `loadChildren`, which simulates a 600 ms backend
   *  fetch and returns the matching subtree from the full mock. */
  readonly nodesForFm = computed<FileSystemNode[]>(() =>
    this.lazyMode()
      ? this.effectiveNodes().filter((n) => n.parentId === null)
      : this.effectiveNodes(),
  );

  loadChildren = async (parentId: string): Promise<FileSystemNode[]> => {
    await new Promise((r) => setTimeout(r, 600));
    return makeMockFileSystem().filter((n) => n.parentId === parentId);
  };

  // ─── Custom dialogs ─────────────────────────────────────────────────────
  /** Replaces `window.confirm` / `window.prompt`. In real apps this opens
   *  `bs-modal`. Here we use a simple Promise-based wrapper around the
   *  native dialogs but flag them as "custom" via a console log. */
  dialogResolver: DialogResolver = async (req) => {
    if (req.kind === 'confirm') {
      // In production: open a bs-modal with the message and resolve on click.
      return window.confirm(`[Custom dialog] ${req.message}`);
    }
    return window.prompt(`[Custom dialog] ${req.label}`, req.defaultValue ?? '');
  };

  conflictResolver: ConflictResolver = async (req) => {
    // In production: open a bs-modal with Replace / Skip / Keep both buttons.
    const choice = window.prompt(
      `"${req.incomingName}" already exists in this folder.\n` +
        `Type one of: replace / skip / rename:newname`,
      'rename:' + req.incomingName + ' (1)',
    );
    if (!choice) return { action: 'skip' };
    if (choice === 'replace') return { action: 'replace' };
    if (choice === 'skip') return { action: 'skip' };
    if (choice.startsWith('rename:')) return { action: 'rename', newName: choice.slice(7) };
    return { action: 'skip' };
  };

  // ─── Wiring ─────────────────────────────────────────────────────────────
  readonly activeDialogResolver = computed(() =>
    this.useCustomDialog() ? this.dialogResolver : undefined,
  );

  readonly activeConflictResolver = computed(() =>
    this.useConflictResolver() ? this.conflictResolver : undefined,
  );

  readonly activeLoadChildren = computed(() =>
    this.lazyMode() ? this.loadChildren : undefined,
  );

  /** Toasts: error messages re-emitted via the `(errorReported)` event. */
  readonly toasts = signal<{ id: string; message: string }[]>([]);

  iconResolver: FileManagerIconResolver = (iconKey) => this.icons().get(iconKey);

  // ─── Drawing library (#479) ─────────────────────────────────────────────
  readonly libraryNodes = signal<FileSystemNode[]>([...LIBRARY_NODES]);
  readonly librarySort = signal<FileManagerInputs['sortColumns']>(LIBRARY_INITIAL_SORT);
  readonly libraryUploads = signal<FileManagerInputs['uploads']>([]);
  readonly librarySortText = computed(() => sortText(this.librarySort() ?? []));
  readonly libraryCommand = signal('Last command: none');
  readonly libraryError = signal('Last error: none');
  readonly libraryColumns = LIBRARY_COLUMNS;
  readonly libraryCommands = LIBRARY_COMMANDS;
  readonly libraryHref = libraryHref;
  readonly libraryIcon = libraryIcon;
  readonly libraryUploadName = libraryUploadName;
  readonly libraryNamesClash = libraryNamesClash;
  readonly libraryMessages = libraryMessages(() => this.libraryNodes());
  readonly libraryRenameOnLeave = libraryRenameOnLeave;
  // #481 D7: the tree's width, written back when a divider moves.
  readonly libraryTreeSize = signal<FileManagerInputs['treeSize']>(LIBRARY_TREE_SIZE);
  readonly libraryTreeSizeText = computed(() => treeSizeText(this.libraryTreeSize()));
  readonly libraryTreeSizeDefault = LIBRARY_TREE_SIZE;
  readonly commandText = commandText;
  readonly errorText = errorText;
  readonly libraryUploader = createUploadSimulator(
    (change) => this.libraryUploads.update((uploads) => change(uploads ?? [])),
    (upload) => this.libraryNodes.update((nodes) => addUploadedDrawing(nodes, upload)),
  );

  onLibraryOperation(op: OperationEventDetail): void {
    this.libraryNodes.update((nodes) => applyOperation(nodes, op));
  }

  /** Timers of the existing instance's simulated uploads, so a Cancel can stop one. */
  private uploadTimers = new Map<string, ReturnType<typeof setInterval>>();

  constructor() {
    // Raw Bootstrap markup on this page: it installs the verbatim parts itself, never globally (#452).
    // The badge is the Drawing library's cell template.
    useBootstrap(bootstrapFormsPage, bootstrapAlertPage, bootstrapBadgePage);
    inject(DestroyRef).onDestroy(() => {
      this.libraryUploader.dispose();
      [...this.uploadTimers.values()].map((timer) => clearInterval(timer));
    });
    this.preloadIcons([
      'folder', 'folder-fill', 'file', 'file-earmark',
      'file-text', 'file-pdf', 'file-word', 'file-excel',
      'file-image', 'file-music', 'file-zip',
      'folder-image', 'folder-music', 'folder-code',
    ]);
  }

  private preloadIcons(keys: ReadonlyArray<string>): void {
    Promise.all(
      keys.map(async (key) => {
        try {
          const mod = await import(`bootstrap-icons/icons/${key}.svg`);
          return [key, mod.default as string] as const;
        } catch {
          return [key, ''] as const;
        }
      }),
    ).then((entries) => {
      const map = new Map<string, string>();
      entries.forEach(([k, v]) => {
        if (v) map.set(k, v);
      });
      this.icons.set(map);
    });
  }

  // ─── Operation handler (canonical wiring) ───────────────────────────────
  onOperation(op: OperationEventDetail, fm: BsFileManagerComponent): void {
    const current = this.nodes();

    if (op.kind === 'rename') {
      // Real apps: mark pending, PATCH /api/nodes/:id, clearPending on completion.
      fm.markPending(op.nodeId, 'rename');
      this.simulateBackendDelay()
        .then(() => {
          this.nodes.set(
            current.map((n) => (n.id === op.nodeId ? { ...n, name: op.newName } : n)),
          );
        })
        .catch(() => fm.reportError(`Could not rename "${op.previousName}".`, op.nodeId))
        .finally(() => fm.clearPending(op.nodeId));
      return;
    }

    if (op.kind === 'delete') {
      const drop = new Set<string>(op.nodeIds);
      let changed = true;
      while (changed) {
        changed = false;
        for (const n of current) {
          if (n.parentId !== null && drop.has(n.parentId) && !drop.has(n.id)) {
            drop.add(n.id);
            changed = true;
          }
        }
      }
      op.nodeIds.forEach((id) => fm.markPending(id, 'delete'));
      this.simulateBackendDelay()
        .then(() => this.nodes.set(current.filter((n) => !drop.has(n.id))))
        .catch(() => fm.reportError(`Could not delete the selected items.`))
        .finally(() => op.nodeIds.forEach((id) => fm.clearPending(id)));
      return;
    }

    if (op.kind === 'new-folder') {
      const id = `new-${Date.now()}`;
      const folder: FileSystemNode = {
        id,
        parentId: op.parentId,
        name: op.name,
        type: 'folder',
        iconKey: 'folder',
        modifiedAt: new Date().toISOString().slice(0, 10),
      };
      this.nodes.set([...current, folder]);
      return;
    }

    if (op.kind === 'paste') {
      const sourceIds = new Set(op.sourceIds);
      const conflicts = op.conflicts ?? {};
      const filteredSourceIds = op.sourceIds.filter((id) => conflicts[id]?.action !== 'skip');
      const renameMap = new Map<string, string>();
      for (const [id, decision] of Object.entries(conflicts)) {
        if (decision.action === 'rename' && decision.newName) renameMap.set(id, decision.newName);
      }
      if (op.mode === 'cut') {
        this.nodes.set(
          current
            .filter((n) => {
              // Drop existing same-name children in the target folder when replacing.
              return !Object.entries(conflicts).some(
                ([sourceId, decision]) =>
                  decision.action === 'replace' &&
                  n.parentId === op.targetFolderId &&
                  current.find((s) => s.id === sourceId)?.name === n.name &&
                  n.id !== sourceId,
              );
            })
            .map((n) =>
              filteredSourceIds.includes(n.id)
                ? {
                    ...n,
                    parentId: op.targetFolderId,
                    name: renameMap.get(n.id) ?? n.name,
                  }
                : n,
            ),
        );
      } else {
        const copies = duplicateBranches(current, filteredSourceIds, op.targetFolderId, renameMap);
        this.nodes.set([...current, ...copies]);
      }
      return;
    }
  }

  // ─── Upload pipeline (canonical wiring) ─────────────────────────────────
  onUpload(req: UploadRequestEventDetail, fm: BsFileManagerComponent): void {
    const stamp = new Date().toISOString().slice(0, 10);

    // Optimistic: register the file node immediately. A real app might delay
    // this until the server confirms — depends on UX preference.
    const newNodes: FileSystemNode[] = req.files.map((file, idx) => ({
      id: req.uploads[idx].id,
      parentId: req.targetFolderId,
      name: this.resolveUploadName(file.name, req, idx),
      type: 'file',
      size: file.size,
      mimeType: file.type || 'File',
      iconKey: this.guessIconKey(file.name),
      modifiedAt: stamp,
    }));
    this.nodes.set([...this.nodes(), ...newNodes]);

    // Drive the component's uploads panel from the simulated pipeline.
    this.uploadTimers = new Map([...this.uploadTimers, ...req.uploads.map((entry) => [entry.id, this.simulateUpload(entry, fm)] as const)]);
  }

  /** Cancel in the uploads panel: the entry is already marked cancelled, so stop its "request". */
  onUploadCancel(detail: UploadCancelEventDetail): void {
    clearInterval(this.uploadTimers.get(detail.id));
    this.uploadTimers = new Map([...this.uploadTimers].filter(([id]) => id !== detail.id));
    this.nodes.set(this.nodes().filter((n) => n.id !== detail.id));
  }

  private simulateUpload(entry: UploadEntry, fm: BsFileManagerComponent): ReturnType<typeof setInterval> {
    fm.reportUploadProgress(entry.id, { progress: 0, status: 'uploading' });
    let progress = 0;
    const tick = setInterval(() => {
      progress = Math.min(100, progress + 12);
      fm.reportUploadProgress(entry.id, { progress, status: progress >= 100 ? 'done' : 'uploading' });
      if (progress >= 100) clearInterval(tick);
    }, 180);
    return tick;
  }

  private resolveUploadName(originalName: string, req: UploadRequestEventDetail, idx: number): string {
    const resolution = req.conflictResolutions.find((c) => c.fileName === originalName);
    return resolution?.action === 'rename' && resolution.newName ? resolution.newName : originalName;
  }

  // ─── Error → toast bridge ───────────────────────────────────────────────
  onError(detail: { kind: string; message: string; nodeId?: string }): void {
    const id = `t-${Date.now()}`;
    this.toasts.set([...this.toasts(), { id, message: detail.message }]);
    setTimeout(() => {
      this.toasts.set(this.toasts().filter((t) => t.id !== id));
    }, 4000);
  }

  // ─── Misc ───────────────────────────────────────────────────────────────
  resetData(): void {
    this.nodes.set(makeMockFileSystem());
    this.currentFolderId.set(null);
    this.selectedIds.set([]);
  }

  private simulateBackendDelay(): Promise<void> {
    return new Promise((res) => setTimeout(res, 350));
  }

  private isDescendantOf(node: FileSystemNode, ancestorId: string, all: ReadonlyArray<FileSystemNode>): boolean {
    let cursor: string | null = node.parentId;
    while (cursor !== null) {
      if (cursor === ancestorId) return true;
      cursor = all.find((n) => n.id === cursor)?.parentId ?? null;
    }
    return false;
  }

  private guessIconKey(name: string): string {
    const lower = name.toLowerCase();
    if (lower.match(/\.(pdf)$/)) return 'file-pdf';
    if (lower.match(/\.(docx?|odt)$/)) return 'file-word';
    if (lower.match(/\.(xlsx?|ods)$/)) return 'file-excel';
    if (lower.match(/\.(png|jpe?g|gif|webp|svg)$/)) return 'file-image';
    if (lower.match(/\.(mp3|wav|flac|m4a|ogg)$/)) return 'file-music';
    if (lower.match(/\.(zip|tar|gz|7z|rar)$/)) return 'file-zip';
    if (lower.match(/\.(md|txt)$/)) return 'file-text';
    return 'file';
  }

  // ─── Code-snippet samples (rendered in the integration guide) ───────────
  readonly snippetOperationHandler = dedent`
    // Mark rows busy while the backend processes the change, then clear
    // on completion. Failures route through reportError() → (errorReported).
    onOperation(op: OperationEventDetail, fm: BsFileManagerComponent) {
      if (op.kind === 'rename') {
        fm.markPending(op.nodeId, 'rename');
        this.api.renameNode(op.nodeId, op.newName).then(
          () => { /* update local nodes signal */ },
          err => fm.reportError(err.message, op.nodeId),
        ).finally(() => fm.clearPending(op.nodeId));
      }
      // …handle 'delete', 'new-folder', 'paste' the same way.
    }`;

  readonly snippetUploadPipeline = dedent`
    // The (uploadRequest) event carries pre-registered UploadEntry IDs.
    // Drive your real XHR / fetch upload, then move each entry: the
    // component's Uploads panel shows its bar, Cancel and Dismiss.
    private requests = new Map<string, XMLHttpRequest>();

    onUpload(req: UploadRequestEventDetail, fm: BsFileManagerComponent) {
      this.requests = new Map([...this.requests, ...req.uploads.map(entry => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/upload');
        xhr.upload.addEventListener('progress', e =>
          fm.reportUploadProgress(entry.id, { progress: Math.round((e.loaded / e.total) * 100), status: 'uploading' }));
        // The bytes are in; the server still converts the file.
        xhr.upload.addEventListener('load', () =>
          fm.reportUploadProgress(entry.id, { phase: 'Converting…' }));
        xhr.addEventListener('load', () =>
          fm.reportUploadProgress(entry.id, { progress: 100, status: 'done', phase: null }));
        xhr.addEventListener('error', () =>
          fm.reportUploadProgress(entry.id, { status: 'error', error: 'Network error', phase: null }));
        const fd = new FormData();
        fd.append('file', entry.file, entry.name);
        xhr.send(fd);
        return [entry.id, xhr] as const;
      })]);
    }

    // (uploadCancel): the entry is already marked cancelled; abort its request.
    onUploadCancel({ id }: UploadCancelEventDetail) {
      this.requests.get(id)?.abort();
    }`;

  readonly snippetDialogResolver = dedent`
    // Replace the native window.confirm / window.prompt with a bs-modal
    // (or your design system's dialog). The resolver returns a Promise
    // resolving to a boolean (for confirm) or string|null (for prompt).
    dialogResolver: DialogResolver = req => {
      if (req.kind === 'confirm') {
        return this.modalService.confirm({ message: req.message }); // your wrapper
      }
      return this.modalService.prompt({ label: req.label, defaultValue: req.defaultValue });
    };

    // template:
    // <bs-file-manager [dialogResolver]="dialogResolver" ...></bs-file-manager>`;

  readonly snippetConflictResolver = dedent`
    // Asked once per same-name overlap when the user pastes or drops
    // files. Returning 'skip' filters that source out of the operation.
    conflictResolver: ConflictResolver = async req => {
      const choice = await this.modalService.open(ConflictDialogComponent, {
        existingNode: req.existingNode,
        incomingName: req.incomingName,
      });
      // choice is 'replace' | 'skip' | { action: 'rename', newName: string }
      return choice;
    };`;

  readonly snippetLazyTree = dedent`
    // Lazy tree: seed only the top level; load children on first expand.
    // The component merges loaded nodes into its local store and re-renders.
    nodes = signal<FileSystemNode[]>(this.api.getRoots());

    loadChildren = (parentId: string) =>
      this.api.listChildren(parentId); // returns Promise<FileSystemNode[]>

    // template:
    // <bs-file-manager [nodes]="nodes()" [loadChildren]="loadChildren"></bs-file-manager>`;

  readonly snippetI18n = dedent`
    // Overrides are partial — unset keys fall back to English defaults.
    messages = computed<Partial<FileManagerMessages>>(() => ({
      home: this.t('fm.home'),
      newFolder: this.t('fm.new_folder'),
      delete: this.t('fm.delete'),
      deleteConfirm: nodes => this.t('fm.delete_confirm', { count: nodes.length, name: nodes[0]?.name }),
      // …all keys your locale needs
    }));`;

  readonly snippetPerNodePermissions = dedent`
    // Mark a folder read-only by setting allowOperations on the node itself.
    // Each falsy key disables that operation for the node; unset keys fall
    // back to the global [allowOperations] input.
    const node: FileSystemNode = {
      id: 'shared/marketing',
      parentId: null,
      name: 'Marketing (read-only)',
      type: 'folder',
      allowOperations: { rename: false, delete: false, cut: false, newFolder: false },
    };`;

  readonly snippetErrorBridge = dedent`
    // Surface errors from your backend through the (errorReported) event.
    // The component fires this whenever reportError() is called — wire
    // it to your toast / snackbar service.
    onError(detail: { kind: string; message: string; nodeId?: string }) {
      this.toastService.danger(detail.message);
    }

    // template:
    // <bs-file-manager (errorReported)="onError($event)"></bs-file-manager>`;

  readonly snippetLibrary = dedent`
    <bs-file-manager
      aria-label="Drawing library"
      [nodes]="libraryNodes()"
      [allowUpload]="true"
      [columns]="libraryColumns"
      [(sortColumns)]="librarySort"
      [(uploads)]="libraryUploads"
      [(treeSize)]="libraryTreeSize"
      [locale]="'nl-BE'"
      [timeZone]="'Europe/Brussels'"
      [nameComparison]="'case-insensitive'"
      [namesClash]="libraryNamesClash"
      [uploadNameOf]="libraryUploadName"
      [accept]="'.dwg,.dxf'"
      [searchScope]="'all'"
      [hrefFor]="libraryHref"
      [commands]="libraryCommands"
      [iconResolver]="libraryIcon"
      [messages]="libraryMessages"
      [renameOnLeave]="libraryRenameOnLeave"
      (operation)="onLibraryOperation($event)"
      (uploadRequest)="libraryUploader.start($event.uploads)"
      (uploadCancel)="libraryUploader.cancel($event.id)"
      (command)="libraryCommand.set(commandText($event))"
      (errorReported)="libraryError.set(errorText($event))">
      <ng-template bsFileManagerCellTemplate let-node let-column="column" let-text="text">
        @if (column.name === 'kind' && node.type === 'file') {
          <span class="badge text-bg-secondary">{{ text }}</span>
        } @else {
          {{ text }}
        }
      </ng-template>
    </bs-file-manager>`;

  readonly snippetLibraryWiring = dedent`
    // The drawing's own columns read node.meta; the built-ins keep their text and sort.
    libraryColumns: FileManagerColumn[] = [
      'name',
      { name: 'kind', label: 'Kind' },
      { name: 'crs', label: 'CRS' },
      { name: 'entities', label: 'Entities' }, // a number: sorted numerically, printed in the locale
      'size',                                  // a folder's size is its item count
      'modifiedAt',
    ];

    librarySort = signal<SortColumn[]>([{ property: 'modifiedAt', direction: 'descending' }]);

    libraryCommands: FileManagerCustomCommand[] = [
      { key: 'open-in-new-tab', label: 'Open in a new tab', placement: 'menu',
        enabled: sel => sel.length === 1 && sel[0].type === 'file' },
      { key: 'export-dxf', label: 'Export DXF', iconKey: 'export', placement: 'both',
        enabled: sel => sel.length > 0 && sel.every(n => n.type === 'file') },
      // The second argument is the open folder: a read-only one disables this, as it does the built-in Upload.
      { key: 'upload-here', label: 'Upload here', placement: 'toolbar',
        enabled: (sel, context) => context.allows('upload') },
    ];

    // The tree starts at 240 px; a divider move writes the new px back.
    libraryTreeSize = signal<number | string | null>(240);

    // A refused name stays in its editor when the user only clicks away or leaves the window.
    libraryRenameOnLeave: FileManagerRenameOnLeave = ({ refusal, cause }) =>
      refusal !== null && (cause === 'blur' || cause === 'window') ? 'keep' : 'commit';

    // A query-only href resolves against the page; folders get no link.
    libraryHref: FileManagerHrefResolver = node => node.type === 'file' ? '?drawing=' + node.id : null;

    // Uploads keep their name without the extension.
    libraryUploadName: UploadNameResolver = file => file.name.replace(/\\.[^.]+$/, '');

    // Folder names are unique in a folder; two drawings may share a name. Unset, every same-name pair clashes.
    libraryNamesClash: FileManagerClashPredicate = (incoming, existing) =>
      incoming.type === 'folder' && existing.type === 'folder';

    // Command icons ask 'command:<key>', the view toggles 'view:list' / 'view:icons'.
    libraryIcon: FileManagerIconResolver = key => this.glyphs[key];

    // The delete confirmation receives the nodes themselves.
    libraryMessages: Partial<FileManagerMessages> = {
      deleteConfirm: nodes => nodes.length === 1 && nodes[0].type === 'folder'
        ? 'Delete the folder ' + nodes[0].name + ' and the drawings in it?'
        : DEFAULT_FILE_MANAGER_MESSAGES.deleteConfirm(nodes),
    };`;
}

function duplicateBranches(
  all: ReadonlyArray<FileSystemNode>,
  sourceIds: ReadonlyArray<string>,
  targetFolderId: string | null,
  renameMap: Map<string, string> = new Map(),
): FileSystemNode[] {
  const result: FileSystemNode[] = [];
  const remap = new Map<string, string>();

  const byParent = new Map<string | null, FileSystemNode[]>();
  for (const n of all) {
    const list = byParent.get(n.parentId) ?? [];
    list.push(n);
    byParent.set(n.parentId, list);
  }

  const stamp = () => `copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  for (const srcId of sourceIds) {
    const src = all.find((n) => n.id === srcId);
    if (!src) continue;
    const newId = stamp();
    remap.set(src.id, newId);
    result.push({
      ...src,
      id: newId,
      parentId: targetFolderId,
      name: renameMap.get(src.id) ?? `${src.name} (copy)`,
    });
    const queue: FileSystemNode[] = byParent.get(src.id)?.slice() ?? [];
    while (queue.length > 0) {
      const node = queue.shift()!;
      const id = stamp();
      remap.set(node.id, id);
      const parentId = remap.get(node.parentId ?? '') ?? targetFolderId;
      result.push({ ...node, id, parentId });
      const grandchildren = byParent.get(node.id) ?? [];
      queue.push(...grandchildren);
    }
  }

  return result;
}

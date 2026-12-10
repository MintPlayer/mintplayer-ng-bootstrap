import {
  DEFAULT_FILE_MANAGER_MESSAGES,
  type FileManagerClashPredicate,
  type FileManagerColumn,
  type FileManagerCommandEventDetail,
  type FileManagerCustomCommand,
  type FileManagerHrefResolver,
  type FileManagerIconResolver,
  type FileManagerMessages,
  type FileManagerRenameOnLeave,
  type FileSystemNode,
  type OperationEventDetail,
  type UploadEntry,
  type UploadNameResolver,
} from '@mintplayer/ui-core/file-manager';

/**
 * The "Drawing library" section of the file-manager demo (#479, docs/prd/file-manager-libraries-479.md §7):
 * a folder library of drawings, as MintPlayer.Spark's Mercator shows one. Framework-neutral, and copied
 * verbatim into the Angular, React and Vue demos: the shared e2e suite
 * (tools/e2e-shared/file-manager-suites.ts) drives all three on exactly this fixture.
 */

const READ_ONLY = { rename: false, delete: false, cut: false, paste: false, newFolder: false, upload: false };
const drawing = (kind: string, crs: string, entities: number) => ({ kind, crs, entities });

export const LIBRARY_NODES: readonly FileSystemNode[] = [
  { id: 'projects', parentId: null, name: 'Projects', type: 'folder', modifiedAt: '2026-12-08T14:05:00Z' },
  { id: 'gent', parentId: 'projects', name: 'Gent', type: 'folder', modifiedAt: '2026-12-08T14:05:00Z' },
  { id: 'gent-archive', parentId: 'gent', name: 'Archive', type: 'folder', modifiedAt: '2026-02-01T08:00:00Z' },
  { id: 'shared', parentId: null, name: 'Shared', type: 'folder', modifiedAt: '2026-01-15T10:00:00Z', allowOperations: READ_ONLY },
  { id: 'imports', parentId: null, name: 'Imports', type: 'folder', modifiedAt: '2026-06-01T08:00:00Z' },
  { id: 'antwerpen', parentId: null, name: 'Antwerpen', type: 'file', modifiedAt: '2026-12-01T09:30:00Z', meta: drawing('Drawing', 'EPSG:31370', 1200) },
  { id: 'brugge', parentId: null, name: 'Brugge', type: 'file', modifiedAt: '2026-11-20T16:45:00Z', meta: drawing('Style drawing', 'EPSG:3857', 80) },
  { id: 'gent-centrum', parentId: 'gent', name: 'Gent centrum', type: 'file', modifiedAt: '2026-12-08T14:05:00Z', meta: drawing('Drawing', 'EPSG:31370', 5400) },
  { id: 'gent-noord', parentId: 'gent', name: 'Gent noord', type: 'file', modifiedAt: '2026-10-02T08:00:00Z', meta: drawing('Drawing', 'EPSG:31370', 950) },
  {
    id: 'starter',
    parentId: 'shared',
    name: 'Starter drawing',
    type: 'file',
    modifiedAt: '2026-01-15T10:00:00Z',
    meta: drawing('Drawing', 'EPSG:3857', 40),
    allowOperations: { rename: false, delete: false, cut: false },
  },
];

/** Name, the drawing's own three columns (read from `meta`), then the built-in size and date. */
export const LIBRARY_COLUMNS: readonly FileManagerColumn[] = [
  'name',
  { name: 'kind', label: 'Kind' },
  { name: 'crs', label: 'CRS' },
  { name: 'entities', label: 'Entities' },
  'size',
  'modifiedAt',
];

export const LIBRARY_INITIAL_SORT = [{ property: 'modifiedAt', direction: 'descending' as const }];

const files = (selection: readonly FileSystemNode[]) => selection.length > 0 && selection.every((n) => n.type === 'file');

export const LIBRARY_COMMANDS: readonly FileManagerCustomCommand[] = [
  { key: 'open-in-new-tab', label: 'Open in a new tab', placement: 'menu', enabled: (selection) => selection.length === 1 && files(selection) },
  { key: 'export-dxf', label: 'Export DXF', iconKey: 'export', placement: 'both', enabled: files },
  // #481 D8: `enabled` also sees the open folder, so a read-only folder disables it like the built-in Upload.
  { key: 'upload-here', label: 'Upload here', placement: 'toolbar', enabled: (_selection, context) => context.allows('upload') },
];

/**
 * #481 D5: an edit that ends on a refused name stays open, with its message, when the user only clicked
 * elsewhere or left the window; anything else (navigating, switching the view) gives it up and reports it.
 */
export const libraryRenameOnLeave: FileManagerRenameOnLeave = ({ refusal, cause }) =>
  refusal !== null && (cause === 'blur' || cause === 'window') ? 'keep' : 'commit';

/** A drawing's name is its file name without the extension. */
export const libraryUploadName: UploadNameResolver = (file) => file.name.replace(/\.[^.]+$/, '');

/** Folder names are unique in a folder; drawing names may repeat (Mercator's rule). */
export const libraryNamesClash: FileManagerClashPredicate = (incoming, existing) => incoming.type === 'folder' && existing.type === 'folder';

/** Files link to the demo's own page (a query-only URL resolves against it); folders do not. */
export const libraryHref: FileManagerHrefResolver = (node) => (node.type === 'file' ? `?drawing=${encodeURIComponent(node.id)}` : null);

const glyph = (key: string, body: string) =>
  `<svg data-icon="${key}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

const GLYPHS: Readonly<Record<string, string>> = {
  'command:newFolder': '<path d="M1.5 4.5v8h13v-7h-6l-1.5-2h-5.5z"/><path d="M8 7.5v3M6.5 9h3"/>',
  'command:upload': '<path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 13.5h11"/>',
  'command:rename': '<path d="M10.5 2.5l3 3-8 8h-3v-3z"/>',
  'command:delete': '<path d="M2.5 4.5h11M6 4.5v-2h4v2M4 4.5l.7 9h6.6l.7-9"/>',
  'command:cut': '<circle cx="4.5" cy="12" r="2"/><circle cx="11.5" cy="12" r="2"/><path d="M5.8 10.5l6-8.5M10.2 10.5l-6-8.5"/>',
  'command:copy': '<rect x="5.5" y="5.5" width="8" height="8" rx="1"/><path d="M10.5 3.5v-1h-8v8h1"/>',
  'command:paste': '<rect x="3" y="3" width="10" height="11.5" rx="1"/><path d="M6 3V1.5h4V3"/>',
  'command:folders': '<path d="M2 3h5M4 3v9.5h4M4 8h4"/><rect x="8.5" y="6" width="5" height="4" rx=".5"/><rect x="8.5" y="11" width="5" height="3" rx=".5"/>',
  'view:list': '<path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01"/>',
  'view:icons': '<rect x="2" y="2" width="5" height="5" rx=".5"/><rect x="9" y="2" width="5" height="5" rx=".5"/><rect x="2" y="9" width="5" height="5" rx=".5"/><rect x="9" y="9" width="5" height="5" rx=".5"/>',
  export: '<path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11"/>',
};

/** The commands, the view toggles and the export command get a glyph; the nodes keep the built-in icons. */
export const libraryIcon: FileManagerIconResolver = (key) => (GLYPHS[key] ? glyph(key, GLYPHS[key]) : undefined);

const childrenOf = (nodes: readonly FileSystemNode[], id: string | null) => nodes.filter((n) => n.parentId === id);
const subtree = (nodes: readonly FileSystemNode[], id: string): FileSystemNode[] => childrenOf(nodes, id).flatMap((c) => [c, ...subtree(nodes, c.id)]);

/** A single folder names itself and counts the drawings below it; anything else reads the default. */
export function libraryMessages(nodes: () => readonly FileSystemNode[]): Partial<FileManagerMessages> {
  return {
    deleteConfirm: (selection) => {
      const [only] = selection;
      if (selection.length !== 1 || only.type !== 'folder') return DEFAULT_FILE_MANAGER_MESSAGES.deleteConfirm(selection);
      const drawings = subtree(nodes(), only.id).filter((n) => n.type === 'file').length;
      return `Delete the folder ${only.name} and the ${drawings} drawings in it?`;
    },
  };
}

export const sortText = (sort: ReadonlyArray<{ property: string; direction: string }>) =>
  `Sort: ${sort.length ? sort.map((c) => `${c.property} ${c.direction}`).join(', ') : 'none'}`;

export const commandText = (detail: FileManagerCommandEventDetail) => `Last command: ${detail.key} on ${detail.nodes.map((n) => n.name).join(', ')}`;

export const errorText = (detail: { message: string }) => `Last error: ${detail.message}`;

/** #481 D7: the tree starts at this width, and the demo shows what a divider move reports back. */
export const LIBRARY_TREE_SIZE = 240;

export const treeSizeText = (size: number | string | null | undefined) => `Tree: ${size ?? LIBRARY_TREE_SIZE} px`;

// ─── The "backend": every operation applies at once ─────────────────────────

const sameName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'accent' }) === 0;
let serial = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(serial++).toString(36)}`;
const now = () => new Date().toISOString();

/** Nodes in `folderId` that one of `incoming` clashes with (and not one of `except`), with everything below them. */
const clashing = (
  nodes: readonly FileSystemNode[],
  folderId: string | null,
  incoming: readonly { name: string; type: FileSystemNode['type'] }[],
  except: readonly string[],
) =>
  new Set(
    nodes
      .filter((n) => n.parentId === folderId && !except.includes(n.id) && incoming.some((i) => sameName(i.name, n.name) && libraryNamesClash(i, n)))
      .flatMap((n) => [n.id, ...subtree(nodes, n.id).map((d) => d.id)]),
  );

const copyOf = (nodes: readonly FileSystemNode[], node: FileSystemNode, parentId: string | null, name = node.name): FileSystemNode[] => {
  const id = newId('copy');
  return [{ ...node, id, parentId, name, modifiedAt: now() }, ...childrenOf(nodes, node.id).flatMap((c) => copyOf(nodes, c, id))];
};

function paste(nodes: readonly FileSystemNode[], op: Extract<OperationEventDetail, { kind: 'paste' }>): FileSystemNode[] {
  const conflicts = op.conflicts ?? {};
  const incoming = op.sourceIds
    .filter((id) => conflicts[id]?.action !== 'skip')
    .map((id) => nodes.find((n) => n.id === id))
    .filter((n): n is FileSystemNode => !!n)
    .map((source) => {
      const decided = conflicts[source.id]?.action === 'rename' ? (conflicts[source.id].newName ?? source.name) : source.name;
      // A copy into its own folder needs a name of its own.
      const name = op.mode === 'copy' && source.parentId === op.targetFolderId && decided === source.name ? `${source.name} (copy)` : decided;
      return { source, name };
    });
  // The incoming entry replaces one it clashes with (no conflictResolver: the component's default).
  const gone = clashing(nodes, op.targetFolderId, incoming.map((i) => ({ name: i.name, type: i.source.type })), op.sourceIds);
  const kept = nodes.filter((n) => !gone.has(n.id));
  if (op.mode === 'copy') return [...kept, ...incoming.flatMap((i) => copyOf(nodes, i.source, op.targetFolderId, i.name))];
  const moved = new Map(incoming.map((i) => [i.source.id, i.name]));
  return kept.map((n) => (moved.has(n.id) ? { ...n, parentId: op.targetFolderId, name: moved.get(n.id) ?? n.name } : n));
}

/** Applies an `operation` (a drag to move arrives as a cut paste). */
export function applyOperation(nodes: readonly FileSystemNode[], op: OperationEventDetail): FileSystemNode[] {
  switch (op.kind) {
    case 'rename':
      return nodes.map((n) => (n.id === op.nodeId ? { ...n, name: op.newName, modifiedAt: now() } : n));
    case 'delete': {
      const gone = new Set(op.nodeIds.flatMap((id) => [id, ...subtree(nodes, id).map((n) => n.id)]));
      return nodes.filter((n) => !gone.has(n.id));
    }
    case 'new-folder':
      return [...nodes, { id: newId('folder'), parentId: op.parentId, name: op.name, type: 'folder', modifiedAt: now() }];
    case 'paste':
      return paste(nodes, op);
  }
}

/** A finished upload becomes a drawing in its target folder, beside any drawing of the same name. */
export function addUploadedDrawing(nodes: readonly FileSystemNode[], upload: UploadEntry): FileSystemNode[] {
  const gone = clashing(nodes, upload.targetFolderId, [{ name: upload.name, type: 'file' }], []);
  return [
    ...nodes.filter((n) => !gone.has(n.id)),
    { id: newId('drawing'), parentId: upload.targetFolderId, name: upload.name, type: 'file', modifiedAt: now(), meta: drawing('Drawing', 'EPSG:31370', 0) },
  ];
}

export interface UploadSimulator {
  /** Starts the uploads of an `uploadRequest`. */
  start(uploads: readonly UploadEntry[]): void;
  /** Stops one, on `uploadCancel` (the component already marked it cancelled). */
  cancel(id: string): void;
  dispose(): void;
}

/**
 * Moves each upload to 100 % over about three seconds through `update` (a functional update of the two-way
 * `uploads`, the one channel every front has), then hands it to `finish`. A cancelled entry is never moved.
 */
export function createUploadSimulator(
  update: (change: (uploads: readonly UploadEntry[]) => UploadEntry[]) => void,
  finish: (upload: UploadEntry) => void,
): UploadSimulator {
  let timers = new Map<string, ReturnType<typeof setInterval>>();
  let progress = new Map<string, number>();
  const move = (id: string, patch: Partial<UploadEntry>) =>
    update((uploads) => uploads.map((u) => (u.id === id && u.status !== 'cancelled' ? { ...u, ...patch } : u)));
  const stop = (id: string) => {
    clearInterval(timers.get(id));
    timers = new Map([...timers].filter(([key]) => key !== id));
  };
  const tick = (upload: UploadEntry) => {
    const next = Math.min(100, (progress.get(upload.id) ?? 0) + 10);
    progress = new Map(progress).set(upload.id, next);
    if (next < 100) {
      move(upload.id, { progress: next, status: 'uploading' });
      return;
    }
    stop(upload.id);
    move(upload.id, { progress: 100, status: 'done' });
    finish(upload);
  };
  return {
    start: (uploads) => {
      timers = new Map([...timers, ...uploads.map((u) => [u.id, setInterval(() => tick(u), 300)] as const)]);
    },
    cancel: stop,
    dispose: () => {
      [...timers.keys()].map(stop);
    },
  };
}

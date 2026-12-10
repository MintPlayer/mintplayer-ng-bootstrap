import type { CoreBag } from '@mintplayer/ui-core/component';
import type { DatatableColumnDef, SortColumn } from '@mintplayer/ui-core/datatable';
import type { TreeNode } from '@mintplayer/ui-core/tree';
import type { IconResolver as TreeIconResolver } from '@mintplayer/ui-core/treeview';
import { errorFeedback } from '@mintplayer/ui-core/forms';
import { hydratedAttr } from '@mintplayer/ui-core/store';

/**
 * The file manager (#437): a folder tree, a breadcrumb, a toolbar and the
 * current folder's content as a list (a datatable) or as icon cards, side by
 * side in a splitter. It composes the splitter, the treeview, the datatable
 * and the progress bar; this module is its pure half (types, strings, derived
 * data and the attribute bags).
 *
 * The component renders intents and emits them (`operation`, `uploadRequest`,
 * `command`, ...): the consumer owns the data and the backend. Visible strings
 * and accessible names all come from `FileManagerMessages`.
 *
 * No-JS (tier 2): the server render shows the tree and the current folder's
 * content; every control that needs script (toolbar, breadcrumb, Folders
 * button, view toggle, search) renders disabled until the component is live.
 * Linked files (`hrefFor`) open from the server HTML.
 */
export const FILE_MANAGER_SCOPE = 'file-manager';

export type FileManagerBag = CoreBag;
export type FileManagerSelectionMode = 'none' | 'single' | 'multiple';
export type FileManagerViewMode = 'list' | 'icons';
export type OperationKind = 'rename' | 'delete' | 'new-folder' | 'paste';
export type FileSystemNodeType = 'folder' | 'file';
/** How two names clash: exactly, or ignoring case but not accents (as on Windows). */
export type FileManagerNameComparison = 'exact' | 'case-insensitive';
/** Where a search looks: the open folder, or the open folder and everything below it. */
export type FileManagerSearchScope = 'folder' | 'all';

export interface OperationFlags {
  rename?: boolean;
  delete?: boolean;
  newFolder?: boolean;
  cut?: boolean;
  copy?: boolean;
  paste?: boolean;
  /** Uploads into this folder (or anywhere, component-wide). `allowUpload` still turns uploads on. */
  upload?: boolean;
}

export interface FileSystemNode {
  id: string;
  parentId: string | null;
  name: string;
  type: FileSystemNodeType;
  size?: number;
  modifiedAt?: string;
  mimeType?: string;
  iconKey?: string;
  /**
   * Per-node operation overrides. On a selected node they decide rename, delete, cut and copy; on the open
   * folder (or a drop target) paste, newFolder and upload. A node never allows what the component refuses.
   */
  allowOperations?: Partial<OperationFlags>;
  /** Free-form metadata. A column object without `value` reads `meta[name]`. */
  meta?: Record<string, unknown>;
}

/**
 * Resolves an icon key to SVG markup; undefined keeps the built-in icon. Node icons ask
 * `node.iconKey` (else `folder` / `file`) with the node; commands ask `command:<key>`
 * (`command:newFolder`, `command:folders`, ...) and the view toggles `view:list` / `view:icons`,
 * without a node.
 */
export type FileManagerIconResolver = (iconKey: string, node?: FileSystemNode) => string | undefined;

/** Loads a folder's children the first time it expands in the tree. */
export type FileManagerChildrenLoader = (parentId: string) => Promise<FileSystemNode[]>;

/**
 * A prompt's `error` is unset on the first ask. When the core asks again after
 * refusing a name, it says why (`messages.nameTaken`), and `defaultValue` is the
 * refused name (#481 D4): show it beside the field, tied with `aria-describedby`.
 */
export type FileManagerDialogRequest =
  | { kind: 'confirm'; intent: 'delete'; message: string; nodeIds: string[] }
  | { kind: 'prompt'; intent: 'new-folder'; label: string; defaultValue?: string; error?: string }
  /** Rename in the icons view, where a card has no room for an editor (#481 D6). */
  | { kind: 'prompt'; intent: 'rename'; nodeId: string; label: string; defaultValue: string; error?: string };

/**
 * Replaces `window.confirm` / `window.prompt`: resolve a boolean for
 * `'confirm'`, the entered text (or null when cancelled) for `'prompt'`.
 * Unset, the browser dialogs are used, a prompt's `error` above its label.
 */
export type DialogResolver = (request: FileManagerDialogRequest) => Promise<string | boolean | null>;

export interface ConflictDecision {
  action: 'replace' | 'skip' | 'rename';
  newName?: string;
}

/** Asked once per same-name conflict on paste, move or upload. Unset, the incoming entry replaces the existing one. */
export type ConflictResolver = (request: { existingNode: FileSystemNode; incomingName: string; mode: 'paste' | 'upload' }) => Promise<ConflictDecision>;

/** The name a file will have once uploaded (a drawing's name without its extension, say). */
export type UploadNameResolver = (file: File) => string;

/** What is about to take a name in a folder: a new folder, a renamed node, a pasted or moved node, an upload. */
export interface FileManagerIncomingName {
  readonly name: string;
  readonly type: FileSystemNodeType;
}

/**
 * Asked only for an incoming entry and a sibling with the same name (under `nameComparison`): whether the two
 * clash. `(a, b) => a.type === 'folder' && b.type === 'folder'` keeps folder names unique and lets file
 * names repeat. A pair that does not clash is no refusal for rename and New folder, and no conflict question
 * for paste, move and upload.
 */
export type FileManagerClashPredicate = (incoming: FileManagerIncomingName, existing: FileSystemNode) => boolean;

/** A node's link; null or undefined renders no link. */
export type FileManagerHrefResolver = (node: FileSystemNode) => string | null | undefined;

export type UploadStatus = 'pending' | 'uploading' | 'done' | 'error' | 'cancelled';

/** One requested upload, tracked in the two-way `uploads`. */
export interface UploadEntry {
  id: string;
  file: File;
  /** The display name (`uploadNameOf(file)`, else `file.name`). */
  name: string;
  targetFolderId: string | null;
  progress: number;
  status: UploadStatus;
  error?: string;
  /** A step after the transfer ("Converting…"): the bar shows no percentage while it is set. */
  phase?: string | null;
}

/** What `reportUploadProgress(id, update)` changes; an absent key keeps its value. */
export interface UploadUpdate {
  progress?: number;
  status?: UploadStatus;
  error?: string;
  phase?: string | null;
}

export interface NavigateEventDetail {
  folderId: string | null;
}

export interface NodeOpenEventDetail {
  node: FileSystemNode;
}

export interface FileManagerSelectionEventDetail {
  selectedIds: string[];
}

export interface UploadRequestEventDetail {
  files: File[];
  targetFolderId: string | null;
  /** One entry per file; push progress with `reportUploadProgress(id, update)`. */
  uploads: ReadonlyArray<UploadEntry>;
  /** Files that replace or rename a same-name entry. Skipped files are not in `files`. */
  conflictResolutions: ReadonlyArray<{ fileName: string; action: 'replace' | 'rename'; newName?: string }>;
}

/** The user cancelled an upload: abort its request. The entry is already marked `cancelled`. */
export interface UploadCancelEventDetail {
  id: string;
  upload: UploadEntry;
}

export type OperationEventDetail =
  | { kind: 'rename'; nodeId: string; previousName: string; newName: string }
  | { kind: 'delete'; nodeIds: string[] }
  | { kind: 'new-folder'; parentId: string | null; name: string }
  | {
      kind: 'paste';
      /** A drag to move is a `cut` paste, with the clipboard untouched. */
      mode: 'cut' | 'copy';
      sourceIds: string[];
      targetFolderId: string | null;
      /** By source id, for the sources that clashed with a same-name entry. */
      conflicts?: Record<string, ConflictDecision>;
    };

export type FileManagerErrorEventDetail =
  | { kind: 'operation'; message: string; nodeId?: string }
  /** A picked or dropped file that `accept` refuses. */
  | { kind: 'rejected'; fileName: string; message: string }
  /** A rename ended without Enter or Escape on a name a sibling has, and was given up (#481 D5, `renameOnLeave`). */
  | { kind: 'name-taken'; nodeId: string; name: string; message: string };

/** How an edit ended without Enter or Escape (#481 D5). */
export type FileManagerRenameLeaveCause =
  /** Focus moved elsewhere on the page. */
  | 'blur'
  /** The window or tab lost focus. */
  | 'window'
  /** Another folder opened. */
  | 'navigate'
  /** The view switched to icons. */
  | 'view'
  /** F2 on another entry. */
  | 'rename'
  /** The row left the list's virtual window. */
  | 'scroll';

export interface FileManagerRenameLeaveContext {
  readonly node: FileSystemNode;
  /** The name typed so far, trimmed. */
  readonly name: string;
  /** Why the name would be refused; null when it would be accepted. */
  readonly refusal: 'name-taken' | null;
  readonly cause: FileManagerRenameLeaveCause;
}

/**
 * What a rename that ends without Enter or Escape does (#481 D5). `'commit'`
 * renames (on a refused name it gives up); `'keep'` leaves the editor and its
 * message open, honoured on `'blur'` and `'window'` only (elsewhere the editor
 * cannot stay, and the default decides); `'give-up'` drops the edit. A refused
 * name that is given up is reported (`errorReported`, `kind: 'name-taken'`).
 * Unset: a valid name commits, a refused one gives up. It runs on scroll and
 * navigation too, so it must answer synchronously and cheaply.
 */
export type FileManagerRenameOnLeave = (context: FileManagerRenameLeaveContext) => 'commit' | 'keep' | 'give-up';

export interface ChildrenLoadedEventDetail {
  parentId: string;
  children: FileSystemNode[];
}

/** One of the consumer's own commands, on the toolbar, in the context menu or both. */
export interface FileManagerCustomCommand {
  key: string;
  label: string;
  /** Resolved through `iconResolver`. */
  iconKey?: string;
  /** Unset: always enabled. `context` is the open folder (#481 D8). */
  enabled?: (selection: readonly FileSystemNode[], context: FileManagerCustomCommandContext) => boolean;
  /** Default `'menu'`. */
  placement?: 'menu' | 'toolbar' | 'both';
}

/** The open folder, as a custom command's `enabled` sees it (#481 D8). */
export interface FileManagerCustomCommandContext {
  readonly folderId: string | null;
  /** Null at the root, or for a folder `nodes` does not hold. */
  readonly folder: FileSystemNode | null;
  /**
   * Whether `op` is allowed in the open folder: `allowOperations`, narrowed by
   * the folder's own flags, as the built-in commands decide. It does not read
   * `allowUpload`, which turns off only the built-in Upload.
   */
  allows(op: keyof OperationFlags): boolean;
}

/** The context the toolbar, the menu and a run of a custom command all pass (#481 D8). */
export function customCommandContext(
  allow: boolean | OperationFlags,
  nodes: readonly FileSystemNode[],
  folderId: string | null,
): FileManagerCustomCommandContext {
  const folder = folderId === null ? null : (nodes.find((n) => n.id === folderId) ?? null);
  return { folderId, folder, allows: (op) => opEnabled(allow, op) && opEnabled(allow, op, folder ?? undefined) };
}

/** A consumer command was chosen. */
export interface FileManagerCommandEventDetail {
  key: string;
  nodes: FileSystemNode[];
  folderId: string | null;
}

export type FileManagerBuiltInColumn = 'name' | 'size' | 'modifiedAt' | 'type' | 'location';

/** A list column of the consumer's. */
export interface FileManagerColumnDef {
  name: string;
  label: string;
  /** The cell's value; unset, `node.meta?.[name]`. Numbers sort numerically. */
  value?: (node: FileSystemNode) => string | number | null | undefined;
  /** The cell's text; unset, numbers through Intl.NumberFormat(locale), null as '—'. */
  format?: (node: FileSystemNode, locale: string) => string;
  /** Default true. */
  sortable?: boolean;
  cellClass?: string;
}

/** A built-in column by name, or a column object (which replaces the built-in of its name). */
export type FileManagerColumn = FileManagerBuiltInColumn | FileManagerColumnDef;

/** The `cellTemplate` slot's arguments; `node` first, so it is Angular's `$implicit`. */
export interface FileManagerCellTemplateArgs {
  node: FileSystemNode;
  column: DatatableColumnDef;
  text: string;
}

/** Every visible string and accessible name, for translation. */
export interface FileManagerMessages {
  home: string;
  newFolder: string;
  rename: string;
  delete: string;
  cut: string;
  copy: string;
  paste: string;
  upload: string;
  searchPlaceholder: string;
  listView: string;
  iconsView: string;
  name: string;
  size: string;
  modified: string;
  type: string;
  location: string;
  folder: string;
  file: string;
  loading: string;
  noFilesOrFolders: string;
  dropFilesToUpload: string;
  fileDropZone: string;
  /** The delete confirmation for these nodes. */
  deleteConfirm: (nodes: readonly FileSystemNode[]) => string;
  folderNamePrompt: string;
  defaultNewFolderName: string;
  conflictMessage: (existingName: string) => string;
  conflictReplace: string;
  conflictSkip: string;
  conflictRename: string;
  /** A paste into the clipboard's own sources was refused. */
  cannotPasteIntoSource: string;
  /** A rename or new folder named like a sibling was refused. */
  nameTaken: (name: string) => string;
  /** A picked or dropped file that `accept` refuses. */
  rejectedFile: (name: string) => string;
  /** A folder's size: its direct children. */
  itemCount: (count: number) => string;
  /** The narrow layout's drawer button. */
  folders: string;
  /** The uploads region's name. */
  uploads: string;
  /** The uploads panel's header line. */
  uploadsSummary: (finished: number, total: number) => string;
  dismissFinished: string;
  cancelUpload: (name: string) => string;
  dismissUpload: (name: string) => string;
  uploadPending: string;
  uploadUploading: string;
  uploadDone: string;
  uploadFailed: string;
  uploadCancelled: string;
  announceDeleted: (count: number) => string;
  announcePasted: (count: number) => string;
  announceNewFolder: (name: string) => string;
  announceRenamed: (from: string, to: string) => string;
  announceUploadDone: (name: string) => string;
  announceUploadFailed: (name: string) => string;
  announceUploadCancelled: (name: string) => string;
  announceSearchResults: (count: number) => string;
  /** The rename box's accessible name. */
  renameLabel: (name: string) => string;
  ariaToolbar: string;
  ariaFileOperations: string;
  ariaViewMode: string;
  ariaBreadcrumb: string;
  ariaFileList: string;
  ariaFileManager: string;
  ariaFolderTree: string;
}

const items = (count: number) => (count === 1 ? '1 item' : `${count} items`);

export const DEFAULT_FILE_MANAGER_MESSAGES: FileManagerMessages = {
  home: 'Home',
  newFolder: 'New folder',
  rename: 'Rename',
  delete: 'Delete',
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  upload: 'Upload',
  searchPlaceholder: 'Search…',
  listView: 'List view',
  iconsView: 'Icons view',
  name: 'Name',
  size: 'Size',
  modified: 'Modified',
  type: 'Type',
  location: 'Location',
  folder: 'Folder',
  file: 'File',
  loading: 'Loading…',
  noFilesOrFolders: 'No files or folders',
  dropFilesToUpload: '↓ Drop files to upload ↓',
  fileDropZone: 'File drop zone',
  deleteConfirm: (nodes) => (nodes.length === 1 ? `Delete "${nodes[0].name}"?` : `Delete ${items(nodes.length)}?`),
  folderNamePrompt: 'Folder name',
  defaultNewFolderName: 'New folder',
  conflictMessage: (existingName) => `"${existingName}" already exists. Replace?`,
  conflictReplace: 'Replace',
  conflictSkip: 'Skip',
  conflictRename: 'Keep both',
  cannotPasteIntoSource: 'Cannot paste a folder into itself or into a folder inside it.',
  nameTaken: (name) => `An item named ${name} already exists here.`,
  rejectedFile: (name) => `${name} is not a file type this library accepts.`,
  itemCount: items,
  folders: 'Folders',
  uploads: 'Uploads',
  uploadsSummary: (finished, total) => `Uploads: ${finished} of ${total} finished`,
  dismissFinished: 'Dismiss finished',
  cancelUpload: (name) => `Cancel upload of ${name}`,
  dismissUpload: (name) => `Dismiss ${name}`,
  uploadPending: 'Waiting…',
  uploadUploading: 'Uploading…',
  uploadDone: 'Done',
  uploadFailed: 'Failed',
  uploadCancelled: 'Cancelled',
  announceDeleted: (count) => (count === 1 ? '1 item deleted.' : `${count} items deleted.`),
  announcePasted: (count) => (count === 1 ? '1 item pasted.' : `${count} items pasted.`),
  announceNewFolder: (name) => `Folder ${name} created.`,
  announceRenamed: (from, to) => `${from} renamed to ${to}.`,
  announceUploadDone: (name) => `Upload of ${name} complete.`,
  announceUploadFailed: (name) => `Upload of ${name} failed.`,
  announceUploadCancelled: (name) => `Upload of ${name} cancelled.`,
  announceSearchResults: (count) => (count === 1 ? '1 result.' : `${count} results.`),
  renameLabel: (name) => `New name for ${name}`,
  ariaToolbar: 'File manager toolbar',
  ariaFileOperations: 'File operations',
  ariaViewMode: 'View mode',
  ariaBreadcrumb: 'Breadcrumb',
  ariaFileList: 'Files and folders',
  ariaFileManager: 'File manager',
  ariaFolderTree: 'Folders',
};

const merged = new WeakMap<Partial<FileManagerMessages>, FileManagerMessages>();

/** One merged object per overrides object: the list's columns are kept per messages object. */
export function mergeMessages(overrides: Partial<FileManagerMessages> | null | undefined): FileManagerMessages {
  if (!overrides) return DEFAULT_FILE_MANAGER_MESSAGES;
  return merged.get(overrides) ?? merged.set(overrides, { ...DEFAULT_FILE_MANAGER_MESSAGES, ...overrides }).get(overrides)!;
}

export const parseFileManagerSelectionMode = (value: unknown): FileManagerSelectionMode =>
  value === 'none' || value === 'single' ? value : 'multiple';

export const parseFileManagerViewMode = (value: unknown): FileManagerViewMode => (value === 'icons' ? 'icons' : 'list');

export const parseNameComparison = (value: unknown): FileManagerNameComparison => (value === 'case-insensitive' ? value : 'exact');

export const parseSearchScope = (value: unknown): FileManagerSearchScope => (value === 'all' ? value : 'folder');

export const FOLDER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
  '<path d="M.54 3.87.5 3a2 2 0 0 1 2-2h3.672a2 2 0 0 1 1.414.586l.828.828A2 2 0 0 0 9.828 3h3.982a2 2 0 0 1 1.992 2.181L15.546 8H2.454l-.913-3.13a.5.5 0 0 1 .013-.087.5.5 0 0 1-.014-.913zM13.81 4H2.19l-.572 6 1.193 4 11.078-2.5L15.81 5.66A1 1 0 0 0 14.81 4z"/></svg>';

export const FILE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
  '<path d="M14 4.5V14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2h5.5L14 4.5zm-3 0A1.5 1.5 0 0 1 9.5 3V1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V4.5h-2z"/></svg>';

const LIST_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2.5 12a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5zm0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5zm0-4a.5.5 0 0 1 .5-.5h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5z"/></svg>';

const GRID_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h3A1.5 1.5 0 0 1 7 2.5v3A1.5 1.5 0 0 1 5.5 7h-3A1.5 1.5 0 0 1 1 5.5v-3zm8 0A1.5 1.5 0 0 1 10.5 1h3A1.5 1.5 0 0 1 15 2.5v3A1.5 1.5 0 0 1 13.5 7h-3A1.5 1.5 0 0 1 9 5.5v-3zm-8 8A1.5 1.5 0 0 1 2.5 9h3A1.5 1.5 0 0 1 7 10.5v3A1.5 1.5 0 0 1 5.5 15h-3A1.5 1.5 0 0 1 1 13.5v-3zm8 0A1.5 1.5 0 0 1 10.5 9h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 13.5v-3z"/></svg>';

// ─── Comparison and formatting ──────────────────────────────────────────────

/** Unset formats as `en`, like the default messages: the server and the browser agree. */
const localeOf = (locale: string | null | undefined): string => locale || 'en';

/** Intl objects are costly to build: one per option set. An invalid locale or zone falls back to the default. */
const intlCache = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat | Intl.Collator>();
function cached<T extends Intl.DateTimeFormat | Intl.NumberFormat | Intl.Collator>(key: string, make: () => T, fallback: () => T): T {
  const known = intlCache.get(key);
  if (known) return known as T;
  let made: T;
  try {
    made = make();
  } catch {
    made = fallback();
  }
  intlCache.set(key, made);
  return made;
}

const collatorFor = (locale: string | null | undefined): Intl.Collator =>
  cached(
    `c|${localeOf(locale)}`,
    () => new Intl.Collator(localeOf(locale), { numeric: true, sensitivity: 'base' }),
    () => new Intl.Collator('en', { numeric: true, sensitivity: 'base' }),
  );

const numberFormat = (locale: string | null | undefined, digits: number | null): Intl.NumberFormat => {
  const options: Intl.NumberFormatOptions = digits === null ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
  return cached(
    `n|${localeOf(locale)}|${digits}`,
    () => new Intl.NumberFormat(localeOf(locale), options),
    () => new Intl.NumberFormat('en', options),
  );
};

const dateFormat = (locale: string | null | undefined, timeZone: string | null | undefined, dateOnly: boolean): Intl.DateTimeFormat => {
  const options: Intl.DateTimeFormatOptions = dateOnly
    ? { dateStyle: 'short', timeZone: 'UTC' }
    : { dateStyle: 'short', timeStyle: 'short', ...(timeZone ? { timeZone } : {}) };
  return cached(
    `d|${localeOf(locale)}|${dateOnly ? 'date' : `time|${timeZone ?? ''}`}`,
    () => new Intl.DateTimeFormat(localeOf(locale), options),
    () => new Intl.DateTimeFormat('en', dateOnly ? options : { dateStyle: 'short', timeStyle: 'short' }),
  );
};

/** Whether two names clash: exactly, or ignoring case but not accents (`gent` = `Gent`, `Gént` ≠ `gent`). */
export function sameName(a: string, b: string, comparison: FileManagerNameComparison, locale?: string | null): boolean {
  if (comparison !== 'case-insensitive') return a === b;
  return a.localeCompare(b, localeOf(locale), { sensitivity: 'accent' }) === 0;
}

/**
 * Whether `incoming` may not join the folder `existing` is in: the two names are the same under `comparison`,
 * and `predicate` (the `namesClash` input) agrees. No predicate: every same-name pair clashes, as on Windows.
 */
export function isNameClash(
  incoming: FileManagerIncomingName,
  existing: FileSystemNode,
  options: { comparison: FileManagerNameComparison; locale?: string | null; predicate?: FileManagerClashPredicate | null },
): boolean {
  return sameName(existing.name, incoming.name, options.comparison, options.locale) && (options.predicate?.(incoming, existing) ?? true);
}

/** Whether `accept` (the syntax of `<input accept>`) takes this file. No list takes every file. */
export function acceptsFile(accept: string | null | undefined, file: { readonly name: string; readonly type: string }): boolean {
  const tokens = (accept ?? '')
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = (file.type ?? '').toLowerCase();
  return tokens.some((token) =>
    token.startsWith('.') ? name.endsWith(token) : token.endsWith('/*') ? type.startsWith(token.slice(0, -1)) : type === token,
  );
}

/** A date-time in the locale and zone; a date without a time as that date in every zone. */
export function formatDate(node: FileSystemNode, options: { locale?: string | null; timeZone?: string | null } = {}): string {
  const value = node.modifiedAt;
  if (!value) return '—';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  // An unparseable value does not throw; it yields an Invalid Date.
  const date = new Date(dateOnly ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return dateFormat(options.locale, options.timeZone, dateOnly).format(date);
}

/** A file's size in the locale's digits; a folder's direct children (`—` while they are unknown). */
export function formatSize(
  node: FileSystemNode,
  options: { locale?: string | null; itemCount?: number | null; messages?: FileManagerMessages } = {},
): string {
  if (node.type === 'folder') {
    return options.itemCount == null ? '—' : (options.messages ?? DEFAULT_FILE_MANAGER_MESSAGES).itemCount(options.itemCount);
  }
  if (node.size == null) return '—';
  const bytes = node.size;
  const { locale } = options;
  if (bytes < 1024) return `${numberFormat(locale, null).format(bytes)} B`;
  if (bytes < 1024 * 1024) return `${numberFormat(locale, 1).format(bytes / 1024)} kB`;
  if (bytes < 1024 * 1024 * 1024) return `${numberFormat(locale, 1).format(bytes / (1024 * 1024))} MB`;
  return `${numberFormat(locale, 2).format(bytes / (1024 * 1024 * 1024))} GB`;
}

export const typeText = (node: FileSystemNode, messages: FileManagerMessages): string =>
  node.type === 'folder' ? messages.folder : (node.mimeType ?? messages.file);

// ─── Derived data ───────────────────────────────────────────────────────────

/** The consumer's nodes plus children a lazy load added that they do not carry yet. */
export function mergeNodes(nodes: readonly FileSystemNode[], loaded: readonly FileSystemNode[]): readonly FileSystemNode[] {
  if (loaded.length === 0) return nodes;
  const known = new Set(nodes.map((n) => n.id));
  return [...nodes, ...loaded.filter((n) => !known.has(n.id))];
}

/** Whether `op` is allowed: globally, and on `node` when given (its own flag wins). */
export function opEnabled(allow: boolean | OperationFlags, op: keyof OperationFlags, node?: FileSystemNode): boolean {
  if (allow === false) return false;
  const global = allow === true || allow[op] !== false;
  const local = node?.allowOperations?.[op];
  return local === undefined ? global : local !== false;
}

/** Whether `op` is allowed globally and on every node of the selection. */
export function opEnabledOnAll(allow: boolean | OperationFlags, op: keyof OperationFlags, nodes: readonly (FileSystemNode | undefined)[]): boolean {
  return opEnabled(allow, op) && nodes.every((node) => opEnabled(allow, op, node));
}

/** Whether `op` is allowed into `folder` (undefined: the root): component-wide, and by the folder's own flag. */
export function opEnabledIn(allow: boolean | OperationFlags, op: 'paste' | 'newFolder' | 'upload', folder: FileSystemNode | undefined): boolean {
  return opEnabled(allow, op) && opEnabled(allow, op, folder);
}

/** Whether `folderId` is one of `sourceIds` or lies below one. The root never is. Ends on a cycle in the data. */
export function insideSources(nodes: readonly FileSystemNode[], sourceIds: readonly string[], folderId: string | null): boolean {
  if (folderId === null || sourceIds.length === 0) return false;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const sources = new Set(sourceIds);
  const seen = new Set<string>();
  let cursor: string | null = folderId;
  while (cursor !== null && !seen.has(cursor)) {
    if (sources.has(cursor)) return true;
    seen.add(cursor);
    cursor = byId.get(cursor)?.parentId ?? null;
  }
  return false;
}

/** The folders under `root` (all roots when null) as a tree; in lazy mode a folder with nothing loaded yet is lazy. */
export function folderTree(nodes: readonly FileSystemNode[], root: string | null, lazy: boolean, loadedFolders: readonly string[]): TreeNode[] {
  const folders = nodes.filter((n) => n.type === 'folder');
  const loaded = new Set(loadedFolders);
  const build = (parentId: string | null): TreeNode[] =>
    folders
      .filter((f) => f.parentId === parentId)
      .map((folder) => {
        const children = build(folder.id);
        const isLazy = lazy && children.length === 0 && !loaded.has(folder.id);
        return { id: folder.id, label: folder.name, iconKey: folder.iconKey ?? 'folder', children, ...(isLazy ? { lazy: true } : {}) };
      });
  return build(root);
}

/** The ancestors of a node, outermost first, ending with the node itself. */
export function pathTo(nodes: readonly FileSystemNode[], id: string | null): FileSystemNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const walk = (cursor: string | null, seen: readonly FileSystemNode[]): readonly FileSystemNode[] => {
    const node = cursor === null ? undefined : byId.get(cursor);
    return node && !seen.includes(node) ? walk(node.parentId, [node, ...seen]) : seen;
  };
  return [...walk(id, [])];
}

/** Every node below `folderId` (every node at the root), the folder itself excluded. Ends on a cycle. */
function descendantsOf(nodes: readonly FileSystemNode[], folderId: string | null): FileSystemNode[] {
  if (folderId === null) return [...nodes];
  // One pass groups the children: a copy of a parent's list per child was quadratic in a large folder.
  const children = nodes.reduce((map, n) => {
    const list = map.get(n.parentId);
    if (list) list.push(n);
    else map.set(n.parentId, [n]);
    return map;
  }, new Map<string | null, FileSystemNode[]>());
  const seen = new Set<string>([folderId]);
  const below = (id: string): FileSystemNode[] =>
    (children.get(id) ?? []).flatMap((n) => {
      if (seen.has(n.id)) return [];
      seen.add(n.id);
      return [n, ...below(n.id)];
    });
  return below(folderId);
}

/** A folder's direct children; null while a lazy folder's children are not loaded. */
export type ItemCounter = (folder: FileSystemNode) => number | null;

/** The item counter over these nodes. In lazy mode an empty folder nothing was loaded into counts as unknown. */
export function itemCounter(nodes: readonly FileSystemNode[], lazy = false, loadedFolders: readonly string[] = []): ItemCounter {
  const counts = new Map<string, number>();
  nodes.forEach((n) => n.parentId !== null && counts.set(n.parentId, (counts.get(n.parentId) ?? 0) + 1));
  const loaded = new Set(loadedFolders);
  return (folder) => {
    const count = counts.get(folder.id) ?? 0;
    return lazy && count === 0 && !loaded.has(folder.id) ? null : count;
  };
}

/** The parent's path from the root, `Projects › Gent`; Home for a root node. */
export function locationText(byId: ReadonlyMap<string, FileSystemNode>, node: FileSystemNode, messages: FileManagerMessages): string {
  const names: string[] = [];
  const seen = new Set<string>();
  let cursor = node.parentId;
  while (cursor !== null && !seen.has(cursor)) {
    seen.add(cursor);
    const parent = byId.get(cursor);
    if (!parent) break;
    names.unshift(parent.name);
    cursor = parent.parentId;
  }
  return names.length > 0 ? names.join(' › ') : messages.home;
}

const BUILT_IN = ['name', 'size', 'modifiedAt', 'type', 'location'] as const;
const isBuiltIn = (name: string): name is FileManagerBuiltInColumn => (BUILT_IN as readonly string[]).includes(name);

const columnDefs = (columns: readonly FileManagerColumn[] | null | undefined): Map<string, FileManagerColumnDef> =>
  new Map((columns ?? []).filter((c): c is FileManagerColumnDef => typeof c === 'object' && c !== null).map((c) => [c.name, c]));

/** Whether a column object takes the cell over from the built-in of its name. */
const ownsCell = (def: FileManagerColumnDef | undefined): def is FileManagerColumnDef => !!def && (!!def.value || !!def.format || !isBuiltIn(def.name));

type SortKey = string | number | null;

const normalize = (value: unknown): SortKey =>
  value === null || value === undefined || value === '' ? null : typeof value === 'number' ? value : String(value);

export interface FolderEntriesOptions {
  /** The list's columns, for a sort by a column object. */
  readonly columns?: readonly FileManagerColumn[] | null;
  /** `'all'` searches the open folder and everything below it. */
  readonly scope?: FileManagerSearchScope;
  readonly locale?: string | null;
  /** A folder's item count, for a sort by Size; unset, its children in `nodes`. */
  readonly itemCount?: ItemCounter;
}

/**
 * The open folder's entries, filtered by the search. Folders always come
 * first; each group follows the sort columns, then the name (naturally, and
 * without case). With the scope `'all'` and a query, the search looks in the
 * open folder and everything below it.
 */
export function folderEntries(
  nodes: readonly FileSystemNode[],
  folderId: string | null,
  query: string,
  sort: readonly SortColumn[],
  options: FolderEntriesOptions = {},
): FileSystemNode[] {
  const needle = query.trim().toLowerCase();
  const deep = needle !== '' && options.scope === 'all';
  const candidates = deep ? descendantsOf(nodes, folderId) : nodes.filter((n) => n.parentId === folderId);
  const entries = needle ? candidates.filter((n) => n.name.toLowerCase().includes(needle)) : candidates;
  const collator = collatorFor(options.locale);
  const count = options.itemCount ?? itemCounter(nodes);
  const defs = columnDefs(options.columns);
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const key = (node: FileSystemNode, property: string): SortKey => {
    const def = defs.get(property);
    if (def?.value) return normalize(def.value(node));
    if (!isBuiltIn(property)) return normalize(def ? node.meta?.[property] : ((node as unknown as Record<string, unknown>)[property] ?? node.meta?.[property]));
    switch (property) {
      case 'name':
        return node.name;
      case 'size':
        return node.type === 'folder' ? count(node) : (node.size ?? null);
      case 'modifiedAt': {
        const time = node.modifiedAt ? Date.parse(node.modifiedAt) : Number.NaN;
        return Number.isNaN(time) ? normalize(node.modifiedAt) : time;
      }
      case 'type':
        return node.mimeType ?? null;
      case 'location':
        return locationText(byId, node, DEFAULT_FILE_MANAGER_MESSAGES);
    }
  };
  const compareKeys = (x: SortKey, y: SortKey): number =>
    x === y ? 0 : x === null ? -1 : y === null ? 1 : typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y));
  const compare = (a: FileSystemNode, b: FileSystemNode): number => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    const order = sort.reduce((found, s) => found || (s.direction === 'descending' ? -1 : 1) * compareKeys(key(a, s.property), key(b, s.property)), 0);
    return order || collator.compare(a.name, b.name);
  };
  return entries.slice().sort(compare);
}

/** A node's icon: the resolver's, else the built-in folder or file. */
export function nodeIcon(node: FileSystemNode, resolver: FileManagerIconResolver | null | undefined): string {
  const key = node.iconKey ?? (node.type === 'folder' ? 'folder' : 'file');
  return resolver?.(key, node) || (node.type === 'folder' ? FOLDER_SVG : FILE_SVG);
}

/** The tree's icon resolver over the file manager's: tree rows are folders. */
export function treeIconResolver(nodes: readonly FileSystemNode[], resolver: FileManagerIconResolver | null | undefined): TreeIconResolver {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return (key, treeNode) => resolver?.(key, byId.get(treeNode.id)) || FOLDER_SVG;
}

/** A list column as the datatable takes it, with what the file manager needs to fill its cells. */
export interface FileManagerColumnView extends DatatableColumnDef {
  /** The consumer's column object, when it takes over the cell (its text and the `cellTemplate` slot). */
  readonly def: FileManagerColumnDef | null;
}

const NO_COLUMNS: readonly FileManagerColumn[] = [];
const columnsByMessages = new WeakMap<FileManagerMessages, WeakMap<readonly FileManagerColumn[], FileManagerColumnView[]>>();

/**
 * The list view's columns: `columns` in its order (today's four when null),
 * the name always, first when missing. One array per messages and columns: a
 * new array would make the datatable forget its column widths.
 */
export function fileManagerColumns(messages: FileManagerMessages, columns?: readonly FileManagerColumn[] | null): FileManagerColumnView[] {
  const list = columns ?? NO_COLUMNS;
  const byColumns = columnsByMessages.get(messages) ?? columnsByMessages.set(messages, new WeakMap()).get(messages)!;
  const known = byColumns.get(list);
  if (known) return known;
  const labels: Record<FileManagerBuiltInColumn, string> = {
    name: messages.name,
    size: messages.size,
    modifiedAt: messages.modified,
    type: messages.type,
    location: messages.location,
  };
  const wanted: readonly FileManagerColumn[] = list.length > 0 ? list : ['name', 'size', 'modifiedAt', 'type'];
  const named = (c: FileManagerColumn) => (typeof c === 'string' ? c : c.name);
  const ordered = wanted.some((c) => named(c) === 'name') ? wanted : ['name' as const, ...wanted];
  const views = ordered.map((c): FileManagerColumnView => {
    if (typeof c === 'string') return { name: c, label: labels[c] ?? c, sortable: true, cellClass: 'text-nowrap', def: null };
    return {
      name: c.name,
      label: c.label,
      sortable: c.sortable ?? true,
      cellClass: c.cellClass ?? (isBuiltIn(c.name) ? 'text-nowrap' : undefined),
      def: c.name !== 'name' && ownsCell(c) ? c : null,
    };
  });
  byColumns.set(list, views);
  return views;
}

const withLocation = new WeakMap<FileManagerColumnView[], FileManagerColumnView[]>();
const withoutLocation = new WeakMap<FileManagerColumnView[], FileManagerColumnView[]>();

/** The Location column shows only while a search looks below the open folder: after the name when not listed. */
export function visibleColumns(columns: FileManagerColumnView[], messages: FileManagerMessages, searchingBelow: boolean): FileManagerColumnView[] {
  const listed = columns.some((c) => c.name === 'location');
  if (!searchingBelow) {
    if (!listed) return columns;
    return withoutLocation.get(columns) ?? withoutLocation.set(columns, columns.filter((c) => c.name !== 'location')).get(columns)!;
  }
  if (listed) return columns;
  const location: FileManagerColumnView = { name: 'location', label: messages.location, sortable: true, cellClass: 'text-nowrap', def: null };
  return withLocation.get(columns) ?? withLocation.set(columns, [columns[0], location, ...columns.slice(1)]).get(columns)!;
}

export const fileManagerRowKey = (row: unknown): string => (row as FileSystemNode).id;

// ─── Bags ───────────────────────────────────────────────────────────────────

export interface FileManagerAction {
  /** A built-in's command, or `custom:<key>` for a consumer command. */
  readonly key: string;
  readonly bag: FileManagerBag;
  /** Decorative glyph in front of the label, when the resolver has no icon. */
  readonly glyph: string;
  /** The resolver's SVG for `command:<key>` (or the consumer command's `iconKey`); replaces the glyph. */
  readonly icon: string | null;
  readonly label: string;
}

/** One step of the path, a `breadcrumb-item` of the composed breadcrumb (#481 D2). */
export interface FileManagerCrumb {
  readonly key: string;
  /** The crumb's button. The item, not the button, carries `aria-current`. */
  readonly bag: FileManagerBag;
  readonly label: string;
  /** The open folder: the breadcrumb item's `active`. */
  readonly active: boolean;
}

/** A refused rename's message, a popover panel under the editor (#481 D5). */
export interface FileManagerRenameMessage {
  /** The editor's `aria-errormessage` and `aria-describedby`, and the panel's `overlayId`. */
  readonly id: string;
  readonly text: string;
  /** Below the editor, or above it where it does not fit. */
  readonly side: 'top' | 'bottom';
}

/** One entry of the current folder, for both views. */
export interface FileManagerRow {
  readonly id: string;
  readonly node: FileSystemNode;
  readonly name: string;
  /** SVG markup the core resolved: the built-in icon or the consumer's resolver. */
  readonly icon: string;
  /** The list view's text by column name. */
  readonly texts: Readonly<Record<string, string>>;
  /** The columns whose cells the consumer's `cellTemplate` renders. */
  readonly custom: Readonly<Record<string, boolean>>;
  /** The list view's name cell. */
  readonly cell: FileManagerBag;
  /** Set while this row is renamed: the inline editor replaces the name. */
  readonly renameInput: FileManagerBag | null;
  /** `hrefFor(node)`; null renders no link. Bound on its own: the fronts' bag setters refuse URL attributes. */
  readonly href: string | null;
  /** The name as a link in the list view (its `href` is `href`); null without one. */
  readonly nameLink: FileManagerBag | null;
  /** The icon view's option: an `<a>` with `href`, else a `<button>`. */
  readonly card: FileManagerBag;
}

export interface FileManagerMenuItem {
  readonly key: string;
  readonly li: FileManagerBag;
  /** Null for a separator. */
  readonly button: FileManagerBag | null;
  readonly label: string;
  /** The resolver's SVG; null shows no icon. */
  readonly icon: string | null;
}

export interface FileManagerMenu {
  readonly list: FileManagerBag;
  /** Where the menu opens, as geometry custom properties. */
  readonly style: Readonly<Record<string, string>>;
  readonly items: readonly FileManagerMenuItem[];
}

export interface FileManagerTreeView {
  readonly items: TreeNode[];
  readonly selected: readonly string[];
  readonly icon: TreeIconResolver;
  readonly label: string;
}

export interface FileManagerUploadItem {
  readonly key: string;
  readonly item: FileManagerBag;
  readonly name: string;
  readonly progress: number;
  /** No percentage while a `phase` runs. */
  readonly indeterminate: boolean;
  readonly statusText: string;
  readonly phase: string | null;
  /** The consumer's error text for a failed upload. */
  readonly error: string | null;
  /** On a pending or uploading entry. */
  readonly cancel: FileManagerBag | null;
  /** On a finished, failed or cancelled entry. */
  readonly dismiss: FileManagerBag | null;
}

export interface FileManagerUploadsPanel {
  readonly region: FileManagerBag;
  /** A native `<details open>`: folding the panel needs no state. */
  readonly details: FileManagerBag;
  readonly summary: FileManagerBag;
  readonly summaryText: string;
  readonly actions: FileManagerBag;
  readonly dismissAll: FileManagerBag;
  readonly dismissAllLabel: string;
  readonly list: FileManagerBag;
  readonly items: readonly FileManagerUploadItem[];
}

export interface FileManagerOptions {
  readonly id: string;
  readonly hydrated: boolean;
  readonly label: string | null;
  readonly messages: FileManagerMessages;
  readonly nodes: readonly FileSystemNode[];
  readonly entries: readonly FileSystemNode[];
  readonly currentFolderId: string | null;
  readonly selected: ReadonlySet<string>;
  readonly allowOperations: boolean | OperationFlags;
  readonly allowUpload: boolean;
  readonly viewMode: FileManagerViewMode;
  readonly selectionMode: FileManagerSelectionMode;
  readonly searchPlaceholder: string | null;
  readonly iconResolver: FileManagerIconResolver | null | undefined;
  readonly clipboard: { readonly mode: 'cut' | 'copy'; readonly ids: readonly string[] } | null;
  readonly renameTarget: string | null;
  /** The name the editor refused, while its message shows (#481 D5). */
  readonly renameRefused?: string | null;
  /** The editor's text as typed, so a re-render writes back what the user typed; null starts from the node's name. */
  readonly renameValue?: string | null;
  readonly renameSide?: 'top' | 'bottom';
  readonly iconFocusId: string | null;
  readonly pending: Readonly<Record<string, OperationKind>>;
  readonly dropActive: boolean;
  readonly contextMenu: { readonly x: number; readonly y: number } | null;
  /** The folder tree the treeview shows. */
  readonly treeItems: TreeNode[];
  readonly locale?: string | null;
  readonly timeZone?: string | null;
  /** The list's columns, from `fileManagerColumns`. */
  readonly columns?: FileManagerColumnView[];
  /** A search is looking below the open folder: the Location column shows. */
  readonly searchingBelow?: boolean;
  readonly itemCount?: ItemCounter;
  readonly hrefFor?: FileManagerHrefResolver | null;
  readonly commands?: readonly FileManagerCustomCommand[];
  readonly uploads?: readonly UploadEntry[];
  /** The narrow layout's drawer is open. */
  readonly foldersOpen?: boolean;
  /** A drag to move is under way: the ghost's text. */
  readonly dragLabel?: string | null;
  /** The card under a drag (files from the OS, or a move). */
  readonly dropTargetId?: string | null;
}

export interface FileManagerView {
  readonly root: FileManagerBag;
  readonly live: FileManagerBag;
  readonly alert: FileManagerBag;
  readonly toolbar: FileManagerBag;
  readonly actions: readonly FileManagerAction[];
  readonly glyph: FileManagerBag;
  readonly spacer: FileManagerBag;
  readonly search: FileManagerBag;
  readonly viewToggle: FileManagerBag;
  readonly listToggle: FileManagerBag;
  readonly iconsToggle: FileManagerBag;
  readonly toggleIcon: FileManagerBag;
  readonly listIcon: string;
  readonly gridIcon: string;
  /** The bar: the Folders button and the composed breadcrumb, which draws "›" between the crumbs (#481 D2). */
  readonly breadcrumb: FileManagerBag;
  /** The breadcrumb's `<nav>` name. */
  readonly breadcrumbLabel: string;
  /** The narrow layout's button that opens the tree as a drawer. */
  readonly foldersToggle: FileManagerBag;
  readonly foldersLabel: string;
  /** The resolver's `command:folders` SVG; null shows none. */
  readonly foldersIcon: string | null;
  readonly crumbs: readonly FileManagerCrumb[];
  /** A refused rename's message; null while there is none (#481 D5). */
  readonly renameMessage: FileManagerRenameMessage | null;
  /**
   * Its text, never null ('' without one): the panel's body reads this, as Lit
   * renders a body in a closure where `renameMessage` is no longer narrowed, and
   * Angular warns about an optional chain it has narrowed (NG8107).
   */
  readonly renameMessageText: string;
  readonly splitArea: FileManagerBag;
  /** In flow on a wide host, the Folders drawer (an auto popover) on a narrow one. */
  readonly treePane: FileManagerBag;
  readonly contentPane: FileManagerBag;
  readonly contentBody: FileManagerBag;
  readonly list: boolean;
  readonly listLabel: string;
  readonly emptyMessage: string;
  readonly columns: FileManagerColumnView[];
  readonly rowKey: (row: unknown) => string;
  readonly cutIds: string[];
  readonly rows: readonly FileManagerRow[];
  readonly rowIcon: FileManagerBag;
  readonly rowName: FileManagerBag;
  readonly cellText: FileManagerBag;
  readonly grid: FileManagerBag;
  readonly cardIcon: FileManagerBag;
  readonly cardName: FileManagerBag;
  /** Null without uploads. */
  readonly uploadsPanel: FileManagerUploadsPanel | null;
  readonly uploadName: FileManagerBag;
  readonly uploadStatus: FileManagerBag;
  readonly uploadError: FileManagerBag;
  readonly uploadBar: FileManagerBag;
  readonly uploadActionGlyph: FileManagerBag;
  readonly overlay: FileManagerBag;
  readonly dropText: string;
  readonly menu: FileManagerMenu | null;
  readonly menuIcon: FileManagerBag;
  readonly tree: FileManagerTreeView;
  /** A manual popover that follows the pointer during a drag to move; null at rest. */
  readonly dragGhost: FileManagerBag | null;
  readonly dragGhostText: string;
}

/** What a toolbar or menu command needs before it is enabled. */
export interface FileManagerCommands {
  readonly rename: boolean;
  readonly delete: boolean;
  readonly cut: boolean;
  readonly copy: boolean;
  readonly paste: boolean;
  readonly newFolder: boolean;
  readonly upload: boolean;
}

/** Where the commands act: the open folder (the target of paste, new folder and upload) and the clipboard. */
export interface FileManagerCommandContext {
  readonly nodes: readonly FileSystemNode[];
  readonly folderId: string | null;
  readonly clipboard: { readonly mode: 'cut' | 'copy'; readonly ids: readonly string[] } | null;
  readonly allowUpload: boolean;
}

/**
 * Which commands are offered (allowed at all, component-wide) and which are
 * enabled right now: the selection's own flags decide rename, delete, cut and
 * copy, the open folder's own flags paste, new folder and upload. A paste
 * into the clipboard's own sources, or below one, is never enabled.
 */
export function fileManagerCommands(
  allow: boolean | OperationFlags,
  selection: readonly (FileSystemNode | undefined)[],
  context: FileManagerCommandContext,
): { offered: FileManagerCommands; enabled: FileManagerCommands } {
  const some = selection.length > 0;
  const folder = context.folderId === null ? undefined : context.nodes.find((n) => n.id === context.folderId);
  const clip = context.clipboard;
  const offered: FileManagerCommands = {
    rename: opEnabled(allow, 'rename'),
    delete: opEnabled(allow, 'delete'),
    cut: opEnabled(allow, 'cut'),
    copy: opEnabled(allow, 'copy'),
    paste: opEnabled(allow, 'paste'),
    newFolder: opEnabled(allow, 'newFolder'),
    upload: context.allowUpload && opEnabled(allow, 'upload'),
  };
  return {
    offered,
    enabled: {
      rename: selection.length === 1 && opEnabledOnAll(allow, 'rename', selection),
      delete: some && opEnabledOnAll(allow, 'delete', selection),
      cut: some && opEnabledOnAll(allow, 'cut', selection),
      copy: some && opEnabledOnAll(allow, 'copy', selection),
      paste: !!clip && clip.ids.length > 0 && opEnabledIn(allow, 'paste', folder) && !insideSources(context.nodes, clip.ids, context.folderId),
      newFolder: opEnabledIn(allow, 'newFolder', folder),
      upload: offered.upload && opEnabled(allow, 'upload', folder),
    },
  };
}

type Command = keyof FileManagerCommands;
type BuiltIn = Exclude<Command, 'upload'>;

const COMMANDS: readonly { readonly command: Command; readonly glyph: string }[] = [
  { command: 'newFolder', glyph: '📁' },
  { command: 'rename', glyph: '✏️' },
  { command: 'delete', glyph: '🗑' },
  { command: 'cut', glyph: '✂' },
  { command: 'copy', glyph: '📋' },
  { command: 'paste', glyph: '📥' },
  { command: 'upload', glyph: '📤' },
];

/** The context menu's order: a separator after delete and after paste. */
const MENU: readonly (BuiltIn | 'separator')[] = ['rename', 'delete', 'separator', 'cut', 'copy', 'paste', 'separator', 'newFolder'];

const placedIn = (command: FileManagerCustomCommand, where: 'menu' | 'toolbar') => (command.placement ?? 'menu') === where || command.placement === 'both';

// The datatable re-renders on a new `cutIds` array: keep one per clipboard.
const NO_IDS: string[] = [];
const cutIds = new WeakMap<readonly string[], string[]>();
const cutIdsOf = (ids: readonly string[]): string[] => cutIds.get(ids) ?? cutIds.set(ids, [...ids]).get(ids)!;

const FINISHED: readonly UploadStatus[] = ['done', 'error', 'cancelled'];
export const isFinishedUpload = (upload: UploadEntry): boolean => FINISHED.includes(upload.status);

/** The cell text of a column object: its format, else its value (numbers in the locale), `—` for none. */
function customText(def: FileManagerColumnDef, node: FileSystemNode, locale: string): string {
  if (def.format) return def.format(node, locale);
  const value = def.value ? def.value(node) : node.meta?.[def.name];
  if (value === null || value === undefined || value === '') return '—';
  return typeof value === 'number' ? numberFormat(locale, null).format(value) : String(value);
}

export function connectFileManager(o: FileManagerOptions): FileManagerView {
  const m = o.messages;
  const live = o.hydrated;
  const renameMessageId = `${o.id}-rename-error`;
  // The message shows only while the editor it belongs to is open.
  const refusal = o.renameTarget !== null && o.renameRefused ? m.nameTaken(o.renameRefused) : null;
  const locale = localeOf(o.locale);
  const disabled = (enabled: boolean) => (!live || !enabled ? true : null);
  const byId = new Map(o.nodes.map((n) => [n.id, n]));
  const selection = [...o.selected].map((id) => byId.get(id));
  const selectedNodes = selection.filter((n): n is FileSystemNode => !!n);
  const { offered, enabled } = fileManagerCommands(o.allowOperations, selection, {
    nodes: o.nodes,
    folderId: o.currentFolderId,
    clipboard: o.clipboard,
    allowUpload: o.allowUpload,
  });
  const cut = o.clipboard?.mode === 'cut' ? cutIdsOf(o.clipboard.ids) : NO_IDS;
  const icons = o.viewMode === 'icons';
  const resolve = (key: string | undefined) => (key ? o.iconResolver?.(key) || null : null);
  const commands = o.commands ?? [];
  const commandContext = customCommandContext(o.allowOperations, o.nodes, o.currentFolderId);
  const customEnabled = (c: FileManagerCustomCommand) => (c.enabled ? c.enabled(selectedNodes, commandContext) : true);
  const count = o.itemCount ?? itemCounter(o.nodes);
  const columns = visibleColumns(o.columns ?? fileManagerColumns(m), m, !!o.searchingBelow);

  const actions: FileManagerAction[] = [
    ...COMMANDS.filter((c) => offered[c.command]).map(({ command, glyph }) => ({
      key: command,
      glyph,
      icon: resolve(`command:${command}`),
      label: m[command],
      bag: { type: 'button', class: 'toolbar-button', 'data-fm-command': command, disabled: disabled(enabled[command]) },
    })),
    ...commands
      .filter((c) => placedIn(c, 'toolbar'))
      .map((c) => ({
        key: `custom:${c.key}`,
        glyph: '',
        icon: resolve(c.iconKey),
        label: c.label,
        bag: { type: 'button', class: 'toolbar-button', 'data-fm-custom': c.key, disabled: disabled(customEnabled(c)) },
      })),
  ];

  const path = pathTo(o.nodes, o.currentFolderId);
  // The breadcrumb item marks the current crumb (`active`, `aria-current` on its li), so the button does not (#481 D2).
  const crumb = (id: string | null, label: string, current: boolean): FileManagerCrumb => ({
    key: id ?? '',
    label,
    active: current,
    bag: {
      type: 'button',
      class: 'breadcrumb-segment',
      'data-fm-navigate': id ?? '',
      'data-current': current ? 'true' : 'false',
      disabled: live ? null : true,
    },
  });
  const crumbs = [crumb(null, m.home, path.length === 0), ...path.map((n, i) => crumb(n.id, n.name, i === path.length - 1))];

  // Roving tab stop of the icon view: the focused card, else the first selected, else the first.
  const stop =
    (o.iconFocusId !== null && o.entries.some((e) => e.id === o.iconFocusId) ? o.iconFocusId : null) ??
    o.entries.find((e) => o.selected.has(e.id))?.id ??
    o.entries[0]?.id;

  const textOf = (node: FileSystemNode, column: FileManagerColumnView): string => {
    if (column.def) return customText(column.def, node, locale);
    switch (column.name) {
      case 'name':
        return node.name;
      case 'size':
        return formatSize(node, { locale, itemCount: node.type === 'folder' ? count(node) : null, messages: m });
      case 'modifiedAt':
        return formatDate(node, { locale, timeZone: o.timeZone });
      case 'type':
        return typeText(node, m);
      case 'location':
        return locationText(byId, node, m);
      default:
        return customText({ name: column.name, label: column.label ?? column.name }, node, locale);
    }
  };
  const custom = Object.fromEntries(columns.filter((c) => c.def).map((c) => [c.name, true]));

  const rows = o.entries.map((node): FileManagerRow => {
    const selected = o.selected.has(node.id);
    const pending = o.pending[node.id] ?? null;
    const href = o.hrefFor?.(node) || null;
    // The href itself is bound on its own (`:href="r.href"`): the fronts' bag setters refuse URL attributes.
    const card: FileManagerBag = {
      ...(href ? { draggable: 'false' } : { type: 'button' }),
      class: 'icon-card',
      role: 'option',
      tabindex: node.id === stop ? 0 : -1,
      'data-node-id': node.id,
      'data-selected': selected ? 'true' : 'false',
      'data-cut': cut.includes(node.id) ? 'true' : 'false',
      'data-pending': pending,
      'data-drop-target': o.dropTargetId === node.id ? 'true' : null,
      'aria-selected': selected ? 'true' : 'false',
      'aria-busy': pending ? 'true' : null,
    };
    return {
      id: node.id,
      node,
      name: node.name,
      icon: nodeIcon(node, o.iconResolver),
      texts: Object.fromEntries(columns.map((c) => [c.name, textOf(node, c)])),
      custom,
      cell: { class: 'row-cell', 'data-pending': pending },
      // A refused name ties its message to the editor (#481 D5): `errorFeedback`'s control half, its node the popover panel.
      renameInput:
        o.renameTarget === node.id
          ? {
              type: 'text',
              class: 'rename-input',
              value: o.renameValue ?? node.name,
              'aria-label': m.renameLabel(node.name),
              'data-fm-rename': node.id,
              ...errorFeedback(renameMessageId, refusal).control,
            }
          : null,
      href,
      // tabindex -1: the row stays the grid's one tab stop. draggable false: a link's native drag would cancel a move.
      nameLink: href ? { class: 'row-name row-link', draggable: 'false', tabindex: '-1' } : null,
      card,
    };
  });

  const menuButton = (attrs: FileManagerBag, isEnabled: boolean): FileManagerBag => ({
    type: 'button',
    class: 'menu-item',
    role: 'menuitem',
    tabindex: -1,
    ...attrs,
    disabled: isEnabled ? null : true,
  });
  const separator = (key: string): FileManagerMenuItem => ({ key, li: { role: 'separator', class: 'menu-separator' }, button: null, label: '', icon: null });
  const menuCommands = commands.filter((c) => placedIn(c, 'menu'));
  const menu: FileManagerMenu | null = o.contextMenu
    ? {
        list: { class: 'context-menu', role: 'menu', 'aria-label': m.ariaFileOperations },
        style: { '--mp-file-manager-menu-x': `${o.contextMenu.x}px`, '--mp-file-manager-menu-y': `${o.contextMenu.y}px` },
        items: [
          ...menuCommands.map(
            (c): FileManagerMenuItem => ({
              key: `custom:${c.key}`,
              li: { role: 'none' },
              label: c.label,
              icon: resolve(c.iconKey),
              button: menuButton({ 'data-fm-custom': c.key }, customEnabled(c)),
            }),
          ),
          ...(menuCommands.length > 0 ? [separator('separator-custom')] : []),
          ...MENU.filter((entry) => entry === 'separator' || offered[entry]).map(
            (entry, i): FileManagerMenuItem =>
              entry === 'separator'
                ? separator(`separator-${i}`)
                : {
                    key: entry,
                    li: { role: 'none' },
                    label: m[entry],
                    icon: resolve(`command:${entry}`),
                    button: menuButton({ 'data-fm-command': entry }, enabled[entry]),
                  },
          ),
        ],
      }
    : null;

  const toggle = (mode: FileManagerViewMode, label: string) => ({
    type: 'button',
    'data-fm-view': mode,
    'data-active': o.viewMode === mode ? 'true' : 'false',
    'aria-pressed': o.viewMode === mode ? 'true' : 'false',
    'aria-label': label,
    disabled: live ? null : true,
  });

  const treePaneId = `${o.id}-folders`;
  const uploads = o.uploads ?? [];
  const finished = uploads.filter(isFinishedUpload).length;
  const statusText: Record<UploadStatus, string> = {
    pending: m.uploadPending,
    uploading: m.uploadUploading,
    done: m.uploadDone,
    error: m.uploadFailed,
    cancelled: m.uploadCancelled,
  };
  const uploadsPanel: FileManagerUploadsPanel | null =
    uploads.length === 0
      ? null
      : {
          region: { class: 'uploads-panel', role: 'region', 'aria-label': m.uploads },
          details: { class: 'uploads-details', open: true },
          summary: { class: 'uploads-summary' },
          summaryText: m.uploadsSummary(finished, uploads.length),
          actions: { class: 'uploads-actions' },
          dismissAll: { type: 'button', class: 'upload-action', 'data-fm-uploads-dismiss-all': '', disabled: !live || finished === 0 },
          dismissAllLabel: m.dismissFinished,
          list: { class: 'uploads-list' },
          items: uploads.map((u): FileManagerUploadItem => {
            const name = u.name || u.file?.name || '';
            const running = u.status === 'pending' || u.status === 'uploading';
            const phase = running && u.phase ? u.phase : null;
            return {
              key: u.id,
              item: { class: 'upload-item', 'data-upload-id': u.id, 'data-status': u.status },
              name,
              progress: Math.max(0, Math.min(100, u.progress)),
              indeterminate: phase !== null,
              statusText: statusText[u.status],
              phase,
              error: u.status === 'error' ? (u.error ?? null) : null,
              cancel: running
                ? { type: 'button', class: 'upload-action', 'data-fm-upload-cancel': u.id, 'aria-label': m.cancelUpload(name), disabled: live ? null : true }
                : null,
              dismiss: running ? null : { type: 'button', class: 'upload-action', 'data-fm-upload-dismiss': u.id, 'aria-label': m.dismissUpload(name) },
            };
          }),
        };

  return {
    root: {
      class: o.dropActive ? 'file-manager drop-active' : 'file-manager',
      role: 'region',
      'aria-label': o.label ?? m.ariaFileManager,
      ...hydratedAttr(o.hydrated),
    },
    live: { class: 'visually-hidden', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
    alert: { class: 'visually-hidden', role: 'alert', 'aria-live': 'assertive', 'aria-atomic': 'true' },
    toolbar: { class: 'toolbar', role: 'toolbar', 'aria-label': m.ariaToolbar },
    actions,
    glyph: { class: 'toolbar-glyph', 'aria-hidden': 'true' },
    spacer: { class: 'spacer' },
    search: {
      type: 'search',
      class: 'search-input',
      placeholder: o.searchPlaceholder || m.searchPlaceholder,
      'aria-label': m.searchPlaceholder,
      'data-fm-search': '',
      disabled: live ? null : true,
    },
    viewToggle: { class: 'view-toggle', role: 'group', 'aria-label': m.ariaViewMode },
    listToggle: toggle('list', m.listView),
    iconsToggle: toggle('icons', m.iconsView),
    toggleIcon: { class: 'toggle-icon', 'aria-hidden': 'true' },
    listIcon: resolve('view:list') ?? LIST_SVG,
    gridIcon: resolve('view:icons') ?? GRID_SVG,
    breadcrumb: { class: 'breadcrumb-bar' },
    breadcrumbLabel: m.ariaBreadcrumb,
    foldersToggle: {
      type: 'button',
      class: 'folders-toggle',
      'data-fm-folders': '',
      'aria-expanded': o.foldersOpen ? 'true' : 'false',
      'aria-controls': treePaneId,
      disabled: live ? null : true,
    },
    foldersLabel: m.folders,
    foldersIcon: resolve('command:folders'),
    crumbs,
    renameMessage: refusal === null ? null : { id: renameMessageId, text: refusal, side: o.renameSide ?? 'bottom' },
    renameMessageText: refusal ?? '',
    splitArea: { class: 'split-area' },
    treePane: { class: 'tree-pane', id: treePaneId, popover: 'auto', 'aria-label': m.folders },
    // A region named by the open folder, focusable from script: an empty folder's focus target (#481 D1, Q7).
    // `data-fm-folder` tells the core the front has rendered the folder it opened.
    contentPane: {
      class: 'content-pane',
      'data-fm-content': '',
      'data-fm-folder': o.currentFolderId ?? '',
      role: 'region',
      'aria-label': path.at(-1)?.name ?? m.home,
      tabindex: -1,
    },
    contentBody: { class: 'content-body' },
    list: !icons,
    listLabel: m.ariaFileList,
    emptyMessage: m.noFilesOrFolders,
    columns,
    rowKey: fileManagerRowKey,
    cutIds: cut,
    rows,
    rowIcon: { class: 'row-icon', 'aria-hidden': 'true' },
    rowName: { class: 'row-name' },
    cellText: { class: 'cell-text' },
    grid: {
      class: 'icon-grid',
      role: 'listbox',
      'aria-multiselectable': o.selectionMode === 'multiple' ? 'true' : null,
      'aria-label': m.ariaFileList,
    },
    cardIcon: { class: 'file-icon', 'aria-hidden': 'true' },
    cardName: { class: 'file-name' },
    uploadsPanel,
    uploadName: { class: 'upload-name' },
    uploadStatus: { class: 'upload-status' },
    uploadError: { class: 'upload-error' },
    uploadBar: { class: 'upload-bar' },
    uploadActionGlyph: { 'aria-hidden': 'true' },
    // Drag feedback is visual; the upload path announces its own outcomes.
    overlay: { class: 'drop-overlay', 'aria-hidden': 'true' },
    dropText: m.dropFilesToUpload,
    menu,
    menuIcon: { class: 'menu-icon', 'aria-hidden': 'true' },
    tree: {
      items: o.treeItems,
      selected: o.currentFolderId === null ? [] : [o.currentFolderId],
      icon: treeIconResolver(o.nodes, o.iconResolver),
      label: m.ariaFolderTree,
    },
    // pointer-events: none in the sheet, or the ghost would be what the pointer hits.
    dragGhost: o.dragLabel ? { class: 'drag-ghost', popover: 'manual', 'aria-hidden': 'true' } : null,
    dragGhostText: o.dragLabel ?? '',
  };
}

import { Announcer } from '@mintplayer/ui-core/announce';
import { defineCore, type CoreApi, type ModelBinding } from '@mintplayer/ui-core/component';
import type { RowEventDetail, SortColumn } from '@mintplayer/ui-core/datatable';
import { DragGesture, type Point } from '@mintplayer/ui-core/drag';
import { placeBeside, trackBeside } from '@mintplayer/ui-core/overlay';
import { rovingTarget } from '@mintplayer/ui-core/roving';
import type { SplitterResizeEventDetail } from '@mintplayer/ui-core/splitter';
import type { TreeNode } from '@mintplayer/ui-core/tree';
import type { TreeChildrenLoader, TreeNodeSelectEventDetail } from '@mintplayer/ui-core/treeview';
import {
  acceptsFile,
  connectFileManager,
  customCommandContext,
  fileManagerColumns,
  folderEntries,
  folderTree,
  insideSources,
  isFinishedUpload,
  isNameClash,
  itemCounter,
  mergeMessages,
  mergeNodes,
  opEnabled,
  opEnabledIn,
  opEnabledOnAll,
  parseFileManagerSelectionMode,
  parseFileManagerViewMode,
  parseNameComparison,
  parseSearchScope,
  pathTo,
  type ChildrenLoadedEventDetail,
  type ConflictDecision,
  type ConflictResolver,
  type DialogResolver,
  type FileManagerChildrenLoader,
  type FileManagerClashPredicate,
  type FileManagerColumn,
  type FileManagerCommandEventDetail,
  type FileManagerCustomCommand,
  type FileManagerErrorEventDetail,
  type FileManagerHrefResolver,
  type FileManagerIconResolver,
  type FileManagerIncomingName,
  type FileManagerMessages,
  type FileManagerNameComparison,
  type FileManagerRenameLeaveCause,
  type FileManagerRenameOnLeave,
  type FileManagerSearchScope,
  type FileManagerSelectionEventDetail,
  type FileManagerSelectionMode,
  type FileManagerView,
  type FileManagerViewMode,
  type FileSystemNode,
  type ItemCounter,
  type NavigateEventDetail,
  type NodeOpenEventDetail,
  type OperationEventDetail,
  type OperationFlags,
  type OperationKind,
  type UploadCancelEventDetail,
  type UploadEntry,
  type UploadNameResolver,
  type UploadRequestEventDetail,
  type UploadUpdate,
} from './file-manager';

/**
 * The file manager's core (PRD #437 D10, #479): what the generated Angular,
 * React, Vue and Lit components host. `file-manager.component.ts` is their
 * manifest and `templates/file-manager.view.vue` their markup, which composes
 * the splitter, the treeview, the datatable and the progress bar.
 *
 * The native controls (toolbar, breadcrumb, Folders button, icon cards,
 * context menu, search, uploads panel, drop zone) are wired by delegation on
 * the root; the composed children talk back through the handlers and model
 * bindings the view hands them.
 *
 * No-JS: tier 2 (server-rendered, inert until hydrated). Every control that
 * needs script renders disabled until live; linked files open without it.
 */
export interface FileManagerInputs {
  nodes: readonly FileSystemNode[];
  /** Shows only this folder's subtree in the tree; null shows every root. */
  rootFolderId: string | null;
  /** The open folder. Two-way. */
  currentFolderId: string | null;
  allowUpload: boolean;
  /** `true` allows every operation; flags allow or refuse each one. A node's own flags narrow them. */
  allowOperations: boolean | OperationFlags;
  /** Two-way. */
  viewMode: FileManagerViewMode;
  selectionMode: FileManagerSelectionMode;
  /** Two-way. */
  selectedIds: readonly string[];
  /** Falls back to the localized `messages.searchPlaceholder`. */
  searchPlaceholder: string | null;
  iconResolver?: FileManagerIconResolver | null;
  messages?: Partial<FileManagerMessages> | null;
  dialogResolver?: DialogResolver | null;
  conflictResolver?: ConflictResolver | null;
  loadChildren?: FileManagerChildrenLoader | null;
  /** Requested uploads and their progress. Two-way: the component adds them, `reportUploadProgress` moves them. */
  uploads: readonly UploadEntry[];
  /** Nodes with an operation in flight, by id. Two-way: `markPending` / `clearPending`. */
  pending: Readonly<Record<string, OperationKind>>;
  /** BCP 47; null formats as `en`. With SSR, pass the server the browser's. */
  locale?: string | null;
  /** IANA; null is the runtime's zone. With SSR, pass the server the browser's. */
  timeZone?: string | null;
  /** The list's columns, in order; null shows name, size, modified and type. */
  columns?: readonly FileManagerColumn[] | null;
  /** The list's sort. Two-way. */
  sortColumns?: readonly SortColumn[];
  /** How names compare on upload, paste, move, rename and new folder. Default `'exact'`. */
  nameComparison?: FileManagerNameComparison;
  /**
   * Which same-name pairs clash; unset, all of them (as on Windows). `(a, b) => a.type === 'folder' &&
   * b.type === 'folder'` keeps folder names unique and lets file names repeat.
   */
  namesClash?: FileManagerClashPredicate | null;
  /** The name an uploaded file gets: the clash key and the uploads panel's name. Unset, `file.name`. */
  uploadNameOf?: UploadNameResolver | null;
  /** The file types uploads take, as `<input accept>`. Unset, every file. */
  accept?: string | null;
  /** The consumer's own commands. */
  commands?: readonly FileManagerCustomCommand[] | null;
  /** A node's link: the list's name and the icon card become links. */
  hrefFor?: FileManagerHrefResolver | null;
  /** `'all'` searches the open folder and everything below it. Default `'folder'`. */
  searchScope?: FileManagerSearchScope;
  /** What a rename that ends without Enter or Escape does (#481 D5). Unset: a valid name commits, a refused one gives up. */
  renameOnLeave?: FileManagerRenameOnLeave | null;
  /**
   * The tree's width: a number is px, a string any CSS length or percentage; null splits evenly (#481 D7).
   * Two-way: a divider moved by drag or keys writes back the tree's px.
   */
  treeSize?: number | string | null;
}

export interface FileManagerState {
  currentFolderId: string | null;
  selectedIds: readonly string[];
  viewMode: FileManagerViewMode;
  uploads: readonly UploadEntry[];
  pending: Readonly<Record<string, OperationKind>>;
  expandedTreeIds: readonly string[];
  clipboard: { readonly mode: 'cut' | 'copy'; readonly ids: readonly string[] } | null;
  searchQuery: string;
  sortColumns: readonly SortColumn[];
  iconFocusId: string | null;
  renameTarget: string | null;
  /** The name the editor refused, while its message shows (#481 D5). */
  renameRefused: string | null;
  /** The editor's text, so a re-render writes back what was typed. */
  renameValue: string | null;
  /** The side of the editor the message landed on. */
  renameSide: 'top' | 'bottom';
  treeSize: number | string | null;
  dropActive: boolean;
  contextMenu: { readonly x: number; readonly y: number; readonly targetId: string } | null;
  touchMode: boolean;
  /** Children a lazy load added, until the consumer's `nodes` change. */
  loaded: readonly FileSystemNode[];
  loadedFolders: readonly string[];
  /** The narrow layout's Folders drawer is open. */
  foldersOpen: boolean;
  /** A drag to move is under way: the ghost's text. */
  dragLabel: string | null;
  /** The icon card under a drag, marked as the drop target. */
  dropTargetId: string | null;
  announcement: string;
  alert: string;
}

export interface FileManagerEvents {
  navigate: NavigateEventDetail;
  nodeOpen: NodeOpenEventDetail;
  selectionChanged: FileManagerSelectionEventDetail;
  uploadRequest: UploadRequestEventDetail;
  uploadCancel: UploadCancelEventDetail;
  operation: OperationEventDetail;
  command: FileManagerCommandEventDetail;
  errorReported: FileManagerErrorEventDetail;
  childrenLoaded: ChildrenLoadedEventDetail;
}

export interface FileManagerMethods {
  /** Marks a node busy while the consumer's backend works on it. */
  markPending(nodeId: string, op: OperationKind): void;
  clearPending(nodeId: string): void;
  /** Fires `errorReported`, for the consumer's toast bus. */
  reportError(message: string, nodeId?: string): void;
  /**
   * Moves an upload: progress, status, error text, phase. A change to `done`
   * or `error` is announced (failure assertively); a cancelled upload ignores it.
   */
  reportUploadProgress(uploadId: string, update: UploadUpdate): void;
  clearUpload(uploadId: string): void;
}

/** What the template binds: the bags plus the composed children's handlers. */
export interface FileManagerTemplateView extends FileManagerView {
  readonly touchMode: boolean;
  readonly announcement: string;
  readonly alertText: string;
  readonly selectionMode: FileManagerSelectionMode;
  readonly data: FileSystemNode[];
  readonly selection: ModelBinding<string[]>;
  readonly sort: ModelBinding<SortColumn[]>;
  readonly treeExpanded: ModelBinding<readonly string[]>;
  readonly treeLoad: TreeChildrenLoader | null;
  readonly onTreeSelect: (detail: TreeNodeSelectEventDetail) => void;
  readonly onRowDblClick: (detail: RowEventDetail) => void;
  readonly onRowContextMenu: (detail: RowEventDetail) => void;
  /** The tree panel's `initialSize` (#481 D7). */
  readonly treeSize: number | string | null;
  /** The splitter's `resizeEnd`: writes the tree's px back to `treeSize`. */
  readonly onSplitterResizeEnd: (detail: SplitterResizeEventDetail) => void;
}

type Api = CoreApi<FileManagerInputs, FileManagerState, FileManagerEvents>;

/** The attached behaviour the view's handlers and the methods reach through the host. */
interface Engine {
  setSelection(ids: readonly string[]): void;
  setExpanded(ids: readonly string[]): void;
  navigateTo(folderId: string | null): void;
  loadTree(parentId: string): Promise<TreeNode[]>;
  activate(node: FileSystemNode): void;
  contextMenuAt(nodeId: string, x: number, y: number): void;
  closeFolders(): void;
  announce(text: string, assertive?: boolean): void;
  endRename(cause: FileManagerRenameLeaveCause): void;
}

const engines = new WeakMap<HTMLElement, Engine>();
const engineOf = (api: Api | null): Engine | undefined => (api ? engines.get(api.host) : undefined);

/** A one-slot memo: the last result while every argument is the same object. */
function memoLast<A extends readonly unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  let last: { args: A; result: R } | null = null;
  return (...args: A) => {
    if (last && last.args.length === args.length && last.args.every((a, i) => Object.is(a, args[i]))) return last.result;
    const result = fn(...args);
    last = { args, result };
    return result;
  };
}

// The datatable re-reads its rows when `data` is a new array; the tree its items.
const entriesOf = memoLast(
  (
    nodes: readonly FileSystemNode[],
    folderId: string | null,
    query: string,
    sort: readonly SortColumn[],
    columns: readonly FileManagerColumn[] | null,
    scope: FileManagerSearchScope,
    locale: string | null,
    itemCount: ItemCounter,
  ) => folderEntries(nodes, folderId, query, sort, { columns, scope, locale, itemCount }),
);
const treeOf = memoLast(folderTree);
const nodesOf = memoLast(mergeNodes);
const countsOf = memoLast(itemCounter);
const NO_COMMANDS: readonly FileManagerCustomCommand[] = [];

/** What the view and the attached behaviour both derive from the inputs and the state. */
function derive(inputs: FileManagerInputs, state: FileManagerState) {
  const nodes = nodesOf(inputs.nodes ?? [], state.loaded);
  const lazy = !!inputs.loadChildren;
  const count = countsOf(nodes, lazy, state.loadedFolders);
  const scope = parseSearchScope(inputs.searchScope);
  const entries = entriesOf(nodes, state.currentFolderId, state.searchQuery, state.sortColumns, inputs.columns ?? null, scope, inputs.locale ?? null, count);
  return { nodes, lazy, count, scope, entries };
}

/** A pointer press (or a held finger) on a row or card that may become a drag to move. */
interface Press {
  readonly pointerId: number;
  readonly id: string;
  readonly touch: boolean;
  readonly x: number;
  readonly y: number;
  readonly downAt: number;
  /** A touch held long enough: the context menu is open, and moving now drags. */
  held: boolean;
  moving: boolean;
  /** Escape gave the drag up; the press ends with the pointer. */
  cancelled: boolean;
  ids: readonly string[];
  target: { readonly folderId: string | null } | null;
}

const TOUCH_HOLD_MS = 600;
const DRAG_THRESHOLD = 4;
const AUTO_SCROLL_EDGE = 32;
const SEARCH_ANNOUNCE_MS = 500;
/** Between the rename editor and its message: Bootstrap's popover arrow height. */
const MESSAGE_GAP = 8;
/** A row or card a drag to move starts from. */
const PRESSABLE = '.icon-card[data-node-id], tbody tr[data-row-key]';
/** What a move can drop on: a folder row, tree item or card, or a crumb (S3). */
const MOVE_TARGET = 'tbody tr[data-row-key], [role="treeitem"][data-node-id], [data-fm-navigate], .icon-card[data-node-id]';
/** What an OS file drop can land on besides the open folder. */
const FOLDER_UNDER = '.icon-card[data-node-id], tbody tr[data-row-key], [role="treeitem"][data-node-id]';

const isEditable = (el: EventTarget | null): boolean => el instanceof Element && !!el.closest('input, textarea, select, [contenteditable]');
const cssString = (value: string): string => value.replace(/["\\]/g, '\\$&');

type PopoverElement = HTMLElement & { showPopover?: () => void; hidePopover?: () => void };

/** Shows or hides a popover; a browser without them, or one already in that state, is left alone. */
function popover(el: Element | null, show: boolean): void {
  const target = el as PopoverElement | null;
  try {
    if (show) target?.showPopover?.();
    else target?.hidePopover?.();
  } catch {
    // Already open or closed, or not connected.
  }
}

function attachFileManager(api: Api): () => void {
  const host = api.host;
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const inputs = () => api.inputs();
  const state = () => api.state();
  const messages = () => mergeMessages(inputs().messages);
  const derived = () => derive(inputs(), state());
  const allNodes = () => derived().nodes;
  const nodeById = (id: string | null) => (id === null ? undefined : allNodes().find((n) => n.id === id));
  const mode = () => parseFileManagerSelectionMode(inputs().selectionMode);
  const allow = () => inputs().allowOperations ?? true;
  const selectedNodes = () => state().selectedIds.map(nodeById);
  const entries = () => derived().entries;
  const childrenOf = (folderId: string | null) => allNodes().filter((n) => n.parentId === folderId);
  /** Whether `incoming` may not join `existing`'s folder (#479 D5): `nameComparison`, then `namesClash`. */
  const clash = (incoming: FileManagerIncomingName, existing: FileSystemNode) =>
    isNameClash(incoming, existing, { comparison: parseNameComparison(inputs().nameComparison), locale: inputs().locale, predicate: inputs().namesClash });
  const uploadAllowedInto = (folderId: string | null) => !!inputs().allowUpload && opEnabledIn(allow(), 'upload', nodeById(folderId));

  const polite = new Announcer();
  const assertive = new Announcer({ politeness: 'assertive' });
  const unsubscribes = [
    polite.subscribe((s) => api.setState({ announcement: s.text })),
    assertive.subscribe((s) => api.setState({ alert: s.text })),
  ];

  let disposed = false;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let dragDepth = 0;
  let menuReturn: HTMLElement | null = null;
  let menuCleanup: (() => void) | null = null;

  /** Act on an element once the front has rendered it (it renders asynchronously in some fronts). */
  const whenRendered = (selector: string, act: (el: HTMLElement) => void, frames = 6): void => {
    const el = host.querySelector<HTMLElement>(selector);
    if (el) act(el);
    else if (!disposed && frames > 0 && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => whenRendered(selector, act, frames - 1));
    }
  };

  const setSelection = (ids: readonly string[]) => {
    api.setState({ selectedIds: ids });
    api.emit('selectionChanged', { selectedIds: [...ids] });
  };

  const setExpanded = (ids: readonly string[]) => api.setState({ expandedTreeIds: ids });

  /** Counts navigations: a focus wait belongs to the one that started it (#481 D1). */
  let navigations = 0;

  // The search query survives a navigation (#479 Q7): with the scope 'all' it then searches below the new folder.
  const navigateTo = (folderId: string | null) => {
    if (folderId !== null) {
      const target = nodeById(folderId);
      if (!target || target.type !== 'folder') return;
      // The folder and its ancestors open in the tree.
      const path = pathTo(allNodes(), folderId).map((n) => n.id);
      const expanded = state().expandedTreeIds;
      setExpanded([...expanded, ...path.filter((id) => !expanded.includes(id))]);
    }
    if (state().currentFolderId === folderId) return;
    navigations++;
    endRename('navigate');
    const hadSelection = state().selectedIds.length > 0;
    api.setState({ currentFolderId: folderId, selectedIds: [], renameTarget: null, renameRefused: null, iconFocusId: null });
    api.emit('navigate', { folderId });
    // Selection is per folder: report the implicit clear like any other change.
    if (hadSelection) {
      api.emit('selectionChanged', { selectedIds: [] });
    }
  };

  /**
   * Focus into a folder opened from the content (#481 D1): the entry `entryId`
   * (by default its first), by key, once the front has rendered that folder
   * (`data-fm-folder` on the pane), so a row of the old folder is never taken.
   * An empty folder, or an entry the virtual window has not rendered, focuses
   * the pane. A newer navigation, or a folder the consumer opens, ends the wait.
   */
  const focusInto = (folderId: string | null, entryId?: string) => {
    const ticket = navigations;
    const pane = `[data-fm-content][data-fm-folder="${cssString(folderId ?? '')}"]`;
    const attempt = (left: number): void => {
      if (disposed || ticket !== navigations || state().currentFolderId !== folderId) return;
      const id = entryId ?? entries()[0]?.id;
      const paneEl = host.querySelector<HTMLElement>(pane);
      const entry =
        id === undefined || !paneEl
          ? null
          : paneEl.querySelector<HTMLElement>(state().viewMode === 'list' ? `tr[data-row-key="${cssString(id)}"]` : `.icon-card[data-node-id="${cssString(id)}"]`);
      const target = entry ?? (paneEl && (id === undefined || left === 0) ? paneEl : null);
      if (target) target.focus();
      else if (left > 0 && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => attempt(left - 1));
    };
    attempt(6);
  };

  /** Opens a node from the content: a folder takes focus with it (#481 D1), a file is the consumer's. */
  const activate = (node: FileSystemNode) => {
    if (node.type !== 'folder') return api.emit('nodeOpen', { node });
    navigateTo(node.id);
    focusInto(node.id);
  };

  /** Alt+↑ (#481 D1, Q6): the parent folder, as its crumb opens it, with focus on the folder it came out of. */
  const goUp = (): boolean => {
    const current = state().currentFolderId;
    const folder = current === null ? undefined : nodeById(current);
    if (!folder) return false;
    navigateTo(folder.parentId);
    focusInto(folder.parentId, folder.id);
    return true;
  };

  const loadTree = async (parentId: string): Promise<TreeNode[]> => {
    const loader = inputs().loadChildren;
    if (!loader) return [];
    const children = await loader(parentId);
    if (disposed) return [];
    const known = new Set(allNodes().map((n) => n.id));
    const additions = children.filter((n) => !known.has(n.id));
    api.setState({ loaded: [...state().loaded, ...additions], loadedFolders: [...state().loadedFolders, parentId] });
    api.emit('childrenLoaded', { parentId, children });
    return folderTree(additions, parentId, true, []);
  };

  const announce = (text: string, loud = false) => (loud ? assertive : polite).announce(text);

  // The browser prompt shows a refusal's reason above its label (#481 D4).
  const dialog = (request: Parameters<DialogResolver>[0]): Promise<string | boolean | null> => {
    const resolver = inputs().dialogResolver;
    if (resolver) return resolver(request);
    if (request.kind === 'confirm') return Promise.resolve(!!win?.confirm(request.message));
    const text = request.error ? `${request.error}\n\n${request.label}` : request.label;
    return Promise.resolve(win?.prompt(text, request.defaultValue ?? '') ?? null);
  };

  /** Whether `name` is refused for `node`: a sibling has it (#479 Q3). The node's own name in another case is a rename. */
  const refusedName = (node: FileSystemNode, name: string) =>
    !!name && name !== node.name && childrenOf(node.parentId).some((n) => n.id !== node.id && clash({ name, type: node.type }, n));

  // ─── Commands ─────────────────────────────────────────────────────────────

  /** A name a sibling has is refused (#479 Q3) and asked again with that name and the reason (#481 D4). */
  const promptNewFolder = async (defaultValue?: string, error?: string): Promise<void> => {
    const parentId = state().currentFolderId;
    if (!opEnabledIn(allow(), 'newFolder', nodeById(parentId))) return;
    const m = messages();
    const answer = await dialog({ kind: 'prompt', intent: 'new-folder', label: m.folderNamePrompt, defaultValue: defaultValue ?? m.defaultNewFolderName, ...(error ? { error } : {}) });
    const name = typeof answer === 'string' ? answer.trim() : '';
    if (!name || disposed) return;
    if (childrenOf(parentId).some((n) => clash({ name, type: 'folder' }, n))) return promptNewFolder(name, m.nameTaken(name));
    announce(m.announceNewFolder(name));
    api.emit('operation', { kind: 'new-folder', parentId, name });
  };

  /** Rename in the icons view, where a card has no room for an editor: through the prompt (#481 D6). */
  const promptRename = async (id: string, defaultValue?: string, error?: string): Promise<void> => {
    const node = nodeById(id);
    if (!node) return;
    const m = messages();
    const answer = await dialog({ kind: 'prompt', intent: 'rename', nodeId: id, label: m.renameLabel(node.name), defaultValue: defaultValue ?? node.name, ...(error ? { error } : {}) });
    const name = typeof answer === 'string' ? answer.trim() : '';
    const current = nodeById(id);
    if (!name || disposed || !current || name === current.name) return;
    if (refusedName(current, name)) return promptRename(id, name, m.nameTaken(name));
    announce(m.announceRenamed(current.name, name));
    api.emit('operation', { kind: 'rename', nodeId: id, previousName: current.name, newName: name });
  };

  // ─── The rename editor (#479 Q3, #481 D5) ─────────────────────────────────

  /** Counts edits: a decision deferred to the next task belongs to the edit that asked for it. */
  let edits = 0;
  /** The editor has had focus: from now on its absence means the virtual window dropped its row. */
  let editorSeen = false;
  let editorWatch: MutationObserver | null = null;
  let untrackMessage: (() => void) | null = null;

  const editorOf = (id: string) => host.querySelector<HTMLInputElement>(`.rename-input[data-fm-rename="${cssString(id)}"]`);
  /** The rename message's popover panel, in the body host: the node the editor's `aria-errormessage` names. */
  const messageOf = (id: string): HTMLElement | null => {
    const messageId = editorOf(id)?.getAttribute('aria-errormessage');
    return messageId ? doc.getElementById(messageId) : null;
  };

  const hideMessage = () => {
    untrackMessage?.();
    untrackMessage = null;
  };

  /** Places the message under the editor (above it where it does not fit) and keeps it there, once both are rendered. */
  const showMessage = (id: string) => {
    hideMessage();
    const attempt = (left: number): void => {
      if (disposed || state().renameTarget !== id || state().renameRefused === null) return;
      const panel = messageOf(id);
      if (!panel) {
        if (left > 0 && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => attempt(left - 1));
        return;
      }
      const place = () => {
        const editor = editorOf(id);
        const current = messageOf(id);
        if (!editor || !current) return;
        const side = placeBeside(editor, current, 'bottom', MESSAGE_GAP) === 'top' ? 'top' : 'bottom';
        if (side !== state().renameSide) api.setState({ renameSide: side });
      };
      place();
      untrackMessage = trackBeside(panel, place);
    };
    attempt(6);
  };

  /** Stops the edit: the editor and its message close. */
  const closeEdit = () => {
    editorWatch?.disconnect();
    editorWatch = null;
    hideMessage();
    if (state().renameTarget !== null || state().renameRefused !== null) api.setState({ renameTarget: null, renameRefused: null, renameValue: null });
  };

  const commitEdit = (node: FileSystemNode | undefined, name: string) => {
    closeEdit();
    if (!node || !name || name === node.name) return;
    announce(messages().announceRenamed(node.name, name));
    api.emit('operation', { kind: 'rename', nodeId: node.id, previousName: node.name, newName: name });
  };

  /**
   * An edit ends without Enter or Escape (#481 D5). `renameOnLeave` decides;
   * `'keep'` holds only where the editor can stay ('blur', 'window'), and
   * `'commit'` never renames to a refused name. A refused name that is given up
   * is reported, and announced, as the editor that showed it is gone.
   */
  const endRename = (cause: FileManagerRenameLeaveCause): void => {
    const id = state().renameTarget;
    if (id === null || disposed) return;
    const node = nodeById(id);
    if (!node) return closeEdit();
    const name = (editorOf(id)?.value ?? state().renameValue ?? node.name).trim();
    const refused = refusedName(node, name);
    const asked = inputs().renameOnLeave?.({ node, name, refusal: refused ? 'name-taken' : null, cause });
    const keepable = cause === 'blur' || cause === 'window';
    const answer = asked === 'commit' || asked === 'give-up' || (asked === 'keep' && keepable) ? asked : refused ? 'give-up' : 'commit';
    if (answer === 'keep') {
      if (refused && state().renameRefused !== name) {
        api.setState({ renameRefused: name, renameValue: name });
        showMessage(id);
      }
      return;
    }
    if (answer === 'commit' && !refused) return commitEdit(node, name);
    closeEdit();
    if (!refused) return;
    const message = messages().nameTaken(name);
    api.emit('errorReported', { kind: 'name-taken', nodeId: id, name, message });
    announce(message, true);
  };

  /** Watches for the editor's row leaving the virtual window: the `'scroll'` end of an edit. */
  const watchEditor = (id: string) => {
    editorWatch?.disconnect();
    editorWatch = null;
    if (typeof MutationObserver === 'undefined') return;
    editorWatch = new MutationObserver(() => {
      if (state().renameTarget === id && editorSeen && !editorOf(id)) endRename('scroll');
    });
    editorWatch.observe(host, { childList: true, subtree: true });
  };

  const beginRename = () => {
    const [id] = state().selectedIds;
    if (state().selectedIds.length !== 1 || !opEnabledOnAll(allow(), 'rename', selectedNodes())) return;
    if (state().viewMode === 'icons') return void promptRename(id);
    if (state().renameTarget === id) return;
    endRename('rename');
    edits++;
    editorSeen = false;
    api.setState({ renameTarget: id, renameRefused: null, renameValue: null });
    watchEditor(id);
    const edit = edits;
    // Once: a frame-late retry must not pull focus back into an editor the user already left.
    whenRendered(`.rename-input[data-fm-rename="${cssString(id)}"]`, (input) => {
      if (edit !== edits || editorSeen || state().renameTarget !== id) return;
      input.focus();
      (input as HTMLInputElement).select();
    });
  };

  /** Enter: a refused name keeps the editor open, saying why in its message (#481 D5); anything else renames. */
  const commitRename = (id: string, value: string) => {
    if (state().renameTarget !== id) return;
    const node = nodeById(id);
    const name = value.trim();
    if (node && refusedName(node, name)) {
      api.setState({ renameRefused: name, renameValue: value });
      showMessage(id);
      return;
    }
    commitEdit(node, name);
  };

  const deleteSelection = async () => {
    const ids = state().selectedIds;
    if (ids.length === 0 || !opEnabledOnAll(allow(), 'delete', selectedNodes())) return;
    const nodes = selectedNodes().filter((n): n is FileSystemNode => !!n);
    const confirmed = await dialog({ kind: 'confirm', intent: 'delete', message: messages().deleteConfirm(nodes), nodeIds: [...ids] });
    if (!confirmed || disposed) return;
    setSelection([]);
    announce(messages().announceDeleted(ids.length));
    api.emit('operation', { kind: 'delete', nodeIds: [...ids] });
  };

  const setClipboard = (clipMode: 'cut' | 'copy') => {
    const ids = state().selectedIds;
    if (ids.length === 0 || !opEnabledOnAll(allow(), clipMode, selectedNodes())) return;
    api.setState({ clipboard: { mode: clipMode, ids } });
  };

  /** By source id, how each same-name clash in the target resolves; empty without a resolver. */
  const pasteConflicts = async (ids: readonly string[], target: string | null): Promise<Record<string, ConflictDecision>> => {
    const resolver = inputs().conflictResolver;
    if (!resolver) return {};
    const siblings = childrenOf(target);
    const clashes = ids
      .map((id) => nodeById(id))
      .filter((src): src is FileSystemNode => !!src)
      .map((src) => ({ src, existing: siblings.find((n) => n.id !== src.id && clash(src, n)) }))
      .filter((c): c is { src: FileSystemNode; existing: FileSystemNode } => !!c.existing);
    // One question at a time: the consumer's dialog asks them in order.
    return clashes.reduce<Promise<Record<string, ConflictDecision>>>(
      async (acc, { src, existing }) => ({ ...(await acc), [src.id]: await resolver({ existingNode: existing, incomingName: src.name, mode: 'paste' }) }),
      Promise.resolve({}),
    );
  };

  /** Never into a source or below one (#479 D1); a refused paste is announced, so a shortcut never fails silently. */
  const paste = async () => {
    const clip = state().clipboard;
    const target = state().currentFolderId;
    if (!clip || !opEnabledIn(allow(), 'paste', nodeById(target))) return;
    if (insideSources(allNodes(), clip.ids, target)) return announce(messages().cannotPasteIntoSource, true);
    const conflicts = await pasteConflicts(clip.ids, target);
    if (disposed) return;
    announce(messages().announcePasted(clip.ids.length));
    api.emit('operation', { kind: 'paste', mode: clip.mode, sourceIds: [...clip.ids], targetFolderId: target, conflicts });
    if (clip.mode === 'cut') api.setState({ clipboard: null });
  };

  /** Whether a drag to move may drop these nodes into `target` (#479 D12). */
  const canMoveInto = (ids: readonly string[], target: string | null): boolean => {
    const sources = ids.map(nodeById);
    return (
      sources.length > 0 &&
      sources.every((s) => !!s) &&
      opEnabledOnAll(allow(), 'cut', sources) &&
      opEnabledIn(allow(), 'paste', nodeById(target)) &&
      !insideSources(allNodes(), ids, target) &&
      !sources.every((s) => s!.parentId === target)
    );
  };

  /** A drop of a drag to move: a cut paste after the same clash questions, the clipboard untouched. */
  const moveInto = async (ids: readonly string[], target: string | null) => {
    const conflicts = await pasteConflicts(ids, target);
    if (disposed) return;
    announce(messages().announcePasted(ids.length));
    api.emit('operation', { kind: 'paste', mode: 'cut', sourceIds: [...ids], targetFolderId: target, conflicts });
  };

  let uploadCounter = 0;
  const uploadId = () => `upload-${Date.now().toString(36)}-${++uploadCounter}`;

  /** Uploads into `target` the files `accept` takes; each refused file is reported and announced (#479 D9). */
  const handleFiles = async (files: readonly File[], target: string | null) => {
    if (!uploadAllowedInto(target)) return;
    const m = messages();
    const accept = inputs().accept ?? null;
    const refused = files.filter((f) => !acceptsFile(accept, f));
    refused.forEach((f) => api.emit('errorReported', { kind: 'rejected', fileName: f.name, message: m.rejectedFile(f.name) }));
    if (refused.length > 0) announce(refused.map((f) => m.rejectedFile(f.name)).join(' '), true);
    const accepted = files.filter((f) => acceptsFile(accept, f));
    if (accepted.length === 0) return;
    const nameOf = inputs().uploadNameOf;
    const siblings = childrenOf(target);
    const resolver = inputs().conflictResolver;
    const decided = await accepted.reduce<Promise<{ file: File; name: string; decision: ConflictDecision | null }[]>>(async (acc, file) => {
      const name = (nameOf ? nameOf(file) : '') || file.name;
      const existing = siblings.find((n) => clash({ name, type: 'file' }, n));
      const decision = existing && resolver ? await resolver({ existingNode: existing, incomingName: name, mode: 'upload' }) : null;
      return [...(await acc), { file, name, decision }];
    }, Promise.resolve([]));
    const kept = decided.filter((d) => d.decision?.action !== 'skip');
    if (kept.length === 0 || disposed) return;
    const added: UploadEntry[] = kept.map(({ file, name }) => ({ id: uploadId(), file, name, targetFolderId: target, progress: 0, status: 'pending' }));
    api.setState({ uploads: [...state().uploads, ...added] });
    api.emit('uploadRequest', {
      files: kept.map((k) => k.file),
      targetFolderId: target,
      uploads: added,
      conflictResolutions: kept
        .filter((k) => k.decision && k.decision.action !== 'skip')
        .map((k) => ({ fileName: k.file.name, action: k.decision!.action as 'replace' | 'rename', newName: k.decision!.newName })),
    });
  };

  /** Touch devices get no OS file drop: the toolbar's Upload opens a picker. */
  const openUploadPicker = () => {
    const target = state().currentFolderId;
    if (!uploadAllowedInto(target)) return;
    const input = doc.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.hidden = true;
    input.accept = inputs().accept ?? '';
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      input.remove();
      if (files.length > 0) void handleFiles(files, target);
    });
    // A dismissed OS dialog fires cancel, never change.
    input.addEventListener('cancel', () => input.remove());
    doc.body.appendChild(input);
    input.click();
  };

  const run = (command: string) => {
    switch (command) {
      case 'newFolder':
        return void promptNewFolder();
      case 'rename':
        return beginRename();
      case 'delete':
        return void deleteSelection();
      case 'cut':
      case 'copy':
        return setClipboard(command);
      case 'paste':
        return void paste();
      case 'upload':
        return openUploadPicker();
    }
  };

  const runCustom = (key: string) => {
    const command = (inputs().commands ?? []).find((c) => c.key === key);
    if (!command) return;
    const nodes = selectedNodes().filter((n): n is FileSystemNode => !!n);
    const folderId = state().currentFolderId;
    if (command.enabled && !command.enabled(nodes, customCommandContext(allow(), allNodes(), folderId))) return;
    api.emit('command', { key, nodes, folderId });
  };

  const setViewMode = (next: FileManagerViewMode) => {
    if (state().viewMode === next) return;
    endRename('view');
    api.setState({ viewMode: next, renameTarget: null, renameRefused: null });
  };

  // ─── Uploads panel ────────────────────────────────────────────────────────

  /** Focus that was on a removed upload button goes to the nearest entry left, else into the content. */
  const refocusUploads = (removed: readonly string[], previous: readonly UploadEntry[], kept: readonly UploadEntry[]) => {
    const at = previous.findIndex((u) => removed.includes(u.id));
    const left = new Set(kept.map((u) => u.id));
    const next = previous.slice(at + 1).find((u) => left.has(u.id)) ?? previous.slice(0, Math.max(at, 0)).reverse().find((u) => left.has(u.id));
    if (next) whenRendered(`.upload-item[data-upload-id="${cssString(next.id)}"] .upload-action`, (el) => el.focus());
    else whenRendered('[data-fm-content] [tabindex="0"]', (el) => el.focus());
  };

  const cancelUpload = (id: string, button: HTMLElement) => {
    const uploads = state().uploads;
    const upload = uploads.find((u) => u.id === id);
    if (!upload || (upload.status !== 'pending' && upload.status !== 'uploading')) return;
    const cancelled: UploadEntry = { ...upload, status: 'cancelled' };
    const hadFocus = doc.activeElement === button;
    api.setState({ uploads: uploads.map((u) => (u === upload ? cancelled : u)) });
    api.emit('uploadCancel', { id, upload: cancelled });
    announce(messages().announceUploadCancelled(cancelled.name || cancelled.file.name));
    // The entry stays, with Dismiss where Cancel was.
    if (hadFocus) whenRendered(`[data-fm-upload-dismiss="${cssString(id)}"]`, (el) => el.focus());
  };

  const dismissUploads = (ids: readonly string[], button: HTMLElement) => {
    const uploads = state().uploads;
    const drop = new Set(ids);
    const kept = uploads.filter((u) => !drop.has(u.id) || !isFinishedUpload(u));
    if (kept.length === uploads.length) return;
    const hadFocus = doc.activeElement === button;
    api.setState({ uploads: kept });
    if (hadFocus) refocusUploads(ids, uploads, kept);
  };

  // ─── The Folders drawer (narrow layout, #479 D8) ──────────────────────────

  const treePane = () => host.querySelector<HTMLElement>('.tree-pane');
  const foldersButton = () => host.querySelector<HTMLElement>('[data-fm-folders]');
  /** Whether focus was in the drawer when it began to close (WebKit then restores it to nothing). */
  let focusInDrawer: boolean | null = null;

  const openFolders = () => {
    if (state().foldersOpen) return;
    api.setState({ foldersOpen: true });
    whenRendered('.tree-pane', (pane) => {
      popover(pane, true);
      // Focus goes into the drawer, on the tree's tab stop, so every way of closing it brings focus back to the
      // button. Left where it was, it would be nowhere in WebKit, which does not focus a clicked button.
      const item = pane.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]') ?? pane.querySelector<HTMLElement>('[role="treeitem"]');
      item?.focus();
    });
  };

  const closeFolders = () => {
    if (!state().foldersOpen) return;
    const pane = treePane();
    const inside = !!pane && pane.contains(doc.activeElement);
    api.setState({ foldersOpen: false });
    popover(pane, false);
    if (inside) foldersButton()?.focus();
  };

  // Escape and light dismiss close the auto popover natively: follow them.
  const onBeforeToggle = (ev: Event) => {
    const pane = ev.target as Element;
    if (pane.classList?.contains('tree-pane') && (ev as ToggleEvent).newState === 'closed') focusInDrawer = pane.contains(doc.activeElement);
  };
  const onToggle = (ev: Event) => {
    const pane = ev.target as Element;
    if (!pane.classList?.contains('tree-pane')) return;
    const open = (ev as ToggleEvent).newState === 'open';
    const inside = focusInDrawer ?? pane.contains(doc.activeElement);
    focusInDrawer = null;
    if (open === state().foldersOpen) return;
    api.setState({ foldersOpen: open });
    if (!open && inside) foldersButton()?.focus();
  };

  // ─── Context menu ─────────────────────────────────────────────────────────

  const closeMenu = (restore = true) => {
    if (!state().contextMenu) return;
    menuCleanup?.();
    menuCleanup = null;
    api.setState({ contextMenu: null });
    const back = menuReturn;
    menuReturn = null;
    if (restore) back?.focus();
  };

  const openMenu = (targetId: string, x: number, y: number) => {
    if (allow() === false && (inputs().commands ?? []).length === 0) return;
    menuCleanup?.();
    const active = doc.activeElement;
    // Body is no place to return to: an unfocused open restores nothing.
    menuReturn = active instanceof HTMLElement && active !== doc.body ? active : null;
    api.setState({ contextMenu: { x, y, targetId } });
    // APG menu: focus moves into the menu when it opens.
    whenRendered('.context-menu .menu-item:not([disabled])', (item) => item.focus());
    const outside = (ev: Event) => {
      const menu = host.querySelector('.context-menu');
      if (menu && ev.target instanceof Node && menu.contains(ev.target)) return;
      closeMenu(ev.type !== 'contextmenu');
    };
    const escape = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      closeMenu();
    };
    doc.addEventListener('click', outside, true);
    doc.addEventListener('contextmenu', outside, true);
    doc.addEventListener('keydown', escape, true);
    menuCleanup = () => {
      doc.removeEventListener('click', outside, true);
      doc.removeEventListener('contextmenu', outside, true);
      doc.removeEventListener('keydown', escape, true);
    };
  };

  /** A context menu on a node selects it first, unless it is already part of the selection. */
  const contextMenuAt = (nodeId: string, x: number, y: number) => {
    if (mode() !== 'none' && !state().selectedIds.includes(nodeId)) setSelection([nodeId]);
    openMenu(nodeId, x, y);
  };

  const menuKeydown = (ev: KeyboardEvent, item: HTMLElement) => {
    const items = [...host.querySelectorAll<HTMLElement>('.context-menu .menu-item:not([disabled])')];
    const next = rovingTarget(ev.key, { count: items.length, from: items.indexOf(item), orientation: 'vertical', wrap: true });
    if (next !== null && items[next]) {
      ev.preventDefault();
      items[next].focus();
    } else if (ev.key === 'Tab') {
      closeMenu(false);
    }
  };

  // ─── Content keys ─────────────────────────────────────────────────────────

  const contentKeydown = (ev: KeyboardEvent, origin: HTMLElement) => {
    const ctrl = ev.ctrlKey || ev.metaKey;
    const key = ev.key.toLowerCase();
    const selected = state().selectedIds;
    const card = origin.closest<HTMLElement>('.icon-card');
    // Up a folder (#481 Q6); at the root the key is left alone.
    if (ev.key === 'ArrowUp' && ev.altKey && !ctrl && !ev.shiftKey) {
      if (goUp()) ev.preventDefault();
      return;
    }
    if (ev.key === 'Enter') {
      // Same as a double click. It acts on the focused card or row, not on a stale selection.
      // preventDefault also keeps a linked card from following its href.
      const id = card?.dataset['nodeId'] ?? origin.closest<HTMLElement>('tr[data-row-key]')?.dataset['rowKey'] ?? (selected.length === 1 ? selected[0] : undefined);
      const node = id === undefined ? undefined : nodeById(id);
      if (!node) return;
      ev.preventDefault();
      if (card && mode() !== 'none') setSelection([node.id]);
      activate(node);
      return;
    }
    if ((ev.key === 'ContextMenu' || (ev.key === 'F10' && ev.shiftKey)) && selected.length > 0) {
      ev.preventDefault();
      const rect = origin.getBoundingClientRect();
      openMenu(selected[0], rect.left + rect.width / 2, rect.bottom);
      return;
    }
    const shortcut: string | null =
      ev.key === 'Delete'
        ? 'delete'
        : ev.key === 'F2'
          ? 'rename'
          : ctrl && ev.shiftKey && key === 'n'
            ? 'newFolder'
            : ctrl && !ev.shiftKey && key === 'x'
              ? 'cut'
              : ctrl && !ev.shiftKey && key === 'c'
                ? 'copy'
                : ctrl && !ev.shiftKey && key === 'v'
                  ? 'paste'
                  : null;
    if (shortcut) {
      const ready = shortcut === 'paste' ? !!state().clipboard : shortcut === 'newFolder' || selected.length > 0;
      if (!ready) return;
      ev.preventDefault();
      run(shortcut);
      return;
    }
    // Icon view: the cards reflow, so every arrow walks the linear order.
    if (!card) return;
    const cards = [...host.querySelectorAll<HTMLElement>('.icon-grid .icon-card')];
    const from = cards.indexOf(card);
    const forward = ev.key === 'ArrowRight' || ev.key === 'ArrowDown';
    const back = ev.key === 'ArrowLeft' || ev.key === 'ArrowUp';
    const target = ev.key === 'Home' ? 0 : ev.key === 'End' ? cards.length - 1 : forward ? Math.min(cards.length - 1, from + 1) : back ? Math.max(0, from - 1) : -1;
    if (from < 0 || target < 0 || ctrl || ev.altKey) return;
    ev.preventDefault();
    api.setState({ iconFocusId: cards[target].dataset['nodeId'] ?? null });
    cards[target].focus();
  };

  const cardClick = (card: HTMLElement, ev: MouseEvent) => {
    const id = card.dataset['nodeId'];
    const m = mode();
    if (!id || m === 'none') return;
    const selected = state().selectedIds;
    if (m === 'multiple' && (ev.ctrlKey || ev.metaKey)) {
      setSelection(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
    } else if (m === 'multiple' && ev.shiftKey && selected.length > 0) {
      const ids = entries().map((e) => e.id);
      const a = ids.indexOf(selected[selected.length - 1]);
      const b = ids.indexOf(id);
      if (a < 0 || b < 0) return;
      const range = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
      setSelection([...selected, ...range.filter((r) => !selected.includes(r))]);
    } else {
      setSelection([id]);
    }
  };

  // ─── Delegated listeners ──────────────────────────────────────────────────

  const onClick = (ev: MouseEvent) => {
    const target = ev.target as Element;
    const command = target.closest<HTMLElement>('[data-fm-command], [data-fm-custom]');
    if (command) {
      if ((command as HTMLButtonElement).disabled) return;
      const inMenu = !!command.closest('.context-menu');
      const builtIn = command.dataset['fmCommand'];
      // The list's editor takes focus; the icons view's prompt (#481 D6) gives it back to the card.
      if (inMenu) closeMenu(builtIn !== 'rename' || state().viewMode === 'icons');
      if (builtIn) run(builtIn);
      else runCustom(command.dataset['fmCustom']!);
      return;
    }
    const cancel = target.closest<HTMLElement>('[data-fm-upload-cancel]');
    if (cancel) return cancelUpload(cancel.dataset['fmUploadCancel']!, cancel);
    const dismiss = target.closest<HTMLElement>('[data-fm-upload-dismiss]');
    if (dismiss) return dismissUploads([dismiss.dataset['fmUploadDismiss']!], dismiss);
    const dismissAll = target.closest<HTMLButtonElement>('[data-fm-uploads-dismiss-all]');
    if (dismissAll) {
      if (!dismissAll.disabled) dismissUploads(state().uploads.filter(isFinishedUpload).map((u) => u.id), dismissAll);
      return;
    }
    if (target.closest('[data-fm-folders]')) return state().foldersOpen ? closeFolders() : openFolders();
    const crumb = target.closest<HTMLElement>('[data-fm-navigate]');
    if (crumb) return navigateTo(crumb.dataset['fmNavigate'] || null);
    const toggle = target.closest<HTMLElement>('[data-fm-view]');
    if (toggle) return setViewMode(parseFileManagerViewMode(toggle.dataset['fmView']));
    const card = target.closest<HTMLElement>('.icon-card');
    // A click on a linked file selects it like any other (#479 D15); a middle click (auxclick) is the browser's.
    if (card) {
      if (card.tagName === 'A') ev.preventDefault();
      return cardClick(card, ev);
    }
    // The name link in a list row: the row's own click selects.
    if (target.closest('a.row-link')) ev.preventDefault();
  };

  // The rename box is inside a datatable row: its clicks must not reach the row's selection.
  const onClickCapture = (ev: MouseEvent) => {
    if ((ev.target as Element).closest?.('.rename-input')) ev.stopPropagation();
  };

  const onDblClick = (ev: MouseEvent) => {
    const id = (ev.target as Element).closest<HTMLElement>('.icon-card')?.dataset['nodeId'];
    const node = id === undefined ? undefined : nodeById(id);
    if (node) activate(node);
  };

  const onContextMenu = (ev: MouseEvent) => {
    const id = (ev.target as Element).closest<HTMLElement>('.icon-card')?.dataset['nodeId'];
    if (id === undefined) return;
    ev.preventDefault();
    contextMenuAt(id, ev.clientX, ev.clientY);
  };

  const onKeydown = (ev: KeyboardEvent) => {
    const origin = ev.target as HTMLElement;
    const rename = origin.closest<HTMLInputElement>('.rename-input');
    if (rename) {
      // The editor owns every key: Delete deletes a character, Ctrl+C copies text, Alt+↑ moves the caret.
      const id = rename.dataset['fmRename']!;
      if (ev.key === 'Enter') {
        ev.preventDefault();
        commitRename(id, rename.value);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeEdit();
      } else {
        return;
      }
      // A finished edit gives focus back to its row, not to the page (#481 D9).
      if (state().renameTarget === null && doc.activeElement === rename) whenRendered(`tr[data-row-key="${cssString(id)}"]`, (row) => row.focus());
      return;
    }
    const item = origin.closest<HTMLElement>('.context-menu .menu-item');
    if (item) return menuKeydown(ev, item);
    if (isEditable(origin) || !origin.closest('[data-fm-content]')) return;
    contentKeydown(ev, origin);
  };

  const onFocusIn = (ev: FocusEvent) => {
    const target = ev.target as Element;
    if (target.closest?.('.rename-input')?.getAttribute('data-fm-rename') === state().renameTarget) editorSeen = true;
    const id = target.closest<HTMLElement>('.icon-card')?.dataset['nodeId'];
    if (id !== undefined && id !== state().iconFocusId) api.setState({ iconFocusId: id });
  };

  /**
   * Focus leaving the editor (#481 D5), decided on the next task: focus that
   * moved within the page is `'blur'`; a window or tab that lost focus leaves
   * the editor the active element of a document without focus, `'window'`.
   * Focus that came back ends nothing, and an editor the front removed is the
   * `'scroll'` watch's.
   */
  const onFocusOut = (ev: FocusEvent) => {
    const id = (ev.target as Element).closest?.<HTMLInputElement>('.rename-input')?.dataset['fmRename'];
    if (id === undefined || state().renameTarget !== id) return;
    const edit = edits;
    setTimeout(() => {
      const editor = editorOf(id);
      if (disposed || edit !== edits || state().renameTarget !== id || !editor) return;
      const here = doc.hasFocus();
      if (here && doc.activeElement === editor) return;
      endRename(here ? 'blur' : 'window');
    }, 0);
  };

  const onInput = (ev: Event) => {
    const rename = (ev.target as Element).closest<HTMLInputElement>('.rename-input');
    if (rename) {
      // The next edit clears the refusal (#481 D5); the text is kept so a re-render writes back what was typed.
      editorSeen = true;
      if (rename.dataset['fmRename'] === state().renameTarget) api.setState({ renameValue: rename.value, renameRefused: null });
      if (state().renameRefused === null) hideMessage();
      return;
    }
    const search = (ev.target as Element).closest<HTMLInputElement>('[data-fm-search]');
    if (!search) return;
    api.setState({ searchQuery: search.value });
    // The result count, once the keystroke burst is over.
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (state().searchQuery.trim()) announce(messages().announceSearchResults(entries().length));
    }, SEARCH_ANNOUNCE_MS);
  };

  // ─── Drop targets (OS files and drags to move) ────────────────────────────

  let marked: HTMLElement | null = null;
  /**
   * Marks the folder under a drag (`data-drop-target`). Tree items and rows,
   * which the treeview and the datatable render, get the attribute directly: a
   * transient mark, never in server HTML. A card's mark is in its bag too.
   */
  const markTarget = (el: HTMLElement | null, folderId: string | null) => {
    if (marked !== el) marked?.removeAttribute('data-drop-target');
    marked = el;
    el?.setAttribute('data-drop-target', 'true');
    const card = el?.classList.contains('icon-card') ? folderId : null;
    if (state().dropTargetId !== card) api.setState({ dropTargetId: card });
  };

  // ─── OS file drops (#479 D11) ─────────────────────────────────────────────

  const hasFiles = (ev: DragEvent) => !!ev.dataTransfer && [...ev.dataTransfer.types].includes('Files');
  // The tree pane joins the content for drops: a drop on a tree item uploads into that folder.
  const inDropZone = (ev: Event) => !!(ev.target as Element).closest?.('[data-fm-content], .tree-pane');

  /** The folder a drop on `target` goes into: the folder under it, else the open folder. */
  const dropFolderAt = (target: Element): { folderId: string | null; el: HTMLElement | null } => {
    const el = target.closest<HTMLElement>(FOLDER_UNDER);
    const id = el?.dataset['nodeId'] ?? el?.dataset['rowKey'];
    const node = id === undefined ? undefined : nodeById(id);
    return node?.type === 'folder' ? { folderId: node.id, el } : { folderId: state().currentFolderId, el: null };
  };

  /** A folder that refuses uploads gets no preventDefault: the browser shows "no drop" there. */
  const acceptFiles = (ev: DragEvent) => {
    const { folderId, el } = dropFolderAt(ev.target as Element);
    if (!uploadAllowedInto(folderId)) return markTarget(null, null);
    ev.preventDefault();
    ev.dataTransfer!.dropEffect = 'copy';
    markTarget(el, folderId);
  };

  const endFileDrag = () => {
    dragDepth = 0;
    markTarget(null, null);
    if (state().dropActive) api.setState({ dropActive: false });
  };

  const onDragEnter = (ev: DragEvent) => {
    if (!inputs().allowUpload || !inDropZone(ev) || !hasFiles(ev)) return;
    if (++dragDepth === 1 && uploadAllowedInto(state().currentFolderId)) api.setState({ dropActive: true });
    acceptFiles(ev);
  };
  const onDragOver = (ev: DragEvent) => {
    if (!inputs().allowUpload || !inDropZone(ev) || !hasFiles(ev)) return;
    acceptFiles(ev);
  };
  const onDragLeave = (ev: DragEvent) => {
    if (!inputs().allowUpload || !inDropZone(ev)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) endFileDrag();
  };
  const onDrop = (ev: DragEvent) => {
    if (!inputs().allowUpload || !inDropZone(ev) || !ev.dataTransfer) return;
    const { folderId } = dropFolderAt(ev.target as Element);
    endFileDrag();
    if (!uploadAllowedInto(folderId)) return;
    ev.preventDefault();
    if (state().touchMode) return;
    const files = Array.from(ev.dataTransfer.files ?? []);
    if (files.length > 0) void handleFiles(files, folderId);
  };

  // ─── Drag to move (#479 D12) ──────────────────────────────────────────────
  //
  // A mouse or pen press past 4px drags. A touch held 600ms opens the context
  // menu (as the long press did); moving past the threshold then closes it and
  // drags, lifting keeps it; a touch that moves before the hold is a scroll.
  // The drop is a cut paste. Text selection is the sheet's (`user-select`), so
  // pointerdown is never prevented: focus still follows a click (S3).

  const gesture = new DragGesture({ threshold: DRAG_THRESHOLD, holdMs: TOUCH_HOLD_MS });
  let press: Press | null = null;
  let lastPoint: Point = { x: 0, y: 0 };
  let scroll: { readonly el: HTMLElement; readonly speed: number } | null = null;
  let scrollFrame = 0;
  let unswallow: (() => void) | null = null;

  /**
   * The click that ends a drag (or a long press) lands on whatever is under
   * the pointer, in every engine (S3): eat it, and only it. A new press or key
   * gives the swallow up, so a drag that ends with no click costs nothing.
   */
  const swallowNextClick = () => {
    unswallow?.();
    const target: EventTarget = win ?? doc;
    const eat = (ev: Event) => {
      ev.preventDefault();
      ev.stopPropagation();
      unswallow?.();
    };
    const giveUp = () => unswallow?.();
    target.addEventListener('click', eat, true);
    target.addEventListener('pointerdown', giveUp, true);
    target.addEventListener('keydown', giveUp, true);
    const timer = setTimeout(giveUp, 0);
    unswallow = () => {
      target.removeEventListener('click', eat, true);
      target.removeEventListener('pointerdown', giveUp, true);
      target.removeEventListener('keydown', giveUp, true);
      clearTimeout(timer);
      unswallow = null;
    };
  };

  /** The nearest scrolling ancestor inside the host. */
  const scrollerOf = (el: Element | null): HTMLElement | null => {
    for (let cursor = el; cursor && cursor !== host; cursor = cursor.parentElement) {
      if (!(cursor instanceof HTMLElement) || cursor.scrollHeight <= cursor.clientHeight + 1) continue;
      const overflow = win?.getComputedStyle(cursor).overflowY;
      if (overflow === 'auto' || overflow === 'scroll') return cursor;
    }
    return null;
  };

  const stopAutoScroll = () => {
    scroll = null;
    if (scrollFrame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
  };

  /** Within 2rem of a scroller's top or bottom edge, a frame loop scrolls it, faster deeper in. */
  const autoScroll = (under: Element | null, y: number) => {
    const el = scrollerOf(under);
    const rect = el?.getBoundingClientRect();
    const speed =
      !el || !rect || rect.height === 0
        ? 0
        : y < rect.top + AUTO_SCROLL_EDGE
          ? -Math.ceil((rect.top + AUTO_SCROLL_EDGE - y) / 4)
          : y > rect.bottom - AUTO_SCROLL_EDGE
            ? Math.ceil((y - rect.bottom + AUTO_SCROLL_EDGE) / 4)
            : 0;
    scroll = el && speed ? { el, speed } : null;
    if (scroll && !scrollFrame && typeof requestAnimationFrame === 'function') scrollFrame = requestAnimationFrame(scrollStep);
  };

  const scrollStep = () => {
    scrollFrame = 0;
    if (!scroll || !press?.moving || press.cancelled) return;
    scroll.el.scrollTop += scroll.speed;
    // The rows under a resting pointer changed: hit-test again, which also schedules the next frame.
    trackDrag(lastPoint);
  };

  /** The folder a move onto `el` goes into; undefined when it is no folder. */
  const moveTargetOf = (el: HTMLElement): string | null | undefined => {
    if (el.hasAttribute('data-fm-navigate')) return el.dataset['fmNavigate'] || null;
    const id = el.dataset['nodeId'] ?? el.dataset['rowKey'];
    return id !== undefined && nodeById(id)?.type === 'folder' ? id : undefined;
  };

  // The ghost follows the pointer through two custom properties: a re-render per pointermove would cost the whole view.
  const placeGhost = (point: Point) => {
    const ghost = host.querySelector<HTMLElement>('.drag-ghost');
    ghost?.style.setProperty('--mp-file-manager-ghost-x', `${point.x}px`);
    ghost?.style.setProperty('--mp-file-manager-ghost-y', `${point.y}px`);
  };

  const trackDrag = (point: Point) => {
    const p = press;
    if (!p) return;
    lastPoint = point;
    placeGhost(point);
    const hit = doc.elementFromPoint?.(point.x, point.y) ?? null;
    const under = hit && host.contains(hit) ? hit : null;
    autoScroll(under, point.y);
    const el = under?.closest<HTMLElement>(MOVE_TARGET) ?? null;
    const folderId = el ? moveTargetOf(el) : undefined;
    const ok = folderId !== undefined && canMoveInto(p.ids, folderId);
    p.target = ok ? { folderId } : null;
    markTarget(ok ? el : null, ok ? folderId : null);
  };

  const hideDrag = () => {
    stopAutoScroll();
    markTarget(null, null);
    popover(host.querySelector('.drag-ghost'), false);
    if (state().dragLabel !== null) api.setState({ dragLabel: null });
  };

  const onDragKey = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape' || !press?.moving || press.cancelled) return;
    ev.preventDefault();
    ev.stopPropagation();
    press.cancelled = true;
    press.target = null;
    hideDrag();
  };

  /** Moves the selection when the pressed node is part of it, else only that node. */
  const beginDrag = (p: Press) => {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    const selected = state().selectedIds;
    const ids = selected.includes(p.id) ? selected : [p.id];
    const nodes = ids.map(nodeById).filter((n): n is FileSystemNode => !!n);
    if (nodes.length === 0) return endPress();
    if (state().contextMenu) closeMenu(false);
    p.moving = true;
    p.ids = ids;
    api.setState({ dragLabel: nodes.length === 1 ? nodes[0].name : messages().itemCount(nodes.length) });
    doc.addEventListener('keydown', onDragKey, true);
    // A manual popover: in the top layer, above any clipping or stacking ancestor (S3).
    whenRendered('.drag-ghost', (ghost) => {
      popover(ghost, true);
      placeGhost(lastPoint);
    });
  };

  const onPressMove = (ev: PointerEvent) => {
    const p = press;
    if (!p || ev.pointerId !== p.pointerId || p.cancelled) return;
    const point = { x: ev.clientX, y: ev.clientY };
    if (!p.moving) {
      const phase = gesture.move(point, Date.now());
      // A touch that moved before the hold is the browser's scroll.
      if (phase === 'scrolling') return endPress();
      if (phase !== 'dragging') return;
      // A held finger trembles: only a real move drags.
      const delta = gesture.delta(point);
      if (Math.hypot(delta.x, delta.y) < DRAG_THRESHOLD) return;
      lastPoint = point;
      beginDrag(p);
      if (press !== p) return;
    }
    trackDrag(point);
  };

  const onPressUp = (ev: PointerEvent) => {
    const p = press;
    if (!p || ev.pointerId !== p.pointerId) return;
    endPress();
    if (p.moving || p.held) swallowNextClick();
    if (p.moving && !p.cancelled && p.target) void moveInto(p.ids, p.target.folderId);
  };

  const onPressCancel = (ev: PointerEvent) => {
    if (press && ev.pointerId === press.pointerId) endPress();
  };

  /** The long press: the context menu on the pressed node; moving on from here drags. */
  const onHold = () => {
    holdTimer = undefined;
    const p = press;
    if (!p || p.moving || gesture.phase !== 'pressed') return;
    gesture.hold(p.downAt + TOUCH_HOLD_MS);
    p.held = true;
    // Android opens the menu itself on its own long press (contextmenu): never twice.
    if (state().contextMenu?.targetId !== p.id) contextMenuAt(p.id, p.x, p.y);
  };

  function endPress(): void {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    doc.removeEventListener('pointermove', onPressMove);
    doc.removeEventListener('pointerup', onPressUp);
    doc.removeEventListener('pointercancel', onPressCancel);
    doc.removeEventListener('keydown', onDragKey, true);
    gesture.cancel();
    const p = press;
    press = null;
    if (p?.moving) hideDrag();
  }

  const onPointerDown = (ev: PointerEvent) => {
    if (press) {
      const other = ev.pointerId !== press.pointerId;
      endPress();
      // A second finger turns the press into a pinch.
      if (other) return;
    }
    if (ev.button !== 0 || isEditable(ev.target)) return;
    const el = (ev.target as Element).closest<HTMLElement>(PRESSABLE);
    const id = el?.dataset['nodeId'] ?? el?.dataset['rowKey'];
    if (!el || id === undefined || !el.closest('[data-fm-content]') || !nodeById(id)) return;
    const now = Date.now();
    const pointerType = ev.pointerType || 'mouse';
    gesture.down({ x: ev.clientX, y: ev.clientY }, pointerType, now);
    press = {
      pointerId: ev.pointerId,
      id,
      touch: pointerType === 'touch',
      x: ev.clientX,
      y: ev.clientY,
      downAt: now,
      held: false,
      moving: false,
      cancelled: false,
      ids: [],
      target: null,
    };
    doc.addEventListener('pointermove', onPressMove);
    doc.addEventListener('pointerup', onPressUp);
    doc.addEventListener('pointercancel', onPressCancel);
    if (press.touch) holdTimer = setTimeout(onHold, TOUCH_HOLD_MS);
  };

  // touch-action cannot change mid-gesture: once the hold fired, only a non-passive touchmove stops the pan.
  const onTouchMove = (ev: TouchEvent) => {
    if (press && (press.held || press.moving) && ev.cancelable) ev.preventDefault();
  };

  // A press on the rename message (in the body host, outside the host) keeps focus in the editor (#481 D5):
  // focus moves with mousedown's default action.
  const onMessagePress = (ev: MouseEvent) => {
    const id = state().renameTarget;
    const panel = id === null || state().renameRefused === null ? null : messageOf(id);
    if (panel && ev.target instanceof Node && panel.contains(ev.target)) ev.preventDefault();
  };
  doc.addEventListener('mousedown', onMessagePress, true);

  const listeners: [string, EventListener, boolean?][] = [
    ['click', onClick as EventListener],
    ['click', onClickCapture as EventListener, true],
    ['dblclick', onDblClick as EventListener],
    ['contextmenu', onContextMenu as EventListener],
    ['keydown', onKeydown as EventListener],
    ['focusin', onFocusIn as EventListener],
    ['focusout', onFocusOut as EventListener],
    ['input', onInput],
    ['dragenter', onDragEnter as EventListener],
    ['dragover', onDragOver as EventListener],
    ['dragleave', onDragLeave as EventListener],
    ['drop', onDrop as EventListener],
    ['pointerdown', onPointerDown as EventListener],
    // toggle does not bubble: hear it on the way down.
    ['beforetoggle', onBeforeToggle, true],
    ['toggle', onToggle, true],
  ];
  listeners.forEach(([type, fn, capture]) => host.addEventListener(type, fn, capture ?? false));
  host.addEventListener('touchmove', onTouchMove as EventListener, { passive: false });

  // A coarse pointer means no OS file drop: the toolbar's Upload button stands in.
  const coarse = win?.matchMedia?.('(pointer: coarse)').matches ?? false;
  if (coarse) api.setState({ touchMode: true });

  engines.set(host, { setSelection, setExpanded, navigateTo, loadTree, activate, contextMenuAt, closeFolders, announce, endRename });

  return () => {
    // An open edit is lost, as before: nothing is asked or emitted on the way out (#481 D5).
    disposed = true;
    engines.delete(host);
    editorWatch?.disconnect();
    hideMessage();
    doc.removeEventListener('mousedown', onMessagePress, true);
    listeners.forEach(([type, fn, capture]) => host.removeEventListener(type, fn, capture ?? false));
    host.removeEventListener('touchmove', onTouchMove as EventListener);
    menuCleanup?.();
    endPress();
    unswallow?.();
    clearTimeout(searchTimer);
    unsubscribes.forEach((u) => u());
    polite.destroy();
    assertive.destroy();
  };
}

const writeUploads = (api: Api, uploads: UploadEntry[]) => {
  api.setState({ uploads });
};

const writePending = (api: Api, pending: Record<string, OperationKind>) => {
  api.setState({ pending });
};

export const fileManagerCore = defineCore<
  FileManagerInputs,
  FileManagerState,
  { view: FileManagerTemplateView },
  FileManagerEvents,
  undefined,
  undefined,
  FileManagerMethods
>({
  state: (inputs) => ({
    currentFolderId: inputs.currentFolderId ?? null,
    selectedIds: parseFileManagerSelectionMode(inputs.selectionMode) === 'none' ? [] : (inputs.selectedIds ?? []),
    viewMode: parseFileManagerViewMode(inputs.viewMode),
    uploads: inputs.uploads ?? [],
    pending: inputs.pending ?? {},
    expandedTreeIds: [],
    clipboard: null,
    searchQuery: '',
    sortColumns: inputs.sortColumns ?? [],
    iconFocusId: null,
    renameTarget: null,
    renameRefused: null,
    renameValue: null,
    renameSide: 'bottom',
    treeSize: inputs.treeSize ?? null,
    dropActive: false,
    contextMenu: null,
    touchMode: false,
    loaded: [],
    loadedFolders: [],
    foldersOpen: false,
    dragLabel: null,
    dropTargetId: null,
    announcement: '',
    alert: '',
  }),
  view: ({ inputs, state, id, hydrated, label, api }) => {
    const messages = mergeMessages(inputs.messages);
    const { nodes, lazy, count, scope, entries } = derive(inputs, state);
    const selectionMode = parseFileManagerSelectionMode(inputs.selectionMode);
    const engine = () => engineOf(api());
    const view = connectFileManager({
      id,
      hydrated,
      label,
      messages,
      nodes,
      entries,
      currentFolderId: state.currentFolderId,
      selected: new Set(state.selectedIds),
      allowOperations: inputs.allowOperations ?? true,
      allowUpload: !!inputs.allowUpload,
      viewMode: state.viewMode,
      selectionMode,
      searchPlaceholder: inputs.searchPlaceholder ?? null,
      iconResolver: inputs.iconResolver,
      clipboard: state.clipboard,
      renameTarget: state.renameTarget,
      renameRefused: state.renameRefused,
      renameValue: state.renameValue,
      renameSide: state.renameSide,
      iconFocusId: state.iconFocusId,
      pending: state.pending,
      dropActive: state.dropActive,
      contextMenu: state.contextMenu,
      treeItems: treeOf(nodes, inputs.rootFolderId ?? null, lazy, state.loadedFolders),
      locale: inputs.locale ?? null,
      timeZone: inputs.timeZone ?? null,
      columns: fileManagerColumns(messages, inputs.columns),
      searchingBelow: scope === 'all' && state.searchQuery.trim() !== '',
      itemCount: count,
      hrefFor: inputs.hrefFor ?? null,
      commands: inputs.commands ?? NO_COMMANDS,
      uploads: state.uploads,
      foldersOpen: state.foldersOpen,
      dragLabel: state.dragLabel,
      dropTargetId: state.dropTargetId,
    });
    return {
      view: {
        ...view,
        touchMode: state.touchMode,
        announcement: state.announcement,
        alertText: state.alert,
        selectionMode,
        data: entries,
        selection: { value: state.selectedIds as string[], set: (ids) => engine()?.setSelection(ids) },
        sort: { value: state.sortColumns as SortColumn[], set: (sort) => api()?.setState({ sortColumns: sort }) },
        treeExpanded: { value: state.expandedTreeIds, set: (ids) => engine()?.setExpanded(ids) },
        treeLoad: lazy ? (parentId) => engine()?.loadTree(parentId) ?? Promise.resolve([]) : null,
        // In the narrow layout's drawer, choosing a folder also closes the drawer.
        onTreeSelect: (detail) => {
          engine()?.navigateTo(detail.node.id);
          engine()?.closeFolders();
        },
        onRowDblClick: (detail) => {
          const node = detail.row as FileSystemNode;
          engine()?.activate(node);
        },
        onRowContextMenu: (detail) => {
          const ev = detail.originalEvent as MouseEvent;
          ev.preventDefault();
          engine()?.contextMenuAt(detail.rowKey, ev.clientX, ev.clientY);
        },
        treeSize: state.treeSize,
        // A drag or a divider key: the tree's px, the width the user chose last (#481 D7). A window resize writes nothing.
        onSplitterResizeEnd: (detail) => {
          const px = Math.round(detail.sizes[0] ?? NaN);
          if (Number.isFinite(px) && px !== api()?.state().treeSize) api()?.setState({ treeSize: px });
        },
      },
    };
  },
  attach: attachFileManager,
  inputsChanged: (api, prev) => {
    const inputs = api.inputs();
    const state = api.state();
    if (inputs.nodes !== prev.nodes) {
      const known = new Set((inputs.nodes ?? []).map((n) => n.id));
      const kept = state.selectedIds.filter((id) => known.has(id));
      api.setState({ loaded: [] });
      if (kept.length !== state.selectedIds.length) engineOf(api)?.setSelection(kept);
    }
    if (inputs.currentFolderId !== prev.currentFolderId && inputs.currentFolderId !== state.currentFolderId) {
      engineOf(api)?.endRename('navigate');
      api.setState({ currentFolderId: inputs.currentFolderId ?? null, selectedIds: [], renameTarget: null, renameRefused: null });
    }
    const m = parseFileManagerSelectionMode(inputs.selectionMode);
    if (inputs.selectedIds !== prev.selectedIds && inputs.selectedIds !== state.selectedIds) {
      api.setState({ selectedIds: m === 'none' ? [] : (inputs.selectedIds ?? []) });
    } else if (m === 'none' && state.selectedIds.length > 0) {
      engineOf(api)?.setSelection([]);
    }
    if (inputs.viewMode !== prev.viewMode) {
      const viewMode = parseFileManagerViewMode(inputs.viewMode);
      if (viewMode === 'icons' && state.viewMode !== 'icons') engineOf(api)?.endRename('view');
      api.setState({ viewMode });
    }
    if (inputs.treeSize !== prev.treeSize && inputs.treeSize !== state.treeSize) api.setState({ treeSize: inputs.treeSize ?? null });
    if (inputs.uploads !== prev.uploads && inputs.uploads !== state.uploads) api.setState({ uploads: inputs.uploads ?? [] });
    if (inputs.pending !== prev.pending && inputs.pending !== state.pending) api.setState({ pending: inputs.pending ?? {} });
    if (inputs.sortColumns !== prev.sortColumns && inputs.sortColumns !== state.sortColumns) api.setState({ sortColumns: inputs.sortColumns ?? [] });
  },
  methods: {
    markPending: (api, nodeId, op) => writePending(api, { ...api.state().pending, [nodeId]: op }),
    clearPending: (api, nodeId) => {
      if (!(nodeId in api.state().pending)) return;
      writePending(api, Object.fromEntries(Object.entries(api.state().pending).filter(([id]) => id !== nodeId)));
    },
    reportError: (api, message, nodeId) => api.emit('errorReported', { kind: 'operation', message, ...(nodeId === undefined ? {} : { nodeId }) }),
    reportUploadProgress: (api, uploadId, update) => {
      const uploads = api.state().uploads;
      const previous = uploads.find((u) => u.id === uploadId);
      // The user cancelled it: the consumer's late progress changes nothing.
      if (!previous || previous.status === 'cancelled') return;
      const u = update ?? {};
      const next: UploadEntry = {
        ...previous,
        ...(u.progress !== undefined ? { progress: u.progress } : {}),
        ...(u.status ? { status: u.status } : {}),
        ...(u.error !== undefined ? { error: u.error } : {}),
        ...('phase' in u ? { phase: u.phase ?? null } : {}),
      };
      writeUploads(api, uploads.map((entry) => (entry === previous ? next : entry)));
      // Outcomes only: progress ticks would drown a screen reader. A failure interrupts.
      if (previous.status === next.status) return;
      const m = mergeMessages(api.inputs().messages);
      const name = next.name || next.file.name;
      if (next.status === 'done') engineOf(api)?.announce(m.announceUploadDone(name));
      else if (next.status === 'error') engineOf(api)?.announce(m.announceUploadFailed(name), true);
    },
    clearUpload: (api, uploadId) => {
      const uploads = api.state().uploads;
      if (uploads.some((u) => u.id === uploadId)) writeUploads(api, uploads.filter((u) => u.id !== uploadId));
    },
  },
});

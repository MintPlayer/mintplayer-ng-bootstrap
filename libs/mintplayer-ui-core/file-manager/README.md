# `@mintplayer/ui-core/file-manager`

The file manager's framework-neutral core (`fileManagerCore`, `connectFileManager`) and the pure helpers
over its nodes. The fronts are generated from it: `bs-file-manager` (Angular), `BsFileManager` (React,
Vue) and `mp-file-manager` (Lit). Every front's `file-manager` entry re-exports the types and messages
below, so an app imports them from its own front.

The component renders intents and owns no data: `nodes` is the whole tree (or, with `loadChildren`, the
part loaded so far), and every change arrives as an event the consumer applies to its backend and then
to `nodes`.

## Inputs

| Input | Default | Meaning |
|-|-|-|
| `nodes` | `[]` | every node: `{ id, parentId, name, type: 'folder' \| 'file', size?, modifiedAt?, mimeType?, iconKey?, allowOperations?, meta? }` |
| `rootFolderId` | `null` | the folder shown as Home |
| `currentFolderId` | `null` | **two-way**: the open folder |
| `selectedIds` | `[]` | **two-way** |
| `viewMode` | `'list'` | **two-way**: `'list'` or `'icons'` |
| `treeSize` | `null` | **two-way**: the folder tree's width. A number is px, a string any CSS length or percentage; `null` splits evenly. It is the tree panel's `initialSize`, so the server HTML already has it, and it never takes more than leaves the list its minimum. A divider move (drag or key) writes the tree's px back as a number; a window resize writes nothing |
| `sortColumns` | `[]` | **two-way**: `[{ property, direction }]`, as the datatable's. Folders always come first |
| `uploads` | `[]` | **two-way**: the tracked uploads (below) |
| `pending` | `{}` | **two-way**: busy nodes, by id |
| `selectionMode` | `'multiple'` | `'none'`, `'single'` or `'multiple'` |
| `allowOperations` | `true` | `false`, or `{ rename, delete, newFolder, cut, copy, paste, upload }`. A node's own `allowOperations` narrows it: on a selected node for rename, delete, cut and copy; on the open folder (or the folder a drop lands on) for paste, new folder and upload |
| `allowUpload` | `false` | turns uploads on (drop and the Upload button) |
| `accept` | `null` | the files uploads take, in `<input accept>` syntax (`'.dwg,.dxf'`, `'image/*'`). A refused file fires `errorReported` with `kind: 'rejected'` and is announced |
| `uploadNameOf` | `null` | `(file) => string`: the name an upload will have (`Leuven.dwg` → `Leuven`). Clashes and the uploads panel use it |
| `nameComparison` | `'exact'` | `'case-insensitive'` compares names ignoring case but not accents, as Windows does. Paste, move, upload, rename and New folder all use it; a rename or New folder that clashes is refused and asked again |
| `namesClash` | `null` | `(incoming, existing) => boolean`, asked only about two names that are the same: whether they clash. `incoming` is `{ name, type }`. Unset, every same-name pair clashes, as on Windows. `(a, b) => a.type === 'folder' && b.type === 'folder'` keeps folder names unique and lets file names repeat: a pair that does not clash is no refusal and no `conflictResolver` question |
| `columns` | `null` | the list's columns (below); unset: name, size, modified, type |
| `searchScope` | `'folder'` | `'all'` searches the open folder and everything below it, with a Location column. Opening a folder hit keeps the query |
| `locale` | `null` (`'en'`) | dates and numbers. See "Server rendering" |
| `timeZone` | `null` (the runtime's) | the zone dates print in |
| `hrefFor` | `null` | `(node) => string \| null`: a file becomes a link. A click still selects, a double click still opens (`nodeOpen`); a middle click follows it |
| `commands` | `[]` | your own commands (below) |
| `iconResolver` | `null` | `(key, node?) => svg \| undefined`. Nodes ask `node.iconKey` (else `folder` / `file`); the toolbar and menu ask `command:<key>` (`command:newFolder`, `command:upload`, …, `command:folders`); the view toggles ask `view:list` / `view:icons`; a custom command asks its `iconKey`. `undefined` keeps the built-in |
| `messages` | `null` | partial `FileManagerMessages`: every visible string and accessible name. `deleteConfirm(nodes)` receives the nodes |
| `dialogResolver` | `null` | replaces `window.confirm` / `window.prompt`. Requests carry an `intent`: `'delete'` with `nodeIds`, `'new-folder'`, or `'rename'` with `nodeId` (the icons view renames through the prompt). A prompt asked again after a refused name carries `error`, the reason, to show beside the field |
| `renameOnLeave` | `null` | `(context) => 'commit' | 'keep' | 'give-up'`: what happens to a rename that ends without Enter or Escape (below) |
| `conflictResolver` | `null` | asked once per same-name clash on paste, move and upload; unset, the incoming entry replaces |
| `loadChildren` | `null` | `(parentId) => Promise<FileSystemNode[]>`: a lazy tree |
| `searchPlaceholder` | `null` | the search box's placeholder |

## Events

`navigate`, `nodeOpen`, `selectionChanged`, `childrenLoaded`, and:

- `operation`: `rename`, `delete`, `new-folder` or `paste` (`mode: 'cut' | 'copy'`). A drag to move is a
  `cut` paste; the clipboard is untouched.
- `uploadRequest`: `{ files, targetFolderId, uploads, conflictResolutions }`, after `accept` and the
  conflict questions. A file dropped on a folder row, card or tree item goes to that folder.
- `uploadCancel`: `{ id, upload }`. The entry is already `cancelled`: abort its request.
- `command`: `{ key, nodes, folderId }`, for one of `commands`.
- `errorReported`: `{ kind: 'operation', message, nodeId? }` from `reportError()`,
  `{ kind: 'rejected', fileName, message }` from `accept`, or `{ kind: 'name-taken', nodeId, name, message }`
  when a rename ends on a name that is already taken (below).

Angular, Vue and Lit also have the methods `markPending`, `clearPending`, `reportError`,
`reportUploadProgress(id, { progress?, status?, error?, phase? })` and `clearUpload`. React reaches no
component method: write the two-way `uploads` and `pending` instead, which every front supports.

## Columns

```ts
const columns: FileManagerColumn[] = [
  'name',                                 // always first
  { name: 'kind', label: 'Kind' },        // node.meta.kind
  { name: 'entities', label: 'Entities' }, // a number: sorts numerically, prints in the locale
  { name: 'owner', label: 'Owner', value: (n) => n.meta?.['owner'] as string, format: (n) => '…' },
  'size',                                 // a folder's size is its item count
  'modifiedAt',
];
```

The built-ins are `'name'`, `'size'`, `'modifiedAt'`, `'type'` and `'location'`. A column object reads
`value(node)`, else `node.meta[name]`; its text is `format(node, locale)`, else a number through
`Intl.NumberFormat(locale)` and nothing as `—`. A column object named like a built-in replaces it but keeps
the built-in's text and sort unless it brings its own. The `cellTemplate` slot renders the cells of the
column objects with `{ node, column, text }` (`node` is Angular's `$implicit`):

```html
<ng-template bsFileManagerCellTemplate let-node let-column="column" let-text="text">…</ng-template>
```

## Commands

```ts
const commands: FileManagerCustomCommand[] = [
  { key: 'export-dxf', label: 'Export DXF', iconKey: 'export', placement: 'both', enabled: (sel) => sel.length > 0 },
];
```

`placement` is `'menu'` (default), `'toolbar'` or `'both'`; `enabled(selection, context)` unset means always.
`context` is the open folder: `{ folderId, folder, allows(op) }`. `allows('upload')` resolves that folder's own
flag against `allowOperations`, as the built-in commands do, so a read-only folder can disable your command
too. It does not read `allowUpload`, which you turn off when your command replaces the built-in Upload:

```ts
{ key: 'upload-here', label: 'Upload here', placement: 'toolbar', enabled: (sel, context) => context.allows('upload') }
```

Your commands come first in the context menu, above a separator. Choosing one fires `command`.

## Renaming

In the list, F2 (or Rename) opens an editor in the row. Enter commits, Escape abandons, and focus returns
to the row either way. A name that is already taken (`nameComparison`, `namesClash`) is refused on Enter: the
editor stays, and a message under it, which the editor names in `aria-describedby` and `aria-errormessage`,
says why. Screen readers speak it as the editor's description, so it is not announced as well. The
message clears on the next keystroke. The icons view renames through the prompt (`dialogResolver`, intent
`'rename'`), which asks again with `error` after a refusal, as New folder does.

An edit can also end without Enter or Escape. `renameOnLeave` decides what happens then, and is asked for
a valid name too. Its context is `{ node, name, refusal: 'name-taken' | null, cause }`:

| `cause` | When | `'keep'` honoured |
|-|-|-|
| `'blur'` | focus moved elsewhere on the page | yes: the editor and its message stay |
| `'window'` | the window or tab lost focus | yes |
| `'navigate'` | another folder opened | no |
| `'view'` | the icons view was chosen | no |
| `'rename'` | another item's rename started | no |
| `'scroll'` | the row scrolled out of the list's window | no |

- **`'commit'`** renames, unless the name is refused: then it gives up.
- **`'give-up'`** closes the editor. A refused name is reported as `errorReported` `kind: 'name-taken'` and
  announced.
- **Unset, or `'keep'` where the table says no:** a valid name commits, a refused one gives up.
- **It must be synchronous and cheap.** It runs on scroll and navigation, and the editor can be gone before a
  Promise settles. It is never asked when the component is destroyed.

```ts
// Keep a refused name open while the user only clicked away or switched windows.
const renameOnLeave: FileManagerRenameOnLeave = ({ refusal, cause }) =>
  refusal !== null && (cause === 'blur' || cause === 'window') ? 'keep' : 'commit';
```

## Uploads

Each upload is an `UploadEntry`: `{ id, file, name, targetFolderId, progress, status, error?, phase? }`,
`status` being `pending`, `uploading`, `done`, `error` or `cancelled`. The component's **Uploads** panel
(a region under the list, a native `<details open>` with a count) shows each with a progress bar named
after it, a Cancel button while it runs and a Dismiss button once it ends, and Dismiss finished. A
`phase` (a server-side step such as "Converting…") is shown as the status, with a bar of unknown
progress.

## Narrow layout

Below **36rem of the component's own width** (a container query, not the viewport), the tree leaves the
splitter and a **Folders** button beside the breadcrumb opens it as a drawer (a native popover: light dismiss,
Escape, focus back on the button). Choosing a folder closes it.

**Give the file manager a width.** It is a size container (`container-type: inline-size`), and a size
container has no intrinsic inline size: in a shrink-to-fit context (an un-flexed flex item, a float,
`width: fit-content`) it collapses to 0 px. It fills its parent's width by default; give the parent one.

## Keyboard and pointer

- The list is the datatable's keymap; the icon view roves with the arrows, Home and End.
- Enter opens. Opening a folder moves focus into it: to its first row or card, or to the content pane (a
  region named after the folder) when it is empty, so Ctrl+V pastes there at once. Alt+↑ goes up a folder
  and focuses the folder it came out of.
- F2 renames, Delete deletes, Ctrl+X / C / V cut, copy and paste, Ctrl+Shift+N makes a
  folder, Shift+F10 or the ContextMenu key opens the menu.
- **Drag to move:** drag a row or card onto a folder row or card, a tree item or a crumb. Escape cancels.
  On touch, the drag starts after a 600 ms hold, which also opens the context menu if the finger stays
  put. The keyboard equivalent is Cut, open the folder, Paste.
- **Drop files** from the OS onto the list (the open folder) or onto a folder to upload into it.
- Paste is refused into a folder that is itself on the clipboard (cut or copied), or below one.

## Server rendering

Dates and numbers are formatted during render. Without `locale` the component prints `en`; without
`timeZone` it prints in the runtime's zone, which on a server is the server's. **With SSR, bind the
viewer's `locale` and `timeZone` on the server too** (from the request: `Accept-Language`, a cookie, a
header your client sends), or the server's HTML and the hydrated page print different times. A date-only
`modifiedAt` (`2026-12-08`) is a calendar date and prints the same everywhere.

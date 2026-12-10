# PRD — File manager: fixes and additions for folder-organised libraries (#479)

Issue: [#479](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/479) · Plan:
[file-manager-libraries-479-plan.md](./file-manager-libraries-479-plan.md) · Spikes:
`docs/prd/spikes/issue-479/` · Status: **Accepted (M0), 2026-12-10; spikes run.**
- Three read-only investigations read `master` 3dcdf7923. They ran nothing in a browser.
- The specs are written before the code (plan M1). They are red until the milestone that implements them.
- Six spikes (S1–S6) ran on 2026-12-10, in Chromium, Firefox and WebKit, on the ng demo and on static
  pages. Each has a note in the spike folder. Their results are folded into D4, D6, D8, D10, D12, D15
  and §6, and the specs that follow from them are written.
- The owner answered Q1–Q8 on 2026-12-10 (§8). Q4 and Q7 changed the proposal, and Q3 and Q8 add to the
  issue's scope. Their specs are written and red.

Companion change in MintPlayer.Spark: Mercator moves `/query/my-drawings` onto `<bs-file-manager>`
(MintPlayer.Spark#819) after the release.

## 1. The problem

Mercator lists a user's drawings. Users will sort them into folders, and a Pythagoras `.lib` upload,
which makes one drawing per symbol group, lands in one folder. The issue lists 18 items: 5 wrong, 13
missing. This PRD covers all 18 as one design.

Mercator's scale:
- at most 100 drawings and a few hundred folders per user, so `nodes` is passed whole (no `loadChildren`);
- each drawing has a kind, a CRS, a linework mode, an entity count and a modified date;
- one folder is read-only (a shared starter drawing lives in it);
- it is used on phones, and its E2E runs at desktop, tablet and phone sizes.

## 2. What the code does today

All paths are under `libs/mintplayer-ui-core/file-manager/src/` unless they say otherwise.

### 2.1 The five bugs, confirmed

| # | Where | What happens |
|---|---|---|
| 1 | `file-manager.core.ts:327-336` | `paste()` emits into `currentFolderId` with no ancestry check. Cut a folder, open it, Paste: the consumer is asked for a cycle. Copy has the same hole. |
| 2 | `file-manager.ts:512-536` | `fileManagerCommands` checks rename, delete, cut and copy on the selected nodes, but `paste` and `newFolder` only on the component-wide flag. A folder's own `allowOperations` cannot refuse them. Upload has no per-folder flag at all. |
| 3 | `file-manager.ts:306-323` | Folders come first only when no sort column tells two nodes apart. Sorted by Modified or Size, folders and files interleave. The existing spec encodes the bug (`file-manager.spec.ts:36`). |
| 4 | `file-manager.ts:325-339` | `formatDate` calls `toLocaleDateString()` and `formatSize` uses `toFixed`: the runtime's locale, not the app's, and no time. |
| 5 | `file-manager.core.ts:311-325`, `:341-363` | Clashes compare `n.name === file.name` (upload) and `n.name === src.name` (paste): exact and with the extension. |

### 2.2 Findings the issue did not have

- **The datatable has no per-row `hrefFor`.** Its `hrefFor(state)` builds the sort-header and pager links
  from `{ page, perPage, sortColumns }` (`datatable/src/datatable.ts:59-65`). The file manager renders its
  name cell itself (`templates/file-manager.view.vue:70-77`), so item 15 renders its own `<a>` there and
  passes nothing to the datatable.
- **No D10 template forwards a consumer slot into a composed child yet.** The file manager's `#cell` is the
  only `<template #>` in any view. The compiler emits slot content through the ordinary children path in
  every front (`mintplayer-component-compiler/src/emit-angular.mjs:213-236`, `emit-react.mjs:262`,
  `emit-lit.mjs:241`), so a `<slot>` inside `#cell` should compile, but nothing tests it (S2).
- **No D10 group composes an overlay.** The offcanvas renders into a body host (`offcanvas/src/offcanvas.core.ts:81-132`)
  and no group nests it. The closest precedent is the scheduler's native `popover="auto"`
  (`scheduler/src/templates/sched-editor.view.vue:1-12`, shown from the core at `scheduler.core.ts:683,695`).
  Item 8 needs a spike (S1).
- **`DragGesture` exists and nobody uses it.** `drag/src/drag.ts` turns pointer events into a drag (threshold,
  touch hold). It has no drop-target hit testing: the query builder hit-tests with `elementsFromPoint` on its
  own (`query-builder/src/drag/drag-controller.ts`). The treeview stamps `data-node-id` on its items
  (`treeview/src/treeview.ts:158`), so a delegated hit test can find tree folders.
- **Dates shift by a day west of UTC, and differ between server and client.** `new Date('2026-05-04')` is
  UTC midnight, so `toLocaleDateString()` shows 3 May in New York. The runtime's default locale and zone
  also differ between the SSR server and the browser.
- **Rename and New folder check no clash at all** (`file-manager.core.ts:264-292`). Not in the issue; see Q3.
- **A progress bar exists** (`progress-bar/src/progress-bar.component.ts`): the uploads panel can compose it.
- **Container queries have a precedent**: the phone input (`phone-input/src/styles/phone-input.scoped.scss:20`,
  `:117`), CSS only. `docs/issue_329_PRD.md:349-353` warns against measuring the component's own width with
  a ResizeObserver: it caused a feedback loop.
- **Drag to move was deferred in #329** "because HTML5 dnd quirks make this non-trivial"
  (`docs/issue_329_PRD.md:52`, Q4 `:530`). D12 uses pointer events, not HTML5 dnd.
- **Tests.** The pure helpers and the core have vitest specs; the Lit front has `mp-file-manager.spec.ts`.
  No Angular, React or Vue file-manager spec exists. The only e2e is three smoke tests in the ng demo. The
  React and Vue demos pass a static `nodes` and handle no operation. No e2e project has a phone viewport;
  specs resize inside the test.

## 3. Goals and non-goals

Goals:
- the five bugs fixed, each with a regression spec;
- everything Mercator's first version needs (items 6–8), the upload flow (9–11), and items 12–18;
- the three demos render the same "Drawing library" fixture, and one shared e2e suite runs on all three.

Non-goals:
- a folder-only picker mode: `bs-treeview` already serves as Mercator's folder picker;
- touch drag (D12, Q4);
- server-side search: item 17 searches the loaded nodes only.

## 4. Decisions

### D1. Paste never goes into a source (item 1)
- A new pure helper `insideSources(nodes, sourceIds, folderId)` is true when `folderId` is a source or lies
  below one. `null` (the root) is never inside.
- `fileManagerCommands` disables Paste when the target is inside the clipboard's sources, for cut **and**
  copy (Explorer refuses both).
- `paste()` checks the same, so Ctrl+V and the menu cannot get round it. A refused Ctrl+V announces
  `messages.cannotPasteIntoSource` assertively: a shortcut that silently does nothing loses a screen-reader
  user.
- D12's drops use the same check.

### D2. The target folder's own flags count (item 2)
- `OperationFlags` gains `upload`.
- The current folder's node (none at the root) is the target of `paste`, `newFolder` and `upload`.
  `fileManagerCommands` and the core check `opEnabled(allow, op, targetFolder)` for them.
- `offered` stays component-wide (the button is shown), `enabled` follows the folder (the button is disabled).
- An OS drop into a folder that refuses `upload` is not accepted: `dragenter` does not call
  `preventDefault`, so the drop zone never shows and the browser shows "no drop".
- `allowUpload` still turns uploads on; `allowOperations.upload` (component-wide or per folder) refuses them.
- `fileManagerCommands` takes a context object instead of a bare `hasClipboard`:
  `fileManagerCommands(allow, selection, { nodes, folderId, clipboard, allowUpload })`. It returns `upload` too.

### D3. Folders first under every sort (item 3)
- Folders always come first. Each group sorts by the sort column; a tie falls back to the name.
- Names compare with `Intl.Collator(locale, { numeric: true, sensitivity: 'base' })`: `file2` before `file10`,
  as Explorer and Finder do.
- A folder's Size sort key is its item count (D18).
- No option (Q1).

### D4. Dates and sizes in the app's language (item 4)
- New input `locale: string | null` (BCP 47). `null` formats as `en`, like the default messages, so the
  server and the browser agree (Q6).
- New input `timeZone: string | null` (IANA). `null` is the runtime's zone. No fixed default is right for
  date-time values, so the README says: with SSR, pass the same `locale` and `timeZone` to the server and
  the client. S4 measured what happens otherwise:
  - React discards the server render ("Hydration failed …") and regenerates the component;
  - Vue logs a mismatch error in production and patches the text;
  - Angular patches silently, so the date visibly changes after load.
- `formatDate(node, { locale, timeZone })` formats with
  `Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone })`.
- A value without a time (`2026-05-04`) formats as a date only, in UTC, so it never shifts a day.
- `formatSize(node, { locale, itemCount, messages })` formats the number with `Intl.NumberFormat(locale)`:
  one decimal for kB and MB, two for GB (`2,0 kB` in Dutch).

### D5. Name clashes by display name and comparison (item 5)
- New input `uploadNameOf: ((file: File) => string) | null`. `null` keeps `file.name`. The result is the
  clash key, the resolver's `incomingName` and the new `UploadEntry.name`.
- New input `nameComparison: 'exact' | 'case-insensitive'` (default `'exact'`). Case-insensitive compares with
  `localeCompare(…, { sensitivity: 'accent' })`: `gent` equals `Gent`, `Gént` does not, as on Windows.
- A pure helper `sameName(a, b, comparison, locale?)` is the one comparison. Upload, paste, rename and New
  folder use it.
- **New input `namesClash: ((incoming, existing) => boolean) | null`** (added after the PR #480 review, owner's
  option (b)). Asked only for a pair with the same name, it decides whether that pair clashes; `incoming` is
  `{ name, type }`. Unset, every same-name pair clashes, as on Windows. A consumer whose files may share a name
  (Mercator's drawings) passes `(a, b) => a.type === 'folder' && b.type === 'folder'`. A pair that does not
  clash is no refusal for rename and New folder, and no `conflictResolver` question for paste, move and upload.
  `isNameClash(incoming, existing, { comparison, locale, predicate })` is the pure helper.
- **Rename and New folder refuse a sibling's name (Q3)** when the two clash. The refusal is announced assertively
  (`messages.nameTaken(name)`).
  - Rename: the inline editor stays open. The node's own name in another case is a rename, not a clash.
  - New folder: the prompt is asked again with the refused name as its default.

### D6. The list view's columns (item 6)
- New input `columns: readonly FileManagerColumn[] | null`. `null` shows today's four.
- `FileManagerColumn` is a built-in name (`'name' | 'size' | 'modifiedAt' | 'type' | 'location'`) or a column object:
  ```ts
  interface FileManagerColumnDef {
    name: string;
    label: string;
    /** The cell's value; unset, `node.meta?.[name]`. Numbers sort numerically. */
    value?: (node: FileSystemNode) => string | number | null | undefined;
    /** The cell's text; unset, numbers through Intl.NumberFormat(locale), null as '—'. */
    format?: (node: FileSystemNode, locale: string) => string;
    sortable?: boolean; // default true
    cellClass?: string;
  }
  ```
- The list's order is the array's order. `name` always shows: when missing it is put first. An object with a
  built-in's name replaces that built-in (a relative "Modified", say).
- Sorting by a column object sorts by its `value`.
- **A scoped slot `cellTemplate`** (`{ node, column, text }`) renders the cells of the column objects, so a
  consumer can draw a badge for the kind. Built-in columns keep their own cells, and the name cell is never
  replaced (icon, link and rename editor live there).
- S2: the compiler forwards the slot into the datatable's `#cell` as it is, in all four fronts; it ran in
  Lit and React and followed a re-sort. `node` comes first, so it is Angular's `$implicit`
  (`*bsFileManagerCellTemplate="let node; let text = text"`). The template's guard reads data, not a
  function: each row carries a record of which of its columns are custom.
- `fileManagerColumns(messages, columns?)` keeps one array per `(messages, columns)` pair: a new array makes
  the datatable forget its column widths.

### D7. A two-way sort (item 7)
- New model input `sortColumns: SortColumn[]` (default `[]`). It seeds the core's sort, the datatable's
  header writes it back, and a new value from the consumer replaces the core's.
- Angular `[(sortColumns)]`, Vue `v-model:sortColumns`, React `onSortColumnsChange`, Lit `sortcolumnschange`.

### D8. A narrow-screen layout (item 8)
- Below `36rem`, by container query on the root (`container-type: inline-size`), the tree's splitter pane
  is collapsed and the divider hidden. The breadcrumb, toolbar and list fill the width.
- A **Folders** button (`data-fm-folders`, `aria-expanded`, `aria-controls` on the tree pane's id) appears in
  the breadcrumb bar. It opens the tree as a drawer over the content.
- Opening the drawer moves focus to the tree's tab stop. In the drawer: choosing a folder navigates and
  closes it; Escape and an outside click close it; focus returns to the Folders button. (Without the move
  in, WebKit, which does not focus a clicked button, had focus nowhere after an Escape: found by the M11
  e2e.)
- Above the width the Folders button is `display: none` (out of the accessibility tree too).
- **The drawer is the tree pane itself (S1, option a):** the pane always carries `popover="auto"`. It worked
  in three engines with one treeview, so no second copy of its state, and no nested overlay group.
  - Above the breakpoint, author CSS puts the closed popover back in flow:
    `.tree-pane[popover]:not(:popover-open)` gets `display: block; position: static` and the UA box
    reset.
  - The drawer look keys on `:popover-open`, outside the query, so a drawer left open while the host
    widens stays a drawer until dismissed.
  - Below the breakpoint, the tree's splitter pane is collapsed to 0, **not** `display: none`: an
    ancestor with `display: none` hides an open popover too. The content pane's measured inline width is
    overridden (`width: auto !important; flex: 1 1 0 !important; min-width: 0`), because the splitter's
    engine does not refit when a pane is hidden.
  - The core opens and closes the drawer itself (`showPopover` / `hidePopover`); the button has no
    `popovertarget`. It follows the native closes (Escape, light dismiss) through the pane's `toggle`
    event.
  - On close, if focus was in the drawer, the core moves it to the Folders button: WebKit restores focus
    to nothing.
  - (b) a second treeview and (c) `mp-offcanvas` were not built: (a) passed every check.
- Not yet seen on a real phone (the owner's check, plan S1): open, choose, the back gesture, a long press
  on a row, and scrolling a long list.
- Warning carried from CLAUDE.md: a host with `container-type: inline-size` has zero intrinsic inline size,
  so the file manager collapses in a shrink-to-fit context. The demos and Mercator give it a width; the
  README must say so.

### D9. `accept` (item 9)
- New input `accept: string | null`, in the syntax of `<input accept>`: extensions (case-insensitive),
  MIME types, `type/*`.
- The picker sets `input.accept`. Drops are filtered by the pure helper `acceptsFile(accept, file)`.
- Each refused file fires `errorReported` with `{ kind: 'rejected', fileName, message }`, and
  `messages.rejectedFile(name)` is announced assertively. The accepted files still upload.

### D10. Upload progress and cancel (item 10)
- The component renders an **Uploads** region (`role="region"`, `messages.uploads`) at the bottom of the
  content pane while `uploads` is not empty. One entry per upload: name (`UploadEntry.name`), a progress bar
  (the progress-bar group, S5), the status text and the optional `phase` ("Converting…").
- **Cancel** (`data-fm-upload-cancel`, named `messages.cancelUpload(name)`) on a pending or uploading entry
  emits `uploadCancel { id, upload }`, sets the entry's status to the new `'cancelled'` and announces it.
  Later progress for a cancelled entry is ignored. The consumer aborts its request.
- **Dismiss** (`data-fm-upload-dismiss`) on a finished, failed or cancelled entry removes it (the `uploads`
  model writes back).
- `reportUploadProgress(uploadId, update)` takes `{ progress?, status?, error?, phase? }` instead of three
  positional arguments (a breaking change; flagged in Q5).
- Progress ticks are not announced; outcomes are (as today).
- **Bounded (S5):** the panel takes at most `min(40%, 14rem)` of the content pane and scrolls itself. A 480px
  pane keeps 279px for the list at any number of uploads. Each bar is the progress-bar group, named by
  the file. During a `phase` the bar is indeterminate and the phase is the status text.
- **Decided (Q8):** every entry's button is a tab stop, so a drop of 20 files adds 20 stops. So:
  - A header line as a native `<details open>` summary (`messages.uploadsSummary(finished, total)`,
    "3 of 20 finished") lets the user fold the panel.
  - One **Dismiss finished** button (`data-fm-uploads-dismiss-all`, `messages.dismissFinished`) clears every
    done, failed and cancelled entry. It is disabled while none is finished.
  - No automatic collapse: it would move the buttons a keyboard user is about to reach.

### D11. Drop onto a folder (item 11)
- An OS drop on a folder row, a folder card or a tree item uploads into that folder. A drop anywhere else in
  the content uploads into the current folder.
- While files are dragged over a folder, it is marked `data-drop-target="true"`. On tree items, which the
  treeview renders, the core sets the attribute itself: a transient drag mark, never in server HTML.
- The target folder's `upload` flag (D2) and `accept` (D9) apply.
- The tree pane joins `[data-fm-content]` for drops only.

### D12. Drag to move (item 12)
- A mouse or pen drag (`DragGesture`, 4 px threshold) of a row or card moves the selection (or only that
  node, when it is not selected) onto a folder row, a folder card, a tree item or a breadcrumb crumb.
- The drop emits the same `operation` as a paste: `{ kind: 'paste', mode: 'cut', sourceIds, targetFolderId,
  conflicts }`, after the same clash questions. The clipboard is untouched.
- Refused, with no event: a target inside the sources (D1), a folder that refuses `paste` (D2), sources that
  refuse `cut`, and the folder the sources are already in.
- During the drag: a ghost with the name (one node) or `messages.itemCount(n)` follows the pointer, the
  target under it is marked `data-drop-target`, Escape cancels.
- What S3 measured, and what the core therefore does:
  - **Hit test:** `elementFromPoint` plus `closest('tbody tr[data-row-key], [role=treeitem][data-node-id],
    [data-fm-navigate], .icon-card')`. This resolved rows, tree items and crumbs in three engines.
  - **Ghost:** a `popover="manual"` element in the template (`view.dragGhost`), so no clipping or stacking
    ancestor can cut it. It is `pointer-events: none`, or it would be the hit.
  - **Text selection:** a row drag selects text in Chromium and WebKit. The group's sheet gives the
    list's rows and the cards `user-select: none`, and `user-select: text` back to the rename input.
    `preventDefault` on `pointerdown` would also stop focus following a click, which breaks the
    datatable's keymap.
  - **The closing click:** a drag that ends where it started still clicks there, in all engines. The core
    swallows the one click that follows a drag.
  - **Auto-scroll:** within 2rem of the top or bottom edge of the scroller under the pointer
    (`.content-body`, `.tree-pane`), a rAF loop scrolls it.
  - **No conflict** with column resize (its handles are in `thead`) or with OS file drops (HTML5 events,
    never `pointerdown`).
- **Touch: drag after a hold (Q4).** A 600ms press opens the context menu, as today. If the finger then moves
  past the threshold, the menu closes and the drag starts, as in iOS Files. If it lifts without moving,
  the menu stays. A touch that moves before the hold is a scroll and starts nothing.
  - The long press moves from touch events (#329) onto the same pointer gesture as the drag, through
    `DragGesture`'s `holdMs`.
  - Once the hold has fired, the browser must not pan when the finger moves. `touch-action` cannot change
    mid-gesture, so a non-passive `touchmove` listener calls `preventDefault` while a hold or drag is live.
    No core does this yet: the real-phone check (plan S1) covers it.
- **Keyboard:** Cut and Paste are the equivalent (CLAUDE.md: every pointer gesture has one). The demo's
  keymap says so.

### D13. Command icons (item 13)
- Every toolbar and menu command asks `iconResolver('command:<key>')` (`command:newFolder`, `command:upload`,
  …); the view toggles ask `view:list` and `view:icons`; the Folders button `command:folders`.
- The resolver's SVG replaces the emoji. Undefined keeps the emoji (toolbar) or no icon (menu).
- `FileManagerAction` and `FileManagerMenuItem` gain `icon: string | null` beside `glyph`.

### D14. The consumer's commands (item 14)
- New input `commands: readonly FileManagerCustomCommand[]` (default `[]`):
  ```ts
  interface FileManagerCustomCommand {
    key: string;
    label: string;
    iconKey?: string; // through iconResolver
    enabled?: (selection: readonly FileSystemNode[]) => boolean; // default: always
    placement?: 'menu' | 'toolbar' | 'both'; // default 'menu'
  }
  ```
- They render as `data-fm-custom="<key>"` buttons: on the toolbar after the built-ins, in the menu first,
  above a separator (Q2).
- Clicking one emits `command { key, nodes, folderId }` with the selected nodes.
- The Lit front's `command` event shares its name with the HTML invoker-commands event, which fires only on
  a `commandfor` target. The host is never one, so the name stays; Angular, React and Vue outputs are not DOM
  events at all.

### D15. Files as links (item 15)
- New input `hrefFor: ((node: FileSystemNode) => string | null | undefined) | null`.
- The list's name cell renders the name in `<a href>` (`row.nameLink`). The icon card becomes
  `<a role="option" href>` instead of `<button role="option">` (ARIA in HTML allows `option` on `a[href]`).
- Both links carry `draggable="false"`: a link's native drag (HTML5 dnd) would cancel D12's pointer drag.
- Left click selects as today and is `preventDefault`ed; double click and Enter emit `nodeOpen` as today.
  Middle click (`auxclick`) is left to the browser, so it opens a new tab. Ctrl/⌘+click keeps toggling the
  selection (Explorer's rule wins). "Open in a new tab" in the menu is a D14 command.
- S6 confirmed all of this in three engines. Enter's keydown `preventDefault` keeps the link itself from
  firing, and Chromium exposes a linked card as `option`. Two additions:
  - **The name link is `tabindex="-1"`.** Otherwise every row adds a tab stop and the grid loses its single
    one.
  - **The datatable gives focus back to the row** after a click lands focus on an element inside it that
    is no tab stop. The row's keymap runs only while the row has focus, and a clicked link takes focus
    in Chromium and Firefox, so the arrow keys went dead. This is a datatable change, good for any
    link in a cell, and keeps the file manager out of the datatable's DOM.
- Not yet heard with NVDA or VoiceOver (the owner's check).

### D16. The nodes in the delete confirmation (item 16)
- `messages.deleteConfirm(nodes: readonly FileSystemNode[])` replaces `deleteConfirm(count)` (breaking).
  The default names one node (`Delete "Gent"?`) and counts several.
- The dialog request gains `intent` and the ids:
  `{ kind: 'confirm'; intent: 'delete'; message; nodeIds }` and `{ kind: 'prompt'; intent: 'new-folder'; label; defaultValue }`.

### D17. Search across folders (item 17)
- New input `searchScope: 'folder' | 'all'` (default `'folder'`).
- With `'all'` and a non-empty query, the list holds every loaded node **in the open folder and below it**
  that matches, with a **Location** column (the parent's path from the root, `Projects › Gent`). At the root
  that is every node. With an empty query it is the current folder, as today.
- **Opening a folder hit keeps the query (Q7).** The results then narrow to that folder's subtree (the folder
  itself is not below itself). A crumb or the tree widens them again, and clearing the box shows the
  folder's contents. This is why `'all'` searches below the open folder: with a global search, keeping the
  query would make opening a hit change nothing but the breadcrumb.

### D18. A folder's item count (item 18)
- The Size column shows a folder's direct children (`messages.itemCount(n)`: "1 item", "3 items").
- A lazy folder whose children are not loaded shows `—`.

### D19. Accessibility
- Folders button: a real `<button>` with `aria-expanded` and `aria-controls`, from the core's bag, so the
  server HTML tells the truth (closed).
- Uploads region: each progress bar is named by its file; Cancel and Dismiss are named with the file.
- Links in the list and on cards keep their row or option role; the name is the visible name.
- Every refused action that a keyboard user can trigger is announced (D1, D9).
- Drag to move has a keyboard equivalent (Cut, Paste). The narrow layout's drawer returns focus.

### D20. Styling
- Within the per-component invariants: the uploads panel composes the progress-bar group, which installs
  its own Bootstrap part; the file manager's manifest adds no partial for it.
- The narrow layout and the drawer are in `file-manager.scoped.scss`, by container query on the root.
- The drop-target mark on tree items is styled by anchoring on the file manager's scope
  (`/*! @mps-global */`), never by stamping the treeview's scope.

## 5. API summary

| | Added | Changed |
|---|---|---|
| Inputs | `locale`, `timeZone`, `columns`, `sortColumns` (model), `nameComparison`, `namesClash`, `uploadNameOf`, `accept`, `commands`, `hrefFor`, `searchScope` | — |
| Slots | `cellTemplate { node, column, text }` | — |
| Outputs | `command`, `uploadCancel` | `errorReported` gains `kind: 'rejected'` with `fileName` |
| Methods | — | `reportUploadProgress(id, update)` (Q5) |
| Types | `FileManagerColumn`, `FileManagerColumnDef`, `FileManagerCustomCommand`, `UploadUpdate` | `OperationFlags.upload`; `UploadEntry.name`, `.phase`, status `'cancelled'`; dialog requests gain `intent` (+ `nodeIds`) |
| Datatable | — | A click that lands focus on a non-tab-stop inside a row gives focus back to the row (S6) |
| Helpers | `insideSources`, `sameName`, `acceptsFile` | `fileManagerCommands(allow, selection, context)`; `formatDate(node, options)`; `formatSize(node, options)`; `folderEntries(…, options)`; `fileManagerColumns(messages, columns?)` |
| Messages | `cannotPasteIntoSource`, `nameTaken(name)`, `folders`, `uploads`, `uploadsSummary(finished, total)`, `dismissFinished`, `cancelUpload(name)`, `dismissUpload(name)`, `uploadPending`, `uploadUploading`, `uploadDone`, `uploadFailed`, `uploadCancelled`, `announceUploadCancelled(name)`, `rejectedFile(name)`, `itemCount(n)`, `location` | `deleteConfirm(nodes)` |

The default English texts the specs assert on: `folders` "Folders", `uploads` "Uploads",
`cancelUpload(n)` "Cancel upload of n", `dismissUpload(n)` "Dismiss n", `uploadCancelled` "Cancelled",
`itemCount(n)` "1 item" / "n items", `location` "Location", `deleteConfirm` `Delete "Gent"?` for one node and
"Delete 2 items?" for more. `uploadPending`, `uploadUploading`, `uploadDone`, `uploadFailed`,
`announceUploadCancelled`, `rejectedFile` and `cannotPasteIntoSource` are asserted by key only.

## 6. No-JS

- Tier 2, as today. The server renders the list, the tree and the Folders button closed and disabled.
- At narrow widths without JS the tree is hidden and the Folders button is disabled. S1 found that a
  `popovertarget` would open the drawer with no script, but its tree items cannot navigate without
  script, so it would be a dead end. The button stays disabled until live, like the toolbar. The
  breadcrumb is disabled too, so the user sees the root folder only: today's no-JS view, minus the tree.
- Above the breakpoint the layout is pure CSS, so the no-JS wide view is unchanged.
- Links (D15) work with no JS: a file can be opened from the server HTML.

## 7. Demos

All three demo pages (`/enterprise/file-manager`) gain a **Drawing library** section: a `<bs-file-manager>`
named "Drawing library", on the same fixture and inputs in every front. The shared e2e suite
(`tools/e2e-shared/file-manager-suites.ts`) depends on exactly this.

The fixture (id, name, `modifiedAt`, `meta`):

| id | name | parent | modifiedAt | kind / crs / entities |
|---|---|---|---|---|
| `projects` | Projects | root | 2026-12-08T14:05:00Z | |
| `gent` | Gent | projects | 2026-12-08T14:05:00Z | |
| `gent-archive` | Archive | gent | 2026-02-01T08:00:00Z | |
| `shared` | Shared | root | 2026-01-15T10:00:00Z | read-only: no rename, delete, cut, paste, newFolder, upload |
| `imports` | Imports | root | 2026-06-01T08:00:00Z | |
| `antwerpen` | Antwerpen | root | 2026-12-01T09:30:00Z | Drawing / EPSG:31370 / 1200 |
| `brugge` | Brugge | root | 2026-11-20T16:45:00Z | Style drawing / EPSG:3857 / 80 |
| `gent-centrum` | Gent centrum | gent | 2026-12-08T14:05:00Z | Drawing / EPSG:31370 / 5400 |
| `gent-noord` | Gent noord | gent | 2026-10-02T08:00:00Z | Drawing / EPSG:31370 / 950 |
| `starter` | Starter drawing | shared | 2026-01-15T10:00:00Z | Drawing / EPSG:3857 / 40; no rename, delete, cut |

The inputs:
- `aria-label="Drawing library"`, a height of 480 px, `viewMode` list, `allowUpload`.
- `columns`: `name`, Kind, CRS, Entities, `size`, `modifiedAt`; a `cellTemplate` that draws the kind as a
  `.badge`.
- `[(sortColumns)]` starting at `modifiedAt` descending, echoed in `<p data-testid="library-sort">` as
  `Sort: modifiedAt descending` (each column as `property direction`, joined by `, `; `none` when empty).
- `locale="nl-BE"`, `timeZone="Europe/Brussels"`, `nameComparison="case-insensitive"`, `namesClash`
  limited to folders (two drawings may share a name, as in Mercator), `uploadNameOf` strips the extension,
  `accept=".dwg,.dxf"`, `searchScope="all"`, native dialogs.
- `hrefFor`: files get `?drawing=<id>` on the demo's own path; folders none.
- `commands`: "Open in a new tab" (menu, one file) and "Export DXF" (both, `iconKey: 'export'`, files
  only). Every `command` is echoed in `<p data-testid="library-command">` as
  `Last command: <key> on <names joined by ", ">`.
- `iconResolver` draws `<svg data-icon="<key>">` for `command:*`, `view:*` and `export`.
- `messages.deleteConfirm`: one folder reads `Delete the folder <name> and the <n> drawings in it?` (its
  descendant files); otherwise the default.
- `errorReported` is echoed in `<p data-testid="library-error">` as `Last error: <message>`.
- Operations apply at once (cut moves, copy duplicates, delete removes the subtree, new folder adds).
  Uploads progress over about three seconds, then add a drawing named by `uploadNameOf` to the target
  folder; `uploadCancel` stops the timer.

The ng page keeps its existing interactive instance; its "Documents read-only" switch now also refuses
paste (the regression e2e needs it).

## 8. The owner's answers (M0, 2026-12-10)

- **Q1. Folders first, always.** No `foldersFirst` input (D3).
- **Q2. Consumer commands first in the menu, above a separator** (D14).
- **Q3. Rename and New folder refuse a sibling's name**, announced; the editor stays open, and the New
  folder prompt is asked again (D5). Not in the issue.
- **Q4. Touch drags after a hold.** This changes the proposal. The long press still opens the menu, and
  moving the finger then turns it into a drag (D12). It needs the real-phone check.
- **Q5. The breaking change is accepted:** `reportUploadProgress(id, update)` only, flagged in the release
  notes (D10).
- **Q6. `locale: null` means `'en'`** (D4). Spark web applications should send the viewer's locale and zone
  with their requests, so the server render can bind the same values as the client (§10).
- **Q7. Opening a folder hit keeps the query.** This also changes the proposal. `'all'` searches the open
  folder and below, so the kept query narrows to the opened folder (D17).
- **Q8. The uploads panel gets its header:** a native `<details open>` summary with the count, and
  **Dismiss finished** (D10). Not in the issue.

## 9. Tests

Written first (plan M1); each is red until its milestone lands.

| File | Runner | Covers |
|---|---|---|
| `libs/mintplayer-ui-core/file-manager/src/file-manager.library.spec.ts` | vitest | The pure helpers: D1–D6, D9, D17, D18 |
| `libs/mintplayer-ui-core/file-manager/src/file-manager.core.library.spec.ts` | vitest | The core through host-core markup: D1, D2, D4–D18 |
| `libs/mintplayer-ui-core/file-manager/src/file-manager.spec.ts` | vitest | One existing expectation corrected: it encoded bug 3 |
| `libs/mintplayer-ui-core/datatable/src/datatable.core.spec.ts` | vitest | Focus back on the row after a click inside it (S6) |
| `libs/mintplayer-ui-core/file-manager/src/file-manager.core.spec.ts` | vitest | One existing test moved to the `reportUploadProgress(id, update)` form |
| `libs/mintplayer-web-components/file-manager/src/mp-file-manager.library.spec.ts` | vitest | The real template in the Lit front: links, Folders button, uploads panel, command icons |
| `apps/ng-bootstrap-demo-e2e/e2e/file-manager.spec.ts` | playwright | Regressions 1–3 on the existing ng demo |
| `tools/e2e-shared/file-manager-suites.ts` + one caller per demo | playwright | The Drawing library in Angular, React and Vue: D2, D4, D6–D18 |

## 10. Mercator (MintPlayer.Spark#819)

After the release, Mercator binds the inputs above on `/query/my-drawings`: its five columns with a kind
badge, Modified descending, `locale` from `?lang`, the case-insensitive comparison, `uploadNameOf`,
`accept` for `.dwg`/`.dxf`/`.lib`, links to the drawing, "Open in a new tab", "Export DWG/DXF" and
"Report this file", and a delete confirmation that names the folder and counts its drawings.

**Locale and zone over SSR (Q6, S4).** Mercator binds `locale` and `timeZone` from the viewer, identically in
the server render and in the browser. Read in the Spark repo on 2026-12-10:
- **The zone is already sent.** `withSparkTimezone()` (`@mintplayer/ng-spark/services`) puts the
  browser's IANA zone on every request as `X-Spark-Timezone` and writes it to the `spark-timezone` cookie,
  so a server render can read it. Its doc warns that on the server `Intl` names the Node process's zone,
  never the viewer's.
- **The language comes from `withSparkLanguage()`**, which sends the chosen language.
- M12 checks that Mercator's server render reads both (cookie or header) and passes them to
  `<bs-file-manager>`. Anything still missing is Spark work, in the companion PR.

## 11. Decided while implementing (M2–M11, 2026-12-10)

Small calls the decisions above left open, made in the code and covered by its specs:

- **A rename that clashes on blur is given up** (D5). Enter keeps the editor open with the refusal
  announced; leaving the field cannot keep it open, so the old name stays.
- **A column object without `value` or `format` that replaces a built-in keeps the built-in's text and
  sort** (D6): `{ name: 'modifiedAt', label: 'Changed' }` only relabels the column.
- **The Location of a hit at the root reads "Home"** (D17), the breadcrumb's own word for it.
- **A long press opens the menu on rows and cards only** (D12). It rides the drag's pointer gesture now, and
  tree items are drop targets, never drag sources.
- **The context menu opens when only consumer commands are enabled** (D14), even with
  `allowOperations: false`.
- **A link's URL is bound on its own** (D15): `:href="r.href"` in the template, never in a bag. The fronts'
  bag setters refuse URL attributes (`href`, `src`; Lit's `props()` throws on them).
- **The demos drive uploads through the two-way `uploads`** (§7): React has no method handle (the
  compiler's rule), so `reportUploadProgress` is the Angular, Vue and Lit convenience over the same model.

### From the PR #480 review (Mercator side)

- **Which names clash is configurable** (D5, `namesClash`). Q3 made every sibling's name a clash, which
  conflicts with Mercator's own D3 (only folder names are unique). The owner chose a component opt-out over
  changing Mercator, so the default stays Windows' rule and Mercator passes a folders-only predicate.
- **Drag to move is tested on WebKit too** (D12): S3 measured it there, and the e2e skip predated the spike.

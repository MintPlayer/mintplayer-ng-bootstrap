# PRD — File manager: focus after opening a folder, one breadcrumb separator, refused names, the tree's width (#481)

Issue: [#481](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/481) · Plan:
[file-manager-gaps-481-plan.md](./file-manager-gaps-481-plan.md) · Spikes: `docs/prd/spikes/issue-481/` ·
Status: **Draft, 2026-12-10. Spikes not run; M0 (the owner's answers) pending.**
- Three read-only investigations read `master` 49dad2c7c. They ran nothing in a browser. Every claim
  below that is marked "by reading" waits for a spike to confirm it.
- The specs are written before the code (plan M1), as in #479.

Found by spike S1 of MintPlayer.Spark#819: Mercator's drawing library (200 folders 6 deep, 100 files) on
`bs-file-manager` 22.37.0 / `@mintplayer/ui-core` 1.12.0, in Chromium at three sizes. Everything else #479
asked for worked. Companion change: Mercator adopts the release (§10).

## 1. The problem

The issue lists four gaps and one addition:
1. Opening a folder from the list drops focus to `<body>` (defect).
2. The breadcrumb shows two separators, "/ ›" (defect).
3. A refused name is announced but never shown.
4. The tree pane's width cannot be set, and the user's resize is not kept.
5. (Addition) A custom command's `enabled(selection)` does not see the open folder.

The investigations found five more things (§2.2): rename does nothing in the icons view, two other
components share the breadcrumb's class collision, an empty folder has nothing to focus, the validation
helper's class belongs to a Bootstrap partial, and no key goes up a folder.

## 2. What the code does today

Paths are under `libs/mintplayer-ui-core/file-manager/src/` unless they say otherwise.

### 2.1 The issue's items, confirmed by reading

| # | Where | What happens |
|---|---|---|
| 1 | `file-manager.core.ts:349-371`, `:740-749`; `datatable/src/datatable.core.ts:1268-1273`, `:1346-1349` | Enter (`contentKeydown`) and a double click (`onRowDblClick`, icons `onDblClick` `:853-857`) call `activate` → `navigateTo`, which only writes state (`currentFolderId`, `selectedIds: []`, `iconFocusId: null`). Rows and cards are keyed (`datatable/src/templates/datatable.view.vue:87`, `templates/file-manager.view.vue:99`), so the focused one is removed. The new first entry gets `tabindex="0"` (`datatable/src/datatable.ts:696-697`, `file-manager.ts:1121-1124`), never focus. |
| 2 | `file-manager.component.ts:12`; `templates/file-manager.view.vue:38-41`; `tools/scripts/lib/scope-bootstrap.mjs` | **The file manager installs the breadcrumb part itself** (`bootstrap: ['breadcrumb']`, since #452), so the "/" shows on every page, not only beside a `bs-breadcrumb`. The part's `.breadcrumb-item:where([data-mps], .breadcrumb[data-mps] *) + .breadcrumb-item::before` (a sub class anchored on `.breadcrumb`; only the leftmost compound is guarded) matches the file manager's `span.breadcrumb-item`, which also holds its own `span.breadcrumb-separator` "›" (`aria-hidden`). Its sheet (`styles/file-manager.scoped.scss:144-173`) overrides neither `::before` nor the part's `padding-left`. |
| 3 | `file-manager.ts:75-77`; `file-manager.core.ts:387-409`, `:426-440`, `:891-894` | The `prompt` request is `{ kind, intent: 'new-folder', label, defaultValue? }`: no reason. Without a `dialogResolver` the core calls `win.prompt(label)`. A refused new folder is announced (`nameTaken`, assertive) and asked again with the same label. The rename editor's bag (`file-manager.ts:1171-1174`) has no `id`, `aria-invalid` or `aria-describedby`. A refused Enter keeps the editor open; leaving it (focusout) closes it and gives the rename up, with only the announcement. `errorReported` fires only for `accept` refusals (`:519`) and `reportError` (`:1397`). |
| 4 | `templates/file-manager.view.vue:44-60`; `splitter/src/splitter.ts:72`, `:103-118`; `splitter/src/splitter.core.ts:311`, `:343`, `:393` | Neither panel gets a size, so both are `flex: 1 1 0` until measured (50/50). The panel's `size` is `'auto' \| number \| null`, px only, and **a fixed size locks the panel**: the dividers beside it go inert (`splitter.ts:107-112`). Exposing `size` as it is would pin the tree. `setPanelSizes` emits nothing; `resizeEnd` emits px. There is no model. |
| 5 | `file-manager.ts:196`, `:1081`, `:1203`; `file-manager.core.ts:316`, `:588` | `enabled(selection)` is called in three places: the toolbar, the context menu and the `runCustom` guard. The `command` event already carries `folderId`. The built-in Upload uses `!!allowUpload && opEnabledIn(allow, 'upload', folder)`. |

### 2.2 Findings the issue did not have

- **Rename does nothing in the icons view (by reading; S5 confirms).**
  - F2 and the Rename command are offered in both views (`fileManagerCommands`, `file-manager.ts:1018`), and
    `beginRename` sets `renameTarget` (`file-manager.core.ts:411-419`).
  - Only the list's name cell renders the editor (`templates/file-manager.view.vue:84`). The card has none
    (`:98-108`), so `whenRendered('.rename-input')` gives up after six frames.
  - A card is a `<button>` or an `<a>`, and an `<input>` is not allowed inside either.
- **The breadcrumb's class collision exists elsewhere.**
  - A part's guard tests whether `data-mps` is present, not its value. So any component that uses a class a
    partial owns, for its own purpose, gets Bootstrap's rules as soon as any component on the page installs
    that part.
  - The code snippet renders its "Copied" notice as `.toast` (`code-snippet/src/code-snippet.ts:215`) and
    lists no part. The toasts part's `.toast:where([data-mps]):not(.show) { display: none }` would hide it on
    a page that also shows a toast. This is inferred; S3 measures it.
  - The hierarchy chart's breadcrumb uses `.breadcrumb` (`charts/hierarchy/src/hierarchy.ts:499`) without
    the part. Its own sheet overrides most of Bootstrap's rule (S3).
  - Nothing checks a group's classes against its manifest. CLAUDE.md says "The Bootstrap partials a group's
    markup uses are listed in the manifest", but the compiler only checks that the listed parts exist
    (`mintplayer-component-compiler/src/components/model.mjs:53-56`).
- **An empty folder has nothing to focus.**
  - Nothing in it has a `tabindex`: not the table, not its empty-state cell, not the content pane
    (`datatable/src/datatable.ts:1030-1039`, `:1062`; `file-manager.ts:1318`).
  - The issue's own example (cut a file, open the target, press Ctrl+V) often lands in an empty folder.
- **`whenRendered` polls for six animation frames** (`file-manager.core.ts:333-339`). Nobody has checked
  that the virtual-scrolled datatable renders the new rows within six frames in every front (S1).
- **The validation helper's class is a forms class.**
  - `errorFeedback` writes `invalid-feedback d-block` (`forms/src/error-feedback.ts:4`, `:36`).
  - `invalid-feedback` is owned by the forms partial (`tools/scripts/lib/scope-bootstrap.mjs:65`).
  - So the rename message (D5) must either list the `forms` part or not use that class.
- **No key goes up a folder.** There is no Alt+↑ as in Explorer; a keyboard user tabs to the breadcrumb (Q6).
- **The datatable's `focusedRowKey`** (`datatable/src/datatable.component.ts:44`) moves the tab stop, not
  focus.
- **Focus already survives opening from the breadcrumb or the tree**, the case the issue did not check.
  Crumbs and tree rows are keyed by id, and the clicked one stays rendered (`file-manager.ts:1106`,
  `treeview/src/templates/treeview.view.vue:18`). Choosing in the narrow drawer returns focus to the Folders
  button (#479 D8).

## 3. Goals and non-goals

**Goals:** the five items and the findings in §2.2, in one PR. Fixes found along the way go in the same
PR, including the code snippet and the hierarchy chart.

**Non-goals:**
- **Hiding datatable columns by priority in a narrow list.** In fill mode the list scrolls sideways
  (`datatable/src/styles/datatable.scoped.scss:432-446`), and with D7 the consumer can give the list more
  room. A separate issue, if wanted (Q8).
- **Scoping a part by value** (`[data-mps="breadcrumb"]`), the issue's first suggested fix. Rejected: parts
  check only that `data-mps` is present, on purpose, because partials cross components (the navbar renders
  the dropdown's markup, the tree select the treeview's; CLAUDE.md C1a). Scoping by value would break every
  composed use.
- **Changing what the splitter panel's `size` means.** A fixed size stays a locked panel.

## 4. Decisions (proposed; M0 confirms)

### D1. Focus after opening a folder (item 1)
- **When:** a folder opened from the content (Enter or a double click, in the list or the icons view, a search
  hit included) moves focus into the new folder.
  - The target is its first entry: the datatable's first row, or the first card. The entry gets the tab stop;
    the selection stays empty, as today.
  - An empty folder focuses the content pane (Q7, S1). The pane is a `role="region"` named by the open
    folder, with `tabindex="-1"`. Its keydown handling already covers it (`origin.closest('[data-fm-content]')`,
    `file-manager.core.ts:882`), so Ctrl+V and Ctrl+Shift+N work there (`:757-776`).
- **When not:** focus moves only if the open came from the content. Opening from the tree, a crumb, the drawer,
  or a `currentFolderId` the consumer writes leaves focus where it is.
- **How:** by key, never by position. The core finds the new folder's first entry
  (`tr[data-row-key="<id>"]`, `.icon-card[data-node-id="<id>"]`) and focuses it once it is rendered. The old
  rows can still be in the DOM in some fronts, so it never queries "the first row".
- **The wait:** S1 decides how. `whenRendered`'s six frames might fall short for a virtual-scrolled first render
  in some front. If so, the wait becomes a `MutationObserver` on the content, disconnected at the first match,
  on a newer navigation or after a time limit.
- **With Q6:** Alt+↑ goes to the parent and focuses the folder it came out of, by key.

### D2. One breadcrumb separator (item 2)
- **Recommended (Q1, S2): the file manager composes the breadcrumb group.** It renders `mp-breadcrumb` and
  `mp-breadcrumb-item`, as it already composes the splitter, the treeview, the datatable and the progress bar.
  - The separator is Bootstrap's own, set to "›" with `--bs-breadcrumb-divider` in the file manager's sheet.
  - The breadcrumb group installs its own part, so `breadcrumb` leaves the file manager's manifest.
  - The file manager draws no separator of its own any more: `.breadcrumb-separator` is gone.
- **The crumbs:**
  - Each crumb stays a `<button>` with `data-fm-navigate`, since it navigates inside the component.
  - The current crumb is the `active` item, so `aria-current="page"` moves to its `<li>`. The button no longer
    carries its own (one owner).
- **The Folders button** moves out of the `<nav>` into the breadcrumb bar beside it, since it is not a step of
  the path.
- **Fallback, if S2 fails in a front:** the file manager renders `ol.breadcrumb > li.breadcrumb-item` in its
  own template, keeps the part and drops its own separator.
- **S2 also checks:**
  - **RTL:** the part does not run Bootstrap's RTLCSS comment, so the "›" may point the wrong way.
  - **Screen readers:** Chromium exposes CSS generated content to assistive technology, while today's
    separator is `aria-hidden`. Does `content: "›" / ""` (alternative text) silence it in all three engines?

### D3. A partial's classes belong to that partial (finding)
- **A new conformance spec in ui-core `_conformance`:** every class in a group's templates and core bags that a
  partial owns (`OWNED_CLASSES`) requires that partial in the group's own `bootstrap` list. This enforces the
  CLAUDE.md rule above. An allowlist entry needs a written reason.
- **How it reads the classes:** S3 decides, either a static scan of template `class` attributes and of string
  literals in the bag builders, or rendering each core's view.
- **The fixes it calls for are in this PR:**
  - The code snippet's notice becomes `.copy-notice`, since it is not a Bootstrap toast.
  - The hierarchy chart either composes `mp-breadcrumb` or renames its class (S3 decides).
  - The file manager lists `forms` for the rename message (D5).

### D4. New folder: the prompt says why (item 3)
- **The request:** `prompt` gains `error?: string`.
  - It is unset on the first ask.
  - When the core asks again after a refusal, it holds the reason (`messages.nameTaken(name)`), and
    `defaultValue` is the refused name, as today.
- **Without a `dialogResolver`,** the browser prompt shows the reason above the label:
  `win.prompt(error + '\n\n' + label, defaultValue)`.
- **One message, one channel:** the reason travels in the dialog only. The assertive announcement of a refused
  new folder goes away, because a dialog's text is read with the dialog.
- **Docs:** the README's `dialogResolver` example shows `error`, tied to the field with `aria-describedby`.

### D5. Rename: the editor says why (item 3)
- **The editor's bag** spreads `errorFeedback('<row id>-rename-error', message)`, which adds `aria-invalid`,
  `aria-errormessage` and `aria-describedby`.
- **The message** renders after the editor in the name cell, where a sighted user sees it.
  - It is set by a refused Enter.
  - It clears on the next edit and when the editor closes.
- **Speech:** a refused Enter is no longer announced; the message becomes the focused editor's description.
  - S5 measures whether NVDA and VoiceOver speak a description and `aria-invalid` that change on the focused
    input.
  - If they do not, the refusal keeps today's assertive announcement as well. Nothing is spoken twice then,
    because the description change itself is silent. That holds the rule's purpose (CLAUDE.md "One message,
    one channel").
- **Leaving the editor with a refused name** (Q3): the rename is given up as today. No editor is left to show
  the message, so the core emits `errorReported { kind: 'operation', message, nodeId }` and announces it, and a
  consumer can show it.
- **Styles:** `forms` joins the file manager's `bootstrap` list for `.invalid-feedback` (D3).

### D6. Rename in the icons view (finding)
- **The icons view renames through the prompt (Q4):**
  `{ kind: 'prompt', intent: 'rename', nodeId, label: messages.renameLabel(name), defaultValue: name, error? }`,
  with the same second ask as D4.
- **Breaking:** the request union gains a member, so a consumer resolver that switches over every intent needs
  a new case. Documented.

### D7. The tree's width (item 4)
- **The splitter panel gains `initialSize: number | string | null`:** the panel's size until a divider moves it.
  - A number is px; a string is any CSS length or percentage.
  - Unlike `size`, it locks nothing.
  - It renders as the pane's `flex-basis`, so the server HTML already has it and the page does not jump from
    50/50. The engine's first measurement adopts it.
  - A changed value is applied again. A value the consumer writes back from `resizeEnd` is equal, so it
    changes nothing.
- **The file manager gains a `treeSize: number | string | null` model** (default `null`: today's even split).
  - It is passed to the tree panel's `initialSize`.
  - A drag or a divider key writes back the tree pane's px, as a number, on the splitter's `resizeEnd` (Q5).
- **Narrow layout:** below `36rem` its `!important` overrides still win, so a stored width cannot fight the
  drawer (S4).
- **Limits:** the splitter's `minPanelSize` of 120 still bounds the tree.

### D8. A custom command sees the open folder (addition)
- **The new signature:** `enabled?: (selection, context: FileManagerCustomCommandContext) => boolean`, with
  `{ folderId: string | null; folder: FileSystemNode | null; allows(op: keyof OperationFlags): boolean }`.
- **`allows(op)`** resolves the open folder's own flag against `allowOperations`, exactly as the built-ins do
  (`opEnabledIn`). It does not depend on `allowUpload`, which a consumer turns off when they replace the
  built-in Upload.
- **Where:** the toolbar, the menu and `runCustom` pass the same context.
- **Compatibility:** not breaking; it is a second parameter.

### D9. Accessibility
- **Focus:** opening a folder keeps a keyboard user's place, by key (D1; WCAG 2.4.3). An empty folder's focus
  target is named.
- **The breadcrumb** becomes a list (`ol`/`li`), as in the WAI-ARIA breadcrumb pattern. `aria-current="page"`
  is on the current item.
- **Refusals:** each one is visible and tied to its field (D4, D5), or reported where no field is left (D5,
  leaving the editor).
- **Keyboard parity:** every new state has a keyboard path. Dividers keep their keys; with Q6, Alt+↑ goes up.

## 5. API summary

| | Added | Changed |
|---|---|---|
| `bs-file-manager` | `treeSize` (model) | the breadcrumb's DOM (a composed `mp-breadcrumb`, no `.breadcrumb-separator`, the Folders button outside the `<nav>`); a refused new folder or Enter rename is no longer announced (D4, D5) |
| `FileManagerDialogRequest` | `error?` on `prompt`; `{ kind: 'prompt', intent: 'rename', nodeId, … }` | (breaking) a new union member |
| `FileManagerCustomCommand` | `enabled`'s second argument, `FileManagerCustomCommandContext` | |
| `bs-splitter-panel` | `initialSize` | |
| `errorReported` | emitted when leaving the editor with a refused name | |
| code snippet | | its notice's class `.toast` → `.copy-notice` |
| hierarchy chart | | its breadcrumb (S3) |

## 6. No-JS

- **The breadcrumb** still renders on the server; the composed group is static markup.
- **`treeSize`** renders as `flex-basis`, so a page without JS has the consumer's width. Without JS no divider
  moves, as today.
- **Focus, rename and the prompt** need JS, as today. This is tier 2: the toolbar is disabled until the
  component is live.

## 7. Demos

- **The Drawing library section, in all three demos:**
  - `[(treeSize)]` with a readout ("Tree: 240 px") and a reset button;
  - a custom "Upload here" command that uses `context.allows('upload')`, so it is disabled in the read-only
    folder.
- **The ng demo's keymap** says where focus goes after opening a folder (and Alt+↑, with Q6).

## 8. Questions for the owner (M0)

| # | Question | Recommendation |
|---|---|---|
| Q1 | How should the breadcrumb get a single separator: compose `bs-breadcrumb`, render the file manager's own `ol.breadcrumb`, or rename the classes and drop the part? | **Compose**, if S2 passes in all fronts |
| Q2 | Should this PR add the owned-class conformance spec and fix the code snippet and the hierarchy chart? | **Yes**: it is the same defect, and the spec stops a fourth case |
| Q3 | Leaving the rename editor with a refused name: give the rename up and report it (`errorReported` and the announcement), or keep the editor open? | **Give up and report**: keeping it open would leave an editor without focus |
| Q4 | Rename in the icons view: through the prompt (`intent: 'rename'`), or an editor laid over the card? | **The prompt**: a card cannot hold an input |
| Q5 | What does a resize write back to `treeSize`: px (a number) or a percentage? | **px**: the tree keeps its width when the window changes, as in Explorer |
| Q6 | Add Alt+↑ to go up a folder, focusing the folder you came from? | **Yes**: it is D1's other half, and small. Not Backspace, which is "back" in Explorer, and the file manager has no history |
| Q7 | What gets focus in an empty folder: the content pane as a named region, or the list itself? | **The pane**: the same in both views, and nothing changes in the datatable (S1) |
| Q8 | Hiding columns by priority in a narrow list: a separate issue, part of this PR, or not at all? | **A separate issue** |

## 9. Tests (written first, plan M1)

- **Core specs** (`file-manager.core.library.spec.ts`; the splitter's spec), jsdom:
  - D1:
    - Enter and a double click, in the list and the icons view, focus the new folder's first entry by key.
    - An empty folder focuses the content pane.
    - An open from the tree, a crumb or the consumer does not move focus.
    - With Q6, Alt+↑ focuses the folder it came out of.
  - D4:
    - The second ask carries `error`; the first does not.
    - No assertive announcement.
    - The browser prompt's text.
  - D5:
    - A refused Enter sets `aria-invalid`, `aria-errormessage`, `aria-describedby` and the message node.
    - The next edit clears them.
    - Leaving the editor emits `errorReported` and closes the editor.
  - D6:
    - F2 in the icons view asks the prompt with `intent: 'rename'`.
    - A refused name asks again with `error`.
    - An accepted name emits the `rename` operation.
  - D7:
    - `initialSize` sets the pane's basis, and the dividers stay live.
    - The first measurement adopts it.
    - `treeSize` writes back on `resizeEnd`.
  - D8:
    - The three call sites pass the same context.
    - `allows('upload')` follows the folder's flags with `allowUpload` off.
- **Conformance** (D3): the owned-class spec, red today for the code snippet and the hierarchy chart.
  `properties-attributes` covers the new inputs of the Lit fronts.
- **e2e** (`tools/e2e-shared/file-manager-suites.ts`, all three demos; Chromium, Firefox and WebKit):
  - **The issue's repro:** cut a file, press Enter on a folder, press Ctrl+V, and the file is pasted. After
    Enter and after a double click, focus is not on `<body>`. An empty folder has focus too.
  - **One separator:** every crumb after the first has exactly one, read with
    `getComputedStyle(el, '::before').content`, and no `.breadcrumb-separator` exists.
  - **A refused Enter rename** shows a visible message, tied to the editor with `aria-describedby`.
  - **`treeSize`:** the tree pane has the given width on first paint (server HTML), and a divider key changes
    the readout.
  - **A code snippet beside a toast:** "Copied" still shows (S3's page, made permanent).

## 10. Mercator (MintPlayer.Spark#819)

After the release, Mercator:
- binds `[(treeSize)]` and stores it per user;
- gives its Upload command `enabled: (selection, context) => context.allows('upload')`;
- shows the `prompt` request's `error` in its dialog;
- handles `intent: 'rename'`.

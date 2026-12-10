# PRD — File manager: focus after opening a folder, one breadcrumb separator, refused names, the tree's width (#481)

Issue: [#481](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/481) · Plan:
[file-manager-gaps-481-plan.md](./file-manager-gaps-481-plan.md) · Spikes: `docs/prd/spikes/issue-481/` ·
Status: **Draft, 2026-12-10. Spikes S1–S5 run (§2.3). S5's screen-reader check (NVDA, VoiceOver) and M0 (the
owner's answers) are pending.**
- Three read-only investigations read `master` 49dad2c7c. Five spikes then measured it in Chromium, Firefox
  and WebKit, against the three demos. The notes and scripts are in `docs/prd/spikes/issue-481/`.
- The owner's issue comment of 2026-12-10, written from Mercator's side, is folded in. It withdraws scoping by
  value, accepts that the breadcrumb and the tree keep focus already, and asks for any focus target inside the
  content pane of an empty folder and for any visible rename in the icons view.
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
helper's class belongs to a Bootstrap partial, and no key goes up a folder. The spikes found one more
(§2.3): in the React front, a double click on an icon opens nothing, because React rewrites every `v-html`
node on every render.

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

- **Rename does nothing in the icons view** (confirmed by S5 and by the owner).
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
    lists no part. The toasts part's `.toast:where([data-mps]):not(.show) { display: none }` hides it on a page
    that also shows a toast: measured by S3 on the toast demo.
  - The hierarchy chart's breadcrumb uses `.breadcrumb` (`charts/hierarchy/src/hierarchy.ts:499`) without
    the part. Its own sheet overrides every property that shows (S3).
  - Nothing checks a group's classes against its manifest. CLAUDE.md says "The Bootstrap partials a group's
    markup uses are listed in the manifest", but the compiler only checks that the listed parts exist
    (`mintplayer-component-compiler/src/components/model.mjs:53-56`).
- **An empty folder has nothing to focus.**
  - Nothing in it has a `tabindex`: not the table, not its empty-state cell, not the content pane
    (`datatable/src/datatable.ts:1030-1039`, `:1062`; `file-manager.ts:1318`).
  - The issue's own example (cut a file, open the target, press Ctrl+V) often lands in an empty folder.
- **`whenRendered` polls for six animation frames** (`file-manager.core.ts:333-339`). S1 measured that every
  front renders the new rows within one frame.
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

### 2.3 What the spikes measured

The detail and the scripts are in `docs/prd/spikes/issue-481/` (`S1-…md` to `S5-…md`).

- **S1, focus after opening:**
  - Enter or a double click, in the list or the icons view, leaves focus on `<body>` in all nine engine ×
    front pairs. The issue's paste into an empty folder fails in all nine.
  - **When the new entries exist.** React and Vue render the new entries synchronously; Angular renders them
    in the first frame and still shows the old rows right after the event. So D1 finds the entry by key,
    and the six frames suffice.
  - **D1, emulated in the page:** focus lands on the first entry within one frame, and Space and F2 work. An
    empty folder's content pane, named by the folder, takes focus, and Ctrl+V pastes into it, in all nine.
  - The pane's text still held "1 row selected" from the folder left behind (the datatable's selection
    status). M2 clears it.
- **Found on the way, React:** a double click on a card's or a row's icon opens nothing; on the name it
  works.
  - Cause: React 19 writes `innerHTML` whenever the `dangerouslySetInnerHTML` object is a new one, and the
    compiler emits a new `{ __html }` per render (`mintplayer-component-compiler/src/templates/emit-react.mjs:222`).
  - One row click replaced 22 SVGs, so the SVG under the pointer is gone between press and release, and no
    `click` or `dblclick` fires (D10).
- **S2, the breadcrumb:**
  - The "/" plus "›" is reproduced in all nine pairs.
  - **Composing `mp-breadcrumb` works with no compiler change.** All four fronts compile it, the three demos
    server-render it, and every crumb after Home has one separator. `aria-current="page"` is on the current
    item, and the Folders button is outside the `<nav>`. The narrow drawer and focus after a crumb click
    behave as before.
  - **Screen readers:** Bootstrap's divider is CSS generated content, and assistive technology reads it.
    `--bs-breadcrumb-divider: "›" / ""` (CSS alternative text) keeps it visible and silent in all three engines.
  - **RTL:** "›" (U+203A) is bidi-mirrored and shows as "‹" with no rule.
  - **`bs-breadcrumb` itself** has its "/" read the same way (Q9).
- **S3, owned classes:**
  - A class-only audit of 69 manifests, against the part classes Bootstrap styles (`PART_CLASSES`), finds
    three hits: the code snippet's `toast`, the hierarchy chart's `breadcrumb`, and the dropdown disclosure's
    `nav-link`. The disclosure is rendered only inside a navbar, which lists `nav`.
  - **Code snippet:** on the toast demo, "Copied!" computes `display: none`, 0 × 0 px.
  - **Hierarchy chart:** after a visit to the breadcrumb demo, Bootstrap's rule matches its `<nav>`, but only
    an inert `list-style` differs.
- **S4, the tree's width:** a CSS flex basis set before hydration gives the tree its width at first paint in
  three engines and three fronts.
  - The splitter's first measurement adopts the width, so nothing jumps. The divider stays live, and the
    narrow drawer still takes over.
  - **On a window resize the splitter rescales the panes proportionally, px or %** (`rescaleSizes`). Q5's
    first reason ("px keeps its width when the window changes") was wrong. px still wins for the restored
    value (§8).
  - `resizeEnd` fires only at the end of a drag or a key move, never on a rescale.
- **S5, refused names (Angular, Chromium):**
  - **New folder:** asked again with the refused name, and an assertive alert.
  - **Rename, refused:** Enter keeps the editor with no `aria-invalid` or description; blur gives the rename
    up; neither reaches `errorReported`.
  - **Icons view:** F2 and the enabled Rename button do nothing.
  - **The `errorFeedback` contract,** set on the editor by hand, gives it its description and `invalid` in
    Chromium's tree.
  - **Where the message can be drawn:** no place in the row works. In the name cell it crushes the input; as a
    tooltip the cell clips it; growing the row breaks the virtual window's fixed `itemSize`.
    `.invalid-feedback`'s colour on the selected row is about 1.8 : 1 (Q10).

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
  composed use. The owner withdrew the suggestion in the issue (2026-12-10).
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
- **The wait:** `whenRendered`, as today. S1 measured every front done within one frame, well inside its six.
  A newer navigation supersedes a pending wait, so a fast second open never focuses the first one's entry.
- **The selection status:** opening a folder clears the selection, so the datatable's status must not keep
  saying "1 row selected" (S1). M2 finds where the stale text comes from.
- **With Q6:** Alt+↑ goes to the parent and focuses the folder it came out of, by key.

### D2. One breadcrumb separator (item 2)
- **Recommended (Q1; S2 passed in every front): the file manager composes the breadcrumb group.** It renders
  `mp-breadcrumb` and one keyed `mp-breadcrumb-item` per crumb, as it already composes the splitter, the
  treeview, the datatable and the progress bar.
  - The separator is Bootstrap's own: `--bs-breadcrumb-divider: "›" / ""` on the breadcrumb bar. The alternative
    text (`/ ""`) keeps it silent, as today's `aria-hidden` span is (S2, three engines).
  - The bar sets the breadcrumb's `margin-bottom` to 0, with a `@mps-global` rule anchored on the bar.
  - The breadcrumb group installs its own part, so `breadcrumb` leaves the file manager's manifest.
  - The file manager draws no separator of its own any more: `.breadcrumb-separator` is gone.
  - The nav's name (`messages.ariaBreadcrumb`) moves to the breadcrumb's `label`.
- **The crumbs:**
  - Each crumb stays a `<button>` with `data-fm-navigate`, since it navigates inside the component.
  - The current crumb is the `active` item, so `aria-current="page"` moves to its `<li>`. The button no longer
    carries its own (one owner).
- **The Folders button** moves out of the `<nav>` into the breadcrumb bar beside it, since it is not a step of
  the path.
- **RTL needs nothing:** "›" is bidi-mirrored (S2).
- **The fallback** (the file manager's own `ol.breadcrumb`) is not needed.
- **A compiler nit, fixed on the way:** the Lit output imports `@mintplayer/web-components/breadcrumb` twice
  (two composed tags of one entry). It is harmless, but the emitter should dedupe it.
- **With Q9:** `bs-breadcrumb`'s own default divider becomes `"/" / ""`, so its "/" stops being read too. A
  consumer's own `--bs-breadcrumb-divider` still wins.

### D3. A partial's classes belong to that partial (finding)
- **A new conformance spec in ui-core `_conformance`:** every class in a group's templates and core bags that
  Bootstrap styles requires that partial in the group's own `bootstrap` list. This enforces the CLAUDE.md
  rule above.
- **How it reads the classes (S3):** only class values, so a `role: 'row'` or `scope: 'col'` beside a class
  is not one.
  - In templates: `class="…"` and the string literals of `:class`.
  - In TypeScript: the strings inside a `class:` property's value, parsed with the TypeScript compiler.
- **What counts:** a class that a part's `PART_CLASSES` `root` or `sub` matches (`tools/scripts/lib/scope-bootstrap.mjs`).
  `OWNED_CLASSES` is too broad: it claims whole prefixes for scoping.
- **Exemptions** name the group that installs the part, with the reason. Today there is one: the dropdown
  disclosure's `nav-link`, rendered only inside a navbar, which lists `nav`.
- **The fixes it calls for are in this PR:**
  - The code snippet's notice becomes `.copy-notice`, since it is not a Bootstrap toast.
  - The hierarchy chart renames its class (`.hierarchy-path`). It is not a Bootstrap breadcrumb: its items
    are not `breadcrumb-item`s and it draws no divider.
  - The rename message has a class of its own (D5), so the file manager does not need `forms`.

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
- **The message** is the `errorFeedback` node, with a class of its own (`.rename-error`) in place of
  `invalid-feedback d-block`.
  - It is set by a refused Enter.
  - It clears on the next edit and when the editor closes.
- **Where it is drawn (Q10, S5):** no place inside the row works. In the name cell it crushes the input; the
  cell's `overflow: hidden` clips a tooltip; a taller row breaks the virtual window's fixed `itemSize`.
  - **Recommended:** a `popover="manual"` in the top layer, placed under the editor by the core, as the drag
    ghost already is (`file-manager.core.ts:1117`). It is never clipped and moves no row.
  - It stays in the component's own DOM, so `aria-describedby` resolves.
  - It follows the editor when the list scrolls, and hides when the editor leaves the visible area.
- **Colours:** the danger "subtle" pair (`--bs-danger-bg-subtle`, `--bs-danger-text-emphasis`,
  `--bs-danger-border-subtle`), which reads on a selected row. `.invalid-feedback`'s colour measured about
  1.8 : 1 there (S5).
- **Speech:** a refused Enter is no longer announced; the message becomes the focused editor's description.
  - S5 measures whether NVDA and VoiceOver speak a description and `aria-invalid` that change on the focused
    input.
  - If they do not, the refusal keeps today's assertive announcement as well. Nothing is spoken twice then,
    because the description change itself is silent. That holds the rule's purpose (CLAUDE.md "One message,
    one channel").
- **Leaving the editor with a refused name** (Q3): the rename is given up as today. No editor is left to show
  the message, so the core emits `errorReported { kind: 'operation', message, nodeId }` and announces it, and a
  consumer can show it.
- **Styles:** the message's own rules in the file manager's sheet; no `forms` part (D3).

### D6. Rename in the icons view (finding)
- **The icons view renames through the prompt (Q4; the owner asked for exactly this in the issue):**
  `{ kind: 'prompt', intent: 'rename', nodeId, label: messages.renameLabel(name), defaultValue: name, error? }`,
  with the same second ask as D4.
- **Breaking:** the request union gains a member, so a consumer resolver that switches over every intent needs
  a new case. Documented.

### D7. The tree's width (item 4)
- **The splitter panel gains `initialSize: number | string | null`:** the panel's size until a divider moves it.
  - A number is px; a string is any CSS length or percentage.
  - Unlike `size`, it locks nothing.
  - It renders as the pane's `flex-basis`, so the server HTML already has it and the page does not jump from
    50/50. The engine's first measurement adopts it (S4: the same width before and after hydration, in three
    engines and three fronts).
  - A changed value is applied again. A value the consumer writes back from `resizeEnd` is equal, so it
    changes nothing.
  - **It is not a limit.** `rescale()` switches from `rescaleSizes` to `fitSizes` as soon as a pane has
    `data-size`, `data-min-size` or `data-max-size`. So `initialSize` gets its own attribute
    (`data-initial-size`) and custom property, and the limits code never reads it.
  - **A window resize** rescales the panes proportionally, as today, whatever the unit (S4).
- **The file manager gains a `treeSize: number | string | null` model** (default `null`: today's even split).
  - It is passed to the tree panel's `initialSize`.
  - A drag or a divider key writes back the tree pane's px, as a number, on the splitter's `resizeEnd` (Q5).
    A window resize writes nothing back (`resizeEnd` does not fire on a rescale), so the model holds the
    width the user chose last.
- **Narrow layout:** below `36rem` its `!important` overrides still win, so a stored width cannot fight the
  drawer (S4: tree out of the split, drawer 320 px, with a 240 px or 25 % basis).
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

### D10. React keeps its `v-html` nodes (found by S1)
- **The defect:** the React emitter writes `dangerouslySetInnerHTML={{ __html: … }}`, a new object on every
  render (`mintplayer-component-compiler/src/templates/emit-react.mjs:222`). React 19 rewrites `innerHTML`
  whenever that object changes, so every icon in the file manager is rebuilt on every render. A double click
  on an icon then never fires, because the node pressed is gone before the release.
- **The fix:** the emitter passes the markup through a React runtime helper that returns one frozen
  `{ __html }` object per string, from a small cache. React then compares the same object and leaves the node
  alone. A string the cache has dropped only costs one rewrite.
- **Scope:** every `v-html` of every React front gets it, since they share the emitter line. Angular (a pure
  pipe), Vue and Lit (`unsafeHTML`) already compare by value.
- **Tests:** the compiler's `templates.spec.ts` (`:146`) expects the helper. A React e2e: a double click on a
  folder card's icon opens the folder.

## 5. API summary

| | Added | Changed |
|---|---|---|
| `bs-file-manager` | `treeSize` (model) | the breadcrumb's DOM (a composed `mp-breadcrumb`, no `.breadcrumb-separator`, the Folders button outside the `<nav>`); a refused new folder or Enter rename is no longer announced (D4, D5) |
| `FileManagerDialogRequest` | `error?` on `prompt`; `{ kind: 'prompt', intent: 'rename', nodeId, … }` | (breaking) a new union member |
| `FileManagerCustomCommand` | `enabled`'s second argument, `FileManagerCustomCommandContext` | |
| `bs-splitter-panel` | `initialSize` | |
| `errorReported` | emitted when leaving the editor with a refused name | |
| code snippet | | its notice's class `.toast` → `.copy-notice` |
| hierarchy chart | | its path's class `.breadcrumb` → `.hierarchy-path` |
| `bs-breadcrumb` (Q9) | | its default divider is CSS alternative text, `"/" / ""`, so screen readers skip it |
| React fronts | | `v-html` nodes survive a render (D10) |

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
| Q1 | How should the breadcrumb get a single separator: compose `bs-breadcrumb`, render the file manager's own `ol.breadcrumb`, or rename the classes and drop the part? | **Compose**: S2 passed in all four fronts and three engines |
| Q2 | Should this PR add the owned-class conformance spec and fix the code snippet and the hierarchy chart? | **Yes**: it is the same defect, and the spec stops a fourth case |
| Q3 | Leaving the rename editor with a refused name: give the rename up and report it (`errorReported` and the announcement), or keep the editor open? | **Give up and report**: keeping it open would leave an editor without focus |
| Q4 | Rename in the icons view: through the prompt (`intent: 'rename'`), or an editor laid over the card? | **The prompt**: a card cannot hold an input, and the owner's issue comment asks for this |
| Q5 | What does a resize write back to `treeSize`: px (a number) or a percentage? | **px**: it restores exactly the width the user left on the same screen. A window resize rescales proportionally either way (S4), so the unit matters only for the restored value |
| Q6 | Add Alt+↑ to go up a folder, focusing the folder you came from? | **Yes**: it is D1's other half, and small. Not Backspace, which is "back" in Explorer, and the file manager has no history |
| Q7 | What gets focus in an empty folder: the content pane as a named region, or the list itself? | **The pane**: the same in both views, nothing changes in the datatable, it works in all nine pairs (S1), and the owner's comment accepts any target inside the pane |
| Q8 | Hiding columns by priority in a narrow list: a separate issue, part of this PR, or not at all? | **A separate issue** |
| Q9 | Should `bs-breadcrumb`'s own "/" become silent too (`"/" / ""`), in this PR? | **Yes**: S2 found the same exposure there, and it is one declaration in its sheet |
| Q10 | Where is a refused rename's message drawn: a manual popover under the editor, a message line outside the list, or a row that grows? | **The popover**: S5 found no place inside the row that works, and the drag ghost already uses one |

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
- **Compiler** (D10): `templates.spec.ts` expects the React `v-html` helper; the Lit emitter imports a composed
  entry once.
- **e2e** (`tools/e2e-shared/file-manager-suites.ts`, all three demos; Chromium, Firefox and WebKit):
  - **The issue's repro:** cut a file, press Enter on a folder, press Ctrl+V, and the file is pasted. After
    Enter and after a double click, focus is not on `<body>`. An empty folder has focus too.
  - **One separator:** every crumb after the first has exactly one, read with
    `getComputedStyle(el, '::before').content`, which carries the alternative text (`"›" / ""`). No
    `.breadcrumb-separator` exists, and the nav's accessibility snapshot holds no "›".
  - **A refused Enter rename** shows a visible message, tied to the editor with `aria-describedby`. The
    message is not clipped, and the row keeps its height.
  - **React (D10):** a double click on a folder card's icon opens the folder.
  - **`treeSize`:** the tree pane has the given width on first paint (server HTML), and a divider key changes
    the readout.
  - **A code snippet beside a toast:** "Copied" still shows (S3's page, made permanent).

## 10. Mercator (MintPlayer.Spark#819)

After the release, Mercator:
- binds `[(treeSize)]` and stores it per user;
- gives its Upload command `enabled: (selection, context) => context.allows('upload')`;
- shows the `prompt` request's `error` in its dialog;
- handles `intent: 'rename'`.

# Plan — File manager: focus after opening a folder, one breadcrumb separator, refused names, the tree's width (#481)

PRD: [file-manager-gaps-481.md](./file-manager-gaps-481.md)

Status: **Accepted, 2026-12-10. S1–S5 run; M0 done (PRD §8, §9 T1–T4); M1 done (every new test red on
master, on its defect); M2–M8 done; M9's local sweep done (the PR description lists what ran).** Branch
`fix/481-file-manager-gaps`, from `master` 49dad2c7c.
- The PRD comes from three read-only investigations of the source and five spikes in the browser (PRD §2.3).
- One PR here. Mercator's adoption is part of MintPlayer.Spark#819, after the release (PRD §10).
- **S5's speech check:** done by the owner with NVDA in Firefox and Chrome (PRD D5). VoiceOver was not tested.

**Tests first**, as in #479:
- M1 writes the specs of every milestone (PRD §9), and one targeted run of only those files records them red.
- Each later milestone turns its own specs green. Everything else is verified by reading and type-checking.
- The full sweep runs **once**, in M9. Push once, at the end of M9.

| Milestone | Scope |
|---|---|
| S1–S5 | Spikes (below) |
| M0 | Done: the owner answered Q1–Q10 and set the test rules T1–T4 (PRD §8, §9) |
| M1 | Done: specs written, each recorded red on master for its recorded reason (T1) |
| M2 | Focus after opening a folder and Alt+↑ (D1); React keeps its `v-html` nodes (D10) |
| M3 | One breadcrumb separator (D2), and every breadcrumb divider silent (Q9) |
| M4 | Owned classes: the conformance spec, the code snippet, the hierarchy chart (D3) |
| M5 | Refused names: the prompt's `error`, the rename message (the popover panel), `renameOnLeave`, rename in the icons view (D4–D6) |
| M6 | The tree's width: the splitter panel's `initialSize`, the file manager's `treeSize` (D7) |
| M7 | The custom command's context (D8) |
| M8 | Demos (PRD §7) and docs: the file manager's and the splitter's READMEs, the ng demo's keymap |
| M9 | One verification sweep; push once; open the PR |

## Spikes

Each spike is small and throwaway: a scratch patch, a static page under the spike folder, or a probe of the
running demos through the `playwright_node` MCP. None of it is committed as product code. Each spike leaves
one note in `docs/prd/spikes/issue-481/`, and its result is folded into the PRD.

### S1: focus after opening a folder
- **Why first:** D1's mechanism and Q7 depend on it, and item 1 is the issue's worst defect.
- **Reproduce** in the ng, React and Vue demos (Drawing library section), in Chromium, Firefox and WebKit:
  `document.activeElement` after Enter and after a double click on a folder, in the list and the icons view.
  Also check the paths the issue did not: a crumb, the tree, the drawer.
- **Prototype** in a scratch patch of the core: after an open from the content, focus the new folder's first
  entry by key (`tr[data-row-key]`, `.icon-card[data-node-id]`).
- **Measure:**
  - how many animation frames each front needs before that entry exists, with virtual scroll, in a 200-folder
    library, so `whenRendered`'s six frames can be judged;
  - whether the old rows are still in the DOM when the core first looks (the reason D1 waits by key);
  - for an empty folder, the content pane (`role="region"`, named by the folder, `tabindex="-1"`) against the
    list itself: what the accessibility snapshot reads, whether Ctrl+V pastes there, and where Tab goes next.
- **Decides:** D1's wait (bounded frames or a `MutationObserver`) and Q7.
- **Result** ([note](./spikes/issue-481/S1-focus-after-open.md)):
  - Reproduced in all nine engine × front pairs.
  - Every front renders the new entries within one frame, and Angular still has the old rows after the event.
    So `whenRendered` by key stays.
  - The pane works for an empty folder in all nine. The spike also found the React icon double click (PRD D10).

### S2: the breadcrumb
- **Reproduce:** read `getComputedStyle(item, '::before').content` on the crumbs in the three demos. The PRD
  expects "/" on every page, because the file manager installs the part itself.
- **Prototype:** compose `mp-breadcrumb` with keyed `mp-breadcrumb-item`s in `file-manager.view.vue` (scratch),
  run `nx run mintplayer-ui-core:compile-components`, and read the four generated fronts.
- **Measure** in the three demos and in the Lit front (on a static page):
  - one separator per crumb, with `--bs-breadcrumb-divider: '›'`;
  - focus stays on a clicked crumb (it stays keyed);
  - the Folders button outside the `<nav>`, and the narrow layout's drawer still working;
  - under `dir="rtl"`, the direction of the "›";
  - in the accessibility snapshot of each engine, whether the divider is read, with `content: "›"` and with
    `"›" / ""`.
- **Decides:** Q1, and how the divider is kept from being read.
- **Result** ([note](./spikes/issue-481/S2-breadcrumb.md)):
  - Composing works in all four fronts and three engines, with no compiler change.
  - `"›" / ""` silences the divider in three engines, and RTL needs nothing.
  - New: Q9 (`bs-breadcrumb`'s own "/"). The Lit output imports the breadcrumb entry twice.

### S3: the owned-class audit
- **Why:** it sizes D3: the spec's form, its allowlist, and which other components this PR fixes.
- **Script** (throwaway, under the spike folder): for every manifest, collect the classes in its templates
  (`class` and the literal parts of `:class`) and the string literals of its core and bag files. Match them
  against `OWNED_CLASSES` (`tools/scripts/lib/scope-bootstrap.mjs`) and list every class whose partial is not in
  the group's `bootstrap` list.
- **Probe pages** in the ng demo:
  - a code snippet beside a `bs-toast`, then click Copy: does "Copied" show?
  - a hierarchy chart beside a `bs-breadcrumb`: does its breadcrumb change?
- **Decides:**
  - whether D3's spec scans statically or renders each view;
  - the allowlist;
  - whether the hierarchy chart composes `mp-breadcrumb` or renames its class.
- **Result** ([note](./spikes/issue-481/S3-owned-classes.md)):
  - The spec reads class values only and matches `PART_CLASSES`.
  - Three hits: the code snippet (its notice is hidden on the toast demo), the hierarchy chart (renamed), and
    the dropdown disclosure (one exemption: the navbar installs `nav`).

### S4: the tree's width
- **Prototype** `initialSize` on the splitter panel (scratch): the pane's `flex-basis` from a custom property
  in the server HTML, and the engine adopting it at its first measurement.
- **Measure** in the ng demo (server-rendered) and the React demo, in three engines:
  - with JS blocked, and right after hydration: no jump from 50/50;
  - the dividers stay live, with their keys (arrows, Home, End) and the `minPanelSize` limit;
  - at 390 px with a stored width: the narrow layout's overrides still win;
  - after a window resize: px against a percentage (Q5);
  - writing back `resizeEnd`'s px into `treeSize` does not re-apply or loop.
- **Decides:** D7's splitter API, and Q5.
- **Result** ([note](./spikes/issue-481/S4-tree-width.md)):
  - A flex basis before hydration is adopted with no jump, in three engines and three fronts. The divider stays
    live, and the narrow drawer wins.
  - A window resize rescales proportionally whatever the unit, so Q5's reason changed; px still recommended.
  - `initialSize` must not count as a limit.

### S5: refused names
- **Reproduce** in the demos: F2 and the Rename command in the icons view (the PRD expects nothing to happen),
  and the issue's new-folder and rename refusals.
- **Prototype:** spread `errorFeedback` onto the rename editor and render the message node (scratch). Read the
  accessibility snapshot in three engines: the description and the invalid state.
- **The owner's check**, with NVDA in Chrome and Firefox and with VoiceOver in Safari: after a refused Enter,
  with focus already in the editor, is the new description or `aria-invalid` spoken?
- **Decides:** whether D5 keeps the assertive announcement for a refused Enter, and Q3 and Q4.
- **Result** ([note](./spikes/issue-481/S5-refused-names.md)):
  - Icons-view rename is dead; the owner confirmed it.
  - The `errorFeedback` contract works on the editor (Chromium's tree), but no place inside the row can show
    the message, and `.invalid-feedback`'s colour fails on a selected row. That is Q10.
  - **The owner's NVDA check** (Firefox and Chrome): NVDA speaks the invalid state and the message on the
    refused Enter, so the assertive announcement goes (PRD D5). VoiceOver was not tested.

## Milestones

### M0: the owner's answers
- **Done 2026-12-10,** in a grilling session. The answers are in PRD §8 and the test rules in PRD §9 (T1–T4).
  The decisions they changed are rewritten: D2's divider, D5's message and `renameOnLeave`, D7's clamp, and the
  non-goal Q8.
- **Decided while writing it up, not asked in the session:** the popover panel's colour input is `tone`
  (D5). A panel input is used, not a class passed through the fronts, because the panel renders in a body
  host, outside the file manager's sheet.

### M1: specs, red
- The specs in PRD §9: `file-manager.core.library.spec.ts`, the splitter's, the breadcrumb's and the
  popover's specs, a new `_conformance/owned-bootstrap-classes.spec.ts`, the compiler's `templates.spec.ts`,
  four React behaviour specs (T4), and the e2e suites.
- **Red for the recorded reason (T1):** each test fails on master, and the failure message names the
  defect. For example, focus on `BODY`, `::before` = "/", the "Copied!" notice at 0 × 0, a new SVG node after a
  re-render, or a ratio of about 1.8. A test that fails for another reason (a missing selector, a timeout) does
  not count.
- Record them red with one targeted run each: from the lib folder,
  `npx vitest run --config vite.config.mts <file>`; the e2e with `--grep` on the new tests, in Chromium.

**Done 2026-12-10: every new test fails on master, on its defect.**
- **The file manager core:** 27 red.
  - D1: focus lands on `<body>` after Enter and after a double click, in the list and the icons view, and on a
    search hit. An empty folder's pane is not a named region. Alt+↑ does nothing.
  - D2: the crumbs have no `active`, and the current one's button carries `aria-current`.
  - D4: the second ask has no `error`; the browser prompt shows no reason.
  - D5: a refused Enter shows no message, ties none to the editor, and is announced instead. `renameOnLeave`
    is never asked. A refused name that leaves the editor is not reported. **Found:** opening another folder
    or switching to the icons view drops a valid rename that was being typed, unsaved (the default now
    commits it).
  - D6: F2, the toolbar and the menu open an editor in the icons view, and no prompt.
  - D7: no `treeSize`. D8: `enabled` gets no folder.
  - Four guards pass on master, as they should: no focus move from the tree, a crumb or the consumer; a
    superseded wait; Alt+↑ at the root and in the editor; nothing on destroy.
  - Two #479 tests asserted the assertive announcement of a refused name. They now assert the message.
- **The splitter, the popover panel, the breadcrumb:** 7 red (`initialSize`, the sheet's clamp, `dialog`,
  `tone` and its sheet, the silent divider). The directive's panel is unchanged, green.
- **Owned classes:** red for exactly S3's two findings: the code snippet's `toast` and the hierarchy chart's
  `breadcrumb`. The dropdown's `nav-link` is the one exemption.
- **The compiler:** the React `v-html` helper (`reactHtml`) is missing; Lit imports a composed entry twice.
- **React behaviour (T4):** all four `v-html` components (the code snippet, the file manager, the phone
  input, the treeview) render a new, equal node after an unrelated render.
- **e2e, Chromium:** 11 red in each of the three demos (33):
  - focus on `BODY` after an open;
  - `::before` = `"/"` on the file manager's crumbs, and "/" in the accessibility snapshot of
    `bs-breadcrumb`;
  - "Copied!" hidden on the toast page;
  - an empty accessible description on the refused editor;
  - no prompt in the icons view;
  - the tree at its even split (499 px in React and Vue), not 240.
  - In React the double click on a folder icon does not open the folder at all (D10).
- **The view names the specs use** (the PRD's proposal; an implementation that renames one renames it in the
  spec): `view.renameMessage` (`id`, `text`), `view.treeSize`, `view.onSplitterResizeEnd`, a crumb's
  `active`, the popover panel's `data-tone`, and `--mp-splitter-pane-initial-size`.

### M2: focus after opening (D1)
- `file-manager.core.ts`: `activate` from the content asks for focus by key, through `whenRendered`; a newer
  navigation supersedes the wait; an empty folder focuses the pane.
- `file-manager.ts`: the content pane's bag (`role`, `aria-label`, `tabindex`).
- Alt+↑ in `contentKeydown`: the same path as a click on the parent crumb, skipped in the editor,
  `preventDefault` only when it acts.
- D10: the React emitter's `v-html` helper (`emit-react.mjs`, the React runtime, `templates.spec.ts`), then
  `compile-components`.

### M3: the breadcrumb (D2)
- `templates/file-manager.view.vue`: the composed breadcrumb, and the Folders button out of the `<nav>`.
- `file-manager.ts`: the crumb bags (`active` on the current item, `aria-current` gone from its button), with no
  separator bag.
- `file-manager.component.ts`: `breadcrumb` leaves `bootstrap`.
- `styles/file-manager.scoped.scss`: `--bs-breadcrumb-divider: "›"` (the glyph only) and the bar's layout.
- Q9: the breadcrumb's own sheet repeats the divider rule as `content: var(--bs-breadcrumb-divider, "/") / ""`,
  never setting the variable on its root. Its README says the variable takes the glyph only.
- The Lit emitter imports a composed entry once.
- Rerun `compile-components`, and `cem --skip-nx-cache` for the Lit front.

### M4: owned classes (D3)
- The conformance spec, shaped like `spikes/issue-481/s3-owned-classes.mjs`, with its one exemption.
- The code snippet's `.copy-notice`: its bag, its sheet, and any spec or e2e that names `.toast`.
- The hierarchy chart's `.hierarchy-path`: its bag, its sheet, its specs.

### M5: refused names (D4–D6)
- **The popover group first:** the panel's `dialog` and `tone` inputs (manifest, `connectPopoverPanel`, its
  sheet's danger variables), and its aria spec proving `[bsPopover]` unchanged.
- `file-manager.ts`:
  - `error?` and the `rename` intent in `FileManagerDialogRequest`;
  - the `control` half of `errorFeedback` on the editor;
  - `renameOnLeave` and its context type;
  - `kind: 'name-taken'` in `FileManagerErrorEventDetail`.
- `file-manager.core.ts`:
  - the prompt's second ask with `error`, and the browser prompt's text;
  - the refused Enter's message, and clearing it;
  - `renameOnLeave` on each of the six causes, with the `'keep'` and `'commit'` fallbacks and the default
    report;
  - the message placed with `placeBeside` / `trackBeside` and closed on every end of an edit;
  - F2, the toolbar and the menu in the icons view going through the prompt.
- **Measure first:** in three engines, which signal tells `'window'` from `'blur'` inside the `focusout`
  handler (`document.hasFocus()`, or the editor still `activeElement` on the next task). Record the result
  in the PRD.
- `templates/file-manager.view.vue`: `mp-popover-panel` in the body teleport, with the message as its body.
- No `forms` and no `popover` in the file manager's manifest; the popover group installs its own part.

### M6: the tree's width (D7)
- The splitter:
  - `splitter.ts`: `initialSize`'s type, the pane's bag and style, its own `data-initial-size` (never read as a
    limit), and the basis clamped with `min(<initialSize>, 100% - <the other panes' minimum>)`;
  - `splitter.core.ts`: the first measurement adopts it, and a change applies again;
  - `splitter.component.ts`.
- The file manager: the `treeSize` model in the manifest and the core, the tree panel's `initialSize` in the
  template, and the `resizeEnd` write-back.

### M7: the custom command's context (D8)
- `file-manager.ts`: `FileManagerCustomCommandContext`, and the toolbar's and the menu's `customEnabled`.
- `file-manager.core.ts`: `runCustom`.
- Export the new type from ui-core and from the four fronts' `file-manager` entries.

### M8: demos and docs
- The Drawing library section in the three demos: `treeSize` with its readout and reset; the "Upload here"
  command; a `renameOnLeave` that keeps a refused name on `'blur'` and `'window'`.
- The file manager's README: `treeSize`; `error`; the `rename` intent; `enabled`'s context; focus after opening
  and Alt+↑; `renameOnLeave`, with a table of which answers each cause honours, the synchronous rule, and the
  `document.hasFocus()` example.
- The splitter's README: `initialSize` beside `size`.
- The breadcrumb's README: the divider is silent, and its variable takes the glyph only.
- The popover's README: the panel's `dialog` and `tone`.
- The ng demo's keymap.
- Release notes: the breadcrumb's DOM change, the new `intent`, and `renameOnLeave`.
- **Done, with one change:** the splitter, the breadcrumb and the popover have no README of their own. Their
  changes are in `CHANGELOG.md`, in the manifests' input docs, and in the breadcrumb sheet's comment. The demo
  also got a D8 e2e: "Upload here" is enabled at Home and disabled in Shared.

### M9: one sweep, one push, the PR
- **Build:** the five libraries; `compile-components-check`; `cem`.
- **Specs:** ui-core (the file manager, the splitter, the breadcrumb, the popover, the code snippet, the
  hierarchy chart, `_conformance`), the component compiler, the React behaviour specs, and the web-components
  conformance.
- **e2e (T2):** the file-manager suite in the three demos (Angular in Chromium and Firefox; React and Vue in
  Chromium, Firefox and WebKit), plus the code snippet, the hierarchy chart, the breadcrumb and the popover.
  React's `v-html` change touches every React front, so the React demo's e2e runs whole.
- Push once and open the PR (Closes #481).

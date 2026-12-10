# Plan — File manager: focus after opening a folder, one breadcrumb separator, refused names, the tree's width (#481)

PRD: [file-manager-gaps-481.md](./file-manager-gaps-481.md)

Status: **Draft, 2026-12-10.** Branch `fix/481-file-manager-gaps`, from `master` 49dad2c7c.
- The PRD comes from three read-only investigations of the source. Nothing has run in a browser yet.
- One PR here. Mercator's adoption is part of MintPlayer.Spark#819, after the release (PRD §10).
- **Left for the owner's devices:** S5's speech check with NVDA and VoiceOver.

**Tests first**, as in #479:
- M1 writes the specs of every milestone (PRD §9), and one targeted run of only those files records them red.
- Each later milestone turns its own specs green. Everything else is verified by reading and type-checking.
- The full sweep runs **once**, in M9. Push once, at the end of M9.

| Milestone | Scope |
|---|---|
| S1–S5 | Spikes (below) |
| M0 | The owner answers Q1–Q8 with the spike results, and confirms or changes D1–D9 |
| M1 | Specs written and recorded red |
| M2 | Focus after opening a folder (D1, and Alt+↑ with Q6) |
| M3 | One breadcrumb separator (D2) |
| M4 | Owned classes: the conformance spec, the code snippet, the hierarchy chart (D3) |
| M5 | Refused names: the prompt's `error`, the rename editor, rename in the icons view (D4–D6) |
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

### S5: refused names
- **Reproduce** in the demos: F2 and the Rename command in the icons view (the PRD expects nothing to happen),
  and the issue's new-folder and rename refusals.
- **Prototype:** spread `errorFeedback` onto the rename editor and render the message node (scratch). Read the
  accessibility snapshot in three engines: the description and the invalid state.
- **The owner's check**, with NVDA in Chrome and Firefox and with VoiceOver in Safari: after a refused Enter,
  with focus already in the editor, is the new description or `aria-invalid` spoken?
- **Decides:** whether D5 keeps the assertive announcement for a refused Enter, and Q3 and Q4.

## Milestones

### M0: the owner's answers
- With the spike notes, the owner answers Q1–Q8 (PRD §8). The answers go into PRD §8, and the decisions they
  change are rewritten.

### M1: specs, red
- The specs in PRD §9, in `file-manager.core.library.spec.ts`, the splitter's spec, a new
  `_conformance/owned-bootstrap-classes.spec.ts` and `tools/e2e-shared/file-manager-suites.ts`.
- Record them red with one targeted run each. From the lib folder:
  `npx vitest run --config vite.config.mts <file>`.

### M2: focus after opening (D1)
- `file-manager.core.ts`: `activate` from the content asks for focus by key; an empty folder focuses the pane;
  the wait follows S1.
- `file-manager.ts`: the content pane's bag (`role`, `aria-label`, `tabindex`).
- With Q6: Alt+↑ in `contentKeydown`.

### M3: the breadcrumb (D2)
- `templates/file-manager.view.vue`: the composed breadcrumb, and the Folders button out of the `<nav>`.
- `file-manager.ts`: the crumb bags (`active` on the current item, `aria-current` gone from its button), with no
  separator bag.
- `file-manager.component.ts`: `breadcrumb` leaves `bootstrap`.
- `styles/file-manager.scoped.scss`: the divider and the bar's layout.
- Rerun `compile-components`, and `cem --skip-nx-cache` for the Lit front.

### M4: owned classes (D3)
- The conformance spec, with the allowlist S3 settled.
- The code snippet's `.copy-notice`: its bag, its sheet, and any spec or e2e that names `.toast`.
- The hierarchy chart, as S3 decided.

### M5: refused names (D4–D6)
- `file-manager.ts`: `error?` and the `rename` intent in `FileManagerDialogRequest`; `errorFeedback` on the
  editor.
- `file-manager.core.ts`: the prompt's second ask with `error`; the browser prompt's text; the refused Enter's
  message, and clearing it; leaving the editor emits `errorReported`; F2 in the icons view goes through the
  prompt.
- `templates/file-manager.view.vue`: the message node after the editor.
- `file-manager.component.ts`: `forms` joins `bootstrap`.

### M6: the tree's width (D7)
- The splitter: `initialSize` in `splitter.ts` (the type, the pane's bag and style), `splitter.core.ts` (the
  first measurement adopts it; a change applies again) and `splitter.component.ts`.
- The file manager: the `treeSize` model in the manifest and the core, the tree panel's `initialSize` in the
  template, and the `resizeEnd` write-back.

### M7: the custom command's context (D8)
- `file-manager.ts`: `FileManagerCustomCommandContext`, and the toolbar's and the menu's `customEnabled`.
- `file-manager.core.ts`: `runCustom`.
- Export the new type from ui-core and from the four fronts' `file-manager` entries.

### M8: demos and docs
- The Drawing library section in the three demos: `treeSize` with its readout and reset; the "Upload here"
  command.
- The file manager's README: `treeSize`, `error`, the `rename` intent, `enabled`'s context, focus after opening.
- The splitter's README: `initialSize` beside `size`.
- The ng demo's keymap.

### M9: one sweep, one push, the PR
- **Build:** the five libraries; `compile-components-check`; `cem`.
- **Specs:** ui-core (the file manager, the splitter, the breadcrumb, the code snippet, the hierarchy chart,
  `_conformance`), and the web-components conformance.
- **e2e:** the file-manager suite in the three demos (Chromium and Firefox; WebKit on React and Vue), plus the
  code snippet and the hierarchy chart.
- Push once and open the PR (Closes #481).

# Plan — File manager: fixes and additions for folder-organised libraries (#479)

PRD: [file-manager-libraries-479.md](./file-manager-libraries-479.md)

Status: **M0–M11 implemented, 2026-12-10; M12 waits for the release.** Branch `feat/479-file-manager-libraries`, from `master` 3dcdf7923.
- **M11's local sweep (2026-12-10):** the five libraries build; `compile-components-check` and `cem` are
  clean; the ui-core, web-components, React, Vue and Angular file-manager, datatable and conformance specs
  pass; the file-manager e2e passes in the three demos (Chromium and Firefox, plus WebKit on React and Vue),
  and so do the axe entries. It caught three things, fixed on the branch: the shared suite looked for
  `cell`s in a grid (they are `gridcell`s), the ng smoke tests needed scoping to the first of two
  instances, and WebKit lost focus when the drawer closed on Escape (PRD D8: opening now focuses the tree).
One PR here, then one in MintPlayer.Spark (M12).
- The PRD and these specs come from three read-only investigations of the source (2026-12-10).
- **S1–S6 ran on 2026-12-10.** One note each in `docs/prd/spikes/issue-479/`, beside the static pages they
  used. They ran in Chromium, Firefox and WebKit, through the `playwright_node` MCP on the ng demo and
  Playwright scripts on the static pages. The PRD carries the results, and the specs they called for are
  written and red (four in the core spec, two in the datatable's).
- **Left for the owner's devices** (no emulator replaces them):
  - S1 on a real Android phone and iOS Safari: the drawer, the back gesture, a long press on a row, and
    scrolling a long list;
  - S6 with NVDA and VoiceOver: a linked card reads as an option.
- **M0 done (2026-12-10):** the owner answered Q1–Q8 (PRD §8). Q4 (touch drag after a hold) and Q7 (keep the query) changed the proposal; Q3 and Q8 add scope. Their specs are written and red.

**Tests first.** M1 wrote the specs of every milestone (PRD §9). They are recorded red by one targeted run
of only those files. Each later milestone turns its own specs green; everything else is verified by reading
and type-checking. The full sweep runs **once**, in M11. Push once, at the end of M11.

| Milestone | Scope |
|---|---|
| S1–S6 | Spikes (below) |
| M0 | Grill: with the spike results, the owner answers Q1–Q8 and confirms or changes D1–D20 |
| M1 | Specs written (done) and recorded red |
| M2 | The five bugs (D1–D5) |
| M3 | Columns, cell template and two-way sort (D6, D7) |
| M4 | Command icons, consumer commands, links, delete confirmation (D13–D16) |
| M5 | Uploads: `accept`, the uploads panel, drop onto a folder (D9–D11) |
| M6 | Narrow layout (D8) |
| M7 | Drag to move (D12) |
| M8 | Search across folders, item count (D17, D18) |
| M9 | Demos: the Drawing library section in ng, React and Vue (PRD §7) |
| M10 | Docs: the component README, the ng demo's integration guide and keymap |
| M11 | One verification sweep; push once; open the PR |
| M12 | MintPlayer.Spark: Mercator adopts the release |

## Spikes

Each spike is small and throwaway: a scratch spec, a static HTML page under the spike folder, or a probe
against the running demo. None of it is committed as product code.

### S1: the narrow layout, on a phone
- **Why first:** the issue asks that item 12's and item 8's touch behaviour be seen on a phone before
  they are designed.
- **Prototype** the three drawer mechanisms of D8 on the ng demo's file manager, in a scratch branch:
  (a) the tree pane gets `popover="auto"` below the breakpoint and is shown by the Folders button
  (author CSS keeps it in flow above the breakpoint); (b) a second treeview in a popover; (c) `mp-offcanvas`
  composed into the template.
- **Measure**, at 390×844 with touch emulation in Chromium and WebKit, and on a real Android phone:
  - the splitter with its first panel and divider hidden (does the px engine give the second panel 100%?);
  - focus into the drawer, Escape, light dismiss, focus return, and choosing a folder;
  - (a) only: does `popovertarget` open it with JS off; is the treeview's roving focus intact when the same
    element moves between the flow and the top layer;
  - the long press (context menu) on a row, and whether a scroll of the list still works.
- **Decides:** D8's mechanism and breakpoint, and the no-JS line in PRD §6.
- **Result** ([S1-narrow-drawer.md](./spikes/issue-479/S1-narrow-drawer.md)):
  - (a), at `36rem`, works in three engines.
  - The splitter needs CSS overrides, since its engine does not refit.
  - The core restores focus itself, because WebKit does not.
  - The Folders button stays disabled without JS.
  - Not yet on a real phone.

### S2: forwarding the consumer's cell template
- **Prototype** a `cellTemplate` slot on the file manager, rendered inside the datatable's `#cell` slot for
  column objects. Compile it (`nx run mintplayer-ui-core:compile-components`) and read the four generated
  fronts.
- **Measure:** a probe consumer in each front (Angular `<ng-template>`, React render prop, Vue scoped slot,
  Lit) renders a `.badge` per row; slot args arrive; a re-sort re-renders the right row; virtual scroll
  recycles rows without stale content.
- **Decides:** whether D6's slot works with the compiler as is, or the compiler needs a change. If it does,
  add a compiler spec for slot forwarding in the same milestone (M3).
- **Result** ([S2-slot-forwarding.md](./spikes/issue-479/S2-slot-forwarding.md)): no compiler change. The
  slot is generated in all four fronts, and it ran in Lit and React through a re-sort.

### S3: drag to move
- **Prototype** D12 in the core with `DragGesture` and `elementFromPoint`, on the ng demo.
- **Measure** in Chromium, Firefox and WebKit with a mouse:
  - hit testing over datatable rows (virtual scroll), icon cards, tree items and crumbs;
  - auto-scroll of the list and the tree near their edges during a drag;
  - no conflict with the datatable's column resize, its row selection, or text selection;
  - an OS file drag (HTML5 dnd) still reaches D11's handlers while a pointer drag is possible.
- **Decides:** D12's hit-test selector, auto-scroll, and the ghost's markup.
- **Result** ([S3-drag-to-move.md](./spikes/issue-479/S3-drag-to-move.md)):
  - one `closest()` selector serves as the hit test;
  - `user-select: none` on rows and cards (not `preventDefault`, which stops focus following a click);
  - the core swallows the click after a drag;
  - the ghost is a `popover="manual"`;
  - auto-scroll is designed but needs the code to measure.

### S4: locale and time zone over SSR
- **Measure** the ng SSR build and the React and Vue SSR demos with the server's `TZ=UTC` and the browser
  in `Europe/Brussels`, with `locale` set and `timeZone` unset, then set.
- Record what each front does on the text mismatch (Angular patches; React and Vue warn or re-render).
- **Decides:** whether `timeZone` may stay `null` by default, or the README must say "set it with SSR";
  and Q6.
- **Result** ([S4-locale-zone-ssr.md](./spikes/issue-479/S4-locale-zone-ssr.md)):
  - Angular patches silently, React regenerates the component, and Vue logs an error in production.
  - So `locale: null` means `'en'` (Q6), and the README says to set `timeZone` with SSR.
  - The demo already shows both bugs of item 4.

### S5: the uploads panel
- **Prototype** the panel in the content pane, composing the progress-bar group, at 1280 px and 390 px.
- **Measure:** the panel's height with 1, 5 and 20 uploads (scroll, not grow without bound); the progress
  bar's accessible name and value in Chromium's accessibility tree; Cancel and Dismiss reachable by Tab.
- **Decides:** D10's markup and whether the panel collapses (a summary line) past a few entries.
- **Result** ([S5-uploads-panel.md](./spikes/issue-479/S5-uploads-panel.md)):
  - The panel is bounded at `min(40%, 14rem)` and scrolls itself.
  - No automatic collapse. A `<details>` header and **Dismiss finished** are proposed as Q8; their specs
    wait for M0.

### S6: links in a listbox and a grid
- **Prototype** D15: `<a role="option" href>` cards and an `<a href>` in the name cell.
- **Measure** in three engines: click selects without navigating, double click and Enter open, middle click
  opens a tab, Ctrl/⌘+click toggles, the datatable's row keys still work with a link inside a cell. With
  NVDA (Windows) and VoiceOver (macOS, if available): a card reads as an option, not a link.
- **Decides:** D15's click handling, and whether cards stay `option`s when they carry a link.
- **Result** ([S6-links.md](./spikes/issue-479/S6-links.md)):
  - D15 holds in three engines.
  - New: the name link is `tabindex="-1"`, and the datatable gives focus back to the row after a click
    inside it (M4, with its own spec).
  - Not yet heard with a screen reader.

## Milestones

### M1 — specs (done; recorded red 2026-12-10)
- Written: the files in PRD §9.
- Recorded with `npx nx test mintplayer-ui-core -- file-manager` and
  `npx nx test mintplayer-web-components -- mp-file-manager`. The file filter does not reach vitest
  through the Nx target, so both ran their whole suite; that showed nothing else breaks.
  - ui-core: 83 failed, all in the four file-manager files (51 core, 29 helpers, 3 existing tests that
    moved to the new API); the other 206 files pass.
  - web-components: 8 failed, all in the two file-manager files (7 of 8 new, 1 existing test moved to the
    new API); the other 67 files pass.
  - Some new tests already pass: they guard refusals (drag onto a file, a folder into itself, a
    touch drag) that hold today because the feature is absent. They start to mean something in their
    milestone.
- ng e2e, run from `apps/ng-bootstrap-demo-e2e` as `npx playwright test e2e/file-manager.spec.ts
  --project=chromium` (about 3 minutes, most of it the production build): the three smoke tests pass, and
  the three regressions fail on their own assertions. Paste stays enabled inside the cut folder, New
  folder stays enabled in the read-only Documents, and under Modified descending `notes.txt` and
  `resume.pdf` come before the folders.
- Locator note for every e2e here: a datatable column header's accessible name includes its CSS sort
  arrows ("↑ Modified ↓"), so the specs find a header by its sort button, not by an exact header name.
- The shared suite cannot run before M9 (its demo section does not exist).
- The ng demo's "Documents read-only" switch now also sets `paste: false` (the regression e2e needs it).
- After the spikes: four core specs (S1, S3) and two datatable specs (S6) were added. They were recorded red
  with one run of only those files: 55 core failures and 1 datatable failure; the datatable's other spec
  passes because it guards today's behaviour.
- **For targeted runs from M2 on**, run vitest from the library with its own config. It runs only the named
  files, in seconds:
  `cd libs/mintplayer-ui-core && npx vitest run --config vite.config.mts file-manager/src/<file>.spec.ts`.

### M2 — the five bugs (D1–D5)
- `insideSources`, `sameName`, the `fileManagerCommands` context object, the target folder's flags,
  `OperationFlags.upload`, folders first with the collator, `locale`, `timeZone`, `formatDate`,
  `formatSize`, `uploadNameOf`, `nameComparison`; rename and New folder refuse a sibling's name (Q3, `messages.nameTaken`).
- Manifest: the new inputs (`locale`, `timeZone`, `nameComparison`, `uploadNameOf`).
- Green: the D1–D5 specs; the ng regression e2e.

### M3 — columns and sort (D6, D7)
- `columns`, `FileManagerColumnDef`, `fileManagerColumns(messages, columns)`, rows' texts for column
  objects, sort by `value`, the `cellTemplate` slot (S2), `sortColumns` as a model.

### M4 — commands, icons, links, delete (D13–D16)
- `icon` on actions and menu items; `commands` and the `command` output; `hrefFor`, the name-cell link and
  linked cards (S6); `deleteConfirm(nodes)` and the dialog `intent`. The datatable gives focus back to the row after a click inside it (S6; its spec is in `datatable.core.spec.ts`).

### M5 — uploads (D9–D11)
- `accept`, `acceptsFile`, `errorReported` `rejected`; the uploads panel (S5), `uploadCancel`,
  `reportUploadProgress(id, update)`, `UploadEntry.name` / `.phase` / `'cancelled'`; drop onto a folder
  row, card or tree item. The panel header: `<details open>` summary and Dismiss finished (Q8).

### M6 — narrow layout (D8)
- The container query, the Folders button, the drawer (S1), focus handling.

### M7 — drag to move (D12)
- The pointer drag (S3), the ghost, the drop-target mark, the refusals, Escape. Touch drag after a hold (Q4): the long press moves from touch events onto the pointer gesture, and a non-passive `touchmove` stops the pan once the hold fires; needs the real-phone check.

### M8 — search and count (D17, D18)
- `searchScope` (`'all'`: the open folder and below; a kept query narrows when a folder hit opens, Q7), the Location column, the folder item count.

### M9 — demos
- The Drawing library section (PRD §7) in `apps/ng-bootstrap-demo`, `apps/react-bootstrap-demo` and
  `apps/vue-bootstrap-demo`: one fixture, copied per demo as the tile-manager demos do.
- Callers of the shared suite: `apps/ng-bootstrap-demo-e2e/e2e/file-manager-library.spec.ts`,
  `apps/react-bootstrap-demo-e2e/src/file-manager-library.spec.ts`,
  `apps/vue-bootstrap-demo-e2e/src/file-manager-library.spec.ts` (written in M1).
- The ng demo's existing section: bind `[locale]` to its language switch; move its own upload list onto the
  component's panel.

### M10 — docs
- The README's inputs table, the narrow-layout width warning (PRD D8), the keymap (drag to move = Cut and
  Paste), the demo's integration guide (columns, commands, links, uploads).

### M11 — sweep, push, PR
- Builds: `mintplayer-ui-core`, `-web-components`, `-ng-bootstrap`, `-react-bootstrap`,
  `-vue-bootstrap`; `compile-components-check`; `cem --skip-nx-cache`.
- Specs: ui-core and web-components file-manager, datatable and conformance; the three demos' file-manager
  e2e in Chromium and Firefox (WebKit on React and Vue); the axe suites' file-manager entries.
- Push once; open the PR against `master`.

### M12 — MintPlayer.Spark
- In a session opened in `C:\Repos\MintPlayer.Spark`, after the release: Mercator adopts the inputs (PRD §10).

# S1: focus after opening a folder (#481)

Run 2026-12-10 on `fix/481-file-manager-gaps` (master 49dad2c7c), headless, in Chromium, Firefox and
WebKit, against the dev servers of the three demos (Drawing library section). Script:
[`s1-focus.mjs`](./s1-focus.mjs). "With D1" scenarios apply the PRD's D1 inside the page (a keydown or
dblclick listener focuses the new folder's first entry once the old entries are gone, or the content pane
when it is empty), without changing the core.

## The defect, reproduced (9 of 9 engine × demo pairs)

| Open | Focus after |
|---|---|
| Enter on a folder row (list) | `<body>` everywhere |
| Double click on a folder row (list) | `<body>` everywhere |
| Enter on a folder card (icons) | `<body>` everywhere |
| Double click on a folder card (icons) | `<body>` in Angular and Vue; **React does not open the folder at all** (below) |

The issue's scenario: cut Antwerpen, select the empty Imports, Enter, Ctrl+V. Today nothing is pasted in
any pair; Tab from `<body>` goes to the page's first snippet button.

## When the new entries exist

| Front | New rows/cards present at | Old rows still present at the next microtask |
|---|---|---|
| Angular | the first animation frame (WebKit: the next task) | **yes** |
| React | synchronously (Firefox: the next microtask) | no |
| Vue | synchronously (Firefox: the next microtask) | no |

- Every front is done within one frame, so `whenRendered`'s six frames are enough and no
  `MutationObserver` is needed.
- **Angular still shows the old rows right after the event.** A "focus the first row" query at that moment
  would focus a row that is about to be removed. So D1 must wait for the new folder's first entry **by
  key** (`tr[data-row-key="<id>"]`, `.icon-card[data-node-id="<id>"]`), as the PRD says.

## D1, emulated (9 of 9)

- **A folder with entries:** focus lands on its first row within one frame. Space selects it and F2 opens the
  rename editor: the shortcuts work again.
- **An empty folder:** the content pane, given `tabindex="-1"`, `role="region"` and the folder's name, gets
  focus within one or two frames. Ctrl+V then pastes Antwerpen into Imports in every pair. Tab goes on to
  the list's first header button (Firefox: the datatable's scroll container, which Firefox makes focusable).
- The pane's accessibility snapshot: `region "Imports"` with the grid inside. It also holds "1 row selected".
  That first looked stale, but it is the datatable's live announcer from the selection click just before,
  which clears itself after 1.5 s (`announce/src/announcer.ts:12`, `:42`). Not a defect (corrected in M0).

## Opening from the breadcrumb or the tree (the issue did not check these)

- **The tree:** focus stays on the clicked tree row in every pair.
- **A crumb:** focus stays on the clicked crumb in Chromium and Firefox. WebKit does not focus a clicked
  button at all (platform behaviour, same as before #481), so focus is on `<body>` or the page there.

## Found on the way: React's icons ignore double clicks

- In the React demo, a double click on a card's icon, or on a list row's icon, does nothing. A double click on
  the name works. Same in all three engines.
- **Cause:** every `v-html` node is rewritten on every render in React. One click on a list row replaced 22
  SVGs. The press lands on an SVG `path` that is replaced before the release, so the first click never
  fires, and with it no `dblclick`.
- React 19.2.8 writes `innerHTML` whenever the `dangerouslySetInnerHTML` object is a new one
  (`react-dom-client.development.js`, `setProp`, "dangerouslySetInnerHTML"). The compiler emits a new
  `{ __html }` object per render (`mintplayer-component-compiler/src/templates/emit-react.mjs:222`).
- That one emitter line produces every `v-html` of every React front, so all of them rewrite their nodes on
  each render. Measured only in the file manager (toolbar, rows and cards). Angular and Vue keep the nodes.

## Decides

- D1's wait: `whenRendered` by the new first entry's key; six frames are plenty.
- Q7: the content pane works for an empty folder in every front and engine, and Mercator's side asked for
  exactly that (any target inside the content pane).
- A new decision for the React emitter (PRD D10).

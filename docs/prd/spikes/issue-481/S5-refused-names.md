# S5: refused names and icons-view rename (#481)

Run 2026-12-10 in the Angular demo (Drawing library section), Chromium, through the Playwright MCP browser.
The refusals are core logic, the same in every front.

**The screen-reader check (the owner, 2026-12-10).**
- **Setup:** NVDA in Firefox and in Chrome. A console snippet caught Enter in the rename editor before the file
  manager did, so nothing was committed or announced. It only set `aria-invalid`, `aria-errormessage` and
  `aria-describedby` on the focused editor, pointing at a message node at the end of `<body>`.
- **Result:** on Enter, with focus already in the editor, NVDA spoke the change in both browsers. So D5 drops the
  assertive announcement of a refused Enter.
- VoiceOver was not tested.

## Today

**New folder named like a sibling folder** (the prompt answered `Imports`):
- the prompt comes back with the refused name as its default;
- the message "An item named Imports already exists here." goes to the `role="alert"` region, assertively.

**Rename in the list, refused** (Imports → Shared):
- *Enter:* the editor stays open and focused, keeping the typed value. The input has no `aria-invalid` and no
  description. The only trace is the same assertive alert, which clears itself.
- *Blur* (`commitRename(…, fromEnter: false)`, `file-manager.core.ts:426-435`): the rename is given up, the
  editor closes, and the alert is all that is left. Nothing reaches `errorReported`.

**Rename in the icons view: dead.** The owner's issue comment (2026-12-10) confirms it.
- F2 on a selected card: no editor.
- The toolbar's Rename is enabled, but a click opens nothing: no editor and no prompt.
- `beginRename()` sets `renameTarget` and waits for `.rename-input`, which only the list's row template
  renders.

## The message on the editor (D5), emulated

The `errorFeedback()` contract was set on the open editor by hand: `aria-invalid="true"`, `aria-errormessage`,
`aria-describedby` → a message node after the input.

- **Accessibility tree (Chromium, CDP):** textbox "New name for Imports", description "There is already a
  folder named "Shared".", `invalid: true`. So the contract works on the editor.
- **Where the message can sit.** Each of the four obvious places fails:

| Placement | Measured |
|---|---|
| After the input, in the name cell (`span.row-cell`, `inline-flex`) | It takes the cell's width and squeezes the input to a sliver. |
| Bootstrap's `.invalid-tooltip` in the cell (cell made `position: relative`) | Clipped: the cell (`td.text-nowrap`) has `overflow: hidden`. |
| The same tooltip with the cell's overflow released | Not hit-testable: at its position the tree pane is on top. `bs-datatable` is the next clipping box (`overflow` set), so under the last visible row it would be cut too (inferred, not measured). |
| Wrapped under the input, the row growing | The row grows from 46 to 102 px. The list is a virtual window with a fixed `itemSize` (`datatable.ts:693`), so every row below shifts and the scroll range is wrong by the growth. |

- **Contrast:** `.invalid-feedback`'s colour on the selected row's primary background measures
  rgb(234, 134, 143) on rgb(13, 110, 253), about **1.8 : 1**. WCAG AA needs 4.5 : 1, and the row being
  renamed is always the selected one.

## Decides

- D6 (icons-view rename through the prompt, `intent: 'rename'`) holds. The owner asked for exactly that.
- D5 holds for the contract (`errorFeedback` on the editor, focus stays there), but **not for where the
  message is drawn**. A new question, Q10. The recommendation: a `popover="manual"` in the top layer, placed
  under the editor by the core, as the drag ghost already is (#479 S3, `file-manager.core.ts:1117`). That
  means no clipping and no row growth, and the message has its own colours. It stays in the same document, so
  the IDREFs resolve. The alternatives are a message line outside the list, or a row that grows.
- `.invalid-feedback`'s colour cannot be used on a selected row, whatever the placement. The message gets the
  danger "subtle" pair (`--bs-danger-bg-subtle` / `--bs-danger-text-emphasis`), which Bootstrap tunes for
  4.5 : 1 in both themes.

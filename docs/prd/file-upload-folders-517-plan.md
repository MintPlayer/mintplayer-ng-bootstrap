# Plan — File upload: folders, dropped or chosen (#517)

PRD: [file-upload-folders-517.md](./file-upload-folders-517.md)

Status: **Implemented, 2026-12-22. Open: S5 and M8, by hand.** Branch `feat/file-upload-folders-517`, from `master` at `1c01049b0`. One pull request for
everything. Tests first. The sweep runs once, at the end. Push once.

| Milestone | Scope | Done |
|---|---|---|
| S1 | A real drop against a choice: files, paths, batches, items after the handler (Chromium; choices in three engines) | yes |
| S2 | Speed with 5,000 files, a 3 GB file, a path over 260 characters, files that vanish | yes |
| S3 | A made-up drop, clearing the input, and what a form submits, in three engines | yes; WebKit crashes on a folder submit |
| S4 | Two buttons over one stretched input, in three engines | yes |
| S5 | By hand, automating it failed: a real drop in Firefox and Safari, a folder submit in Safari, a long path through the real dialog. Doesn't block | open |
| M0 | Q1–Q3 answered (PRD §7) | yes |
| M1 | Specs: `read-entries.spec.ts`, the core's, the aria spec, the reattach row (written with the code, not red first) | yes |
| M2 | `read-entries.ts` (D1–D4) | yes |
| M3 | Core: `path`, `folders`, `listed`, `reading`, the outputs, the announcements, `index` (D5–D10, D13) | yes |
| M4 | Manifest, template, sheet (D11, D12); compile the fronts | yes |
| M5 | Demos in Angular, React and Vue, with a line on Chrome's question before a chosen folder; the snippet | yes |
| M6 | e2e, the core's doc comment, the manifest's `doc`, `CHANGELOG.md` | yes |
| M7 | Sweep and pull request: `compile-components-check`, `codegen`, `cem`, the ui-core, Lit, Angular, React and Vue unit and conformance specs, the file-upload e2e | |
| M8 | The owner: S5 on the demo page, a phone, a screen reader | |

## What each milestone changes

Paths are under `libs/mintplayer-ui-core/file-upload/src/`.

**M2** (`read-entries.ts`, exported from `index.ts`). `takeEntries` makes one pass over `items`: skip strings, keep folder
entries, and call `getAsFile()` for the rest. `readEntries` returns arrays per entry and joins them, so the order is the
tree's. Every failure becomes a path in `unreadable`; nothing rejects.

**M3** (`file-upload.core.ts`):
- `toUploads` takes `{ file, path }[]` instead of a `FileList`. It is public, without callers outside the core.
- `add` takes the found files and the unreadable paths, and reads `api.state().files` when it runs.
- `onDrop`: with `folders`, `takeEntries` before anything asynchronous. No folder among them: `add` at once.
- `onChange` serves both inputs, since both carry `data-file-upload-input`.
- `connectFileUpload` filters the rows with `listed`, and gains the folder input, its label and `aria-busy`.

**M4**: `v-if="view.folder"` around the second input and label. The bag has `webkitdirectory: ''`, never `true`: React
passes it on as it is, and it isn't in the bridge's list of boolean attributes. The input follows the first in the DOM, so
Tab goes from files to folder. Two rules in the sheet, `.browse-files` and `.browse-folder`, replace the one for `.btn`.

## S5, by hand

On the demo page, with `folders` on and a folder that holds a hidden file, an empty folder and more than 100 files:

Firefox was tried through Marionette, with the hook its own tests use (`mozSetDndFilesAndDirectories`): the tab crashed,
with the folder made in the page's process and in the parent's. Safari doesn't run here.

1. Firefox and Safari: drop it, then choose it. The counts and the paths must be equal.
2. Safari: submit a named upload with a folder chosen. The spike's WebKit page crashed there, on Windows and on Linux.
3. Chrome or Edge on Windows: choose a folder with a path over 260 characters. Is the file missing without a word?

If 2 fails in a real Safari, leave the `name` off the folder input there and say so in the docs. If 3 is so, a sentence in the
docs is all the component can do.

## Traps

- **`await` before `webkitGetAsEntry()`** loses every item but the first. Take them all in one synchronous pass.
- **Two `readEntries()` calls at once on one reader**: an error in Chromium, an empty batch in Firefox, which looks like
  the end of the folder.
- **`fullPath` starts with `/`; `webkitRelativePath` doesn't.**
- **Never take a dropped file's path from `webkitRelativePath`.** It is empty in Chromium, and probably not in Firefox.
- **jsdom has no `DataTransfer`, no `DragEvent` and no entries.** The specs make their own; let the made-up reader refuse
  overlapping calls, or a spec can't catch that mistake.
- **The core spec uses fake timers.** A walk resolves in microtasks, so `await` it; don't wait on a timer.
- **A made-up drop can't hold a folder.** Only CDP can, so that e2e is Chromium only.
- After a core or template change, rerun `nx run mintplayer-ui-core:compile-components`; after the sheet, `codegen`; after the
  Lit inputs, `nx run mintplayer-web-components:cem --skip-nx-cache`.

# PRD — File upload: folders, dropped or chosen (#517)

Issue: [#517](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/517) · Plan:
[file-upload-folders-517-plan.md](./file-upload-folders-517-plan.md) · Status: **Implemented, 2026-12-22.** Spikes S1–S4 are
done; S5 is tried and still needs a person at a desktop. Q1–Q3 are answered in §7.

## 1. The problem

Mercator (MintPlayer.Spark#928) takes a survey as the field controller writes it: a project folder with `<job>.job` files,
and beside each a `<job> Files` folder with scans among hundreds of photographs. The user should hand that over in one
gesture: drop the `.job` with its folder, drop the project folder, or choose the project folder with a button.

`file-upload` can do none of the three:

- A drop reads only `dataTransfer.files`. A folder is one entry there, a `File` with the folder's name and size 0 (measured
  in Chromium, S1). Today that becomes a row, so the user sees an empty file and the contents are lost.
- No input has `webkitdirectory`, so a folder can't be chosen.
- `FileUpload` has no path, and every file becomes a row.

## 2. What it looks like to an app

```html
<bs-file-upload folders [(files)]="files" [listed]="isSurveyFile"
  (filesDropped)="read($event)" (filesUnreadable)="warn($event)" />
```

```ts
isSurveyFile = (upload: FileUpload) => /\.(job|rwcx)$/i.test(upload.path);
```

| New | Type, default | What it is |
|---|---|---|
| `FileUpload.path` | `string` | The place below what was dropped or chosen: `project/a Files/scan.rwcx`. A file on its own: its name |
| `folders` | `boolean`, `false` | The folder button, and drops that are walked |
| `listed` | `((upload: FileUpload) => boolean) \| null`, `null` | Which files get a row. `null`: all |
| `browseFolderCaption` | `'Browse for a folder'` | The second button |
| `folderInputLabel` | `'Choose a folder to upload'` | The accessible name of the second input |
| `readingFolderCaption` | `'Reading the folder…'` | Replaces the drop caption during a walk |
| `folderAddedAnnouncement` | `(name, count) => string` | Announced when the gesture is one folder and nothing else |
| `filesUnreadable` (output) | `string[]` | The paths that couldn't be read, once per gesture |

With `folders` off, only `path` is new.

## 3. What the spikes and the research showed

Measured, on Windows and in Playwright's Linux image, with Chromium 151, Firefox 153 and WebKit 26.5
([spikes](./spikes/issue-517/)):

- **The same paths both ways.** For a project of 256 files, a real drop in Chromium and a choice gave exactly the same set,
  hidden files, `Thumbs.db`, spaces, `é`, `#` and `%` included. `entry.fullPath` without its first `/` equals
  `webkitRelativePath`. An empty folder gives nothing in either.
- **The entries must be taken at once.** After the handler `dataTransfer.items` was empty. `readEntries()` gave 100 at a
  time, and a second call on a reader that is still reading failed with `InvalidStateError`.
- **Walking is quick and reads no file.** 5,000 files took 2.2–2.3 s one at a time and 1.0–1.7 s in parallel. A
  folder with a 3 GB file took 4 ms.
- **Paths too long for Windows can't be read.** A dropped one failed with `NotFoundError` on the folder where the path got too
  long. **A chosen one was missing without any error**, so the component can't report that one. (Choosing went through
  Playwright; the real dialog wasn't tried.) On Linux both came through.
- **A drop made up in script has no entry in Chromium** (`webkitGetAsEntry()` is `null`); Firefox and WebKit give one. A
  `null` entry of kind `file` still has its `File`.
- **Two buttons work** over the stretched input, in all three engines: each opens its own input, a click elsewhere in the
  zone opens the files input, and the focus ring shows on the right button.
- **A form submits the relative path as the file name** in Chromium and Firefox (`a Files/SdeDatabase.rwi/scan.rwcx`).
  WebKit's page crashed on submitting a folder, and not on a plain file, on Windows and on Linux. Whether Safari does that
  is unknown (S5).

Read in the engines' sources, not measured:

- Safari skips hidden files, both ways (for a choice this was measured too, in WebKit on Linux: 254 files of 256). So a file set can differ between browsers, though hardly for a survey.
- Firefox gives `readEntries()` everything at once, and answers an overlapping call with an *empty* batch. Reading one
  batch after another is therefore required, not only tidy: an overlap would look like the end of the folder.
- Firefox probably fills `webkitRelativePath` on dropped files. Hence D2: a drop's path always comes from the entry.
- Choosing an empty folder fires `cancel` in Chromium and Safari, and `change` without files in Firefox.
- Choosing a folder works from iOS 18.4 and Chrome 132 on Android. Older Android Chrome has the property but picks files,
  so support can't be detected.

## 4. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | The walk is a module of its own, `file-upload/src/read-entries.ts`: `takeEntries(dataTransfer)`, synchronous, and `readEntries(taken, signal)`, which resolves to `{ found: { file, path }[], unreadable: string[] }`. `listFiles` does the same for a `FileList`. No component state in it. | It can be tested with made-up entries, and the file manager (its own drop code, no folders) can use it later. |
| D2 | A dropped file's path is `fullPath` without the first `/`; a chosen one's is `webkitRelativePath`, or the name when that is empty. No Unicode normalisation. | Equal in S1. A changed path would no longer match what is on the disk or in the `.job`. |
| D3 | A dropped item that isn't a folder is taken with `getAsFile()` in the handler. Only a drop with a folder is asynchronous. | A drop of plain files stays synchronous, as today. It also covers Chromium's `null` entries. With no `webkitGetAsEntry` at all: `dataTransfer.files`, as now. |
| D4 | One reader reads its batches one after another. Different folders and files are read in parallel. The result is put together in the order of the tree, whichever read ends first. | Twice as fast at best, and the order doesn't depend on timing. |
| D5 | **`files` holds everything found; `listed` only decides what has a row.** `filesDropped` gives the same: every file of the gesture. | Nothing found can be lost, whichever of the two an app uses, and a filter that changes later shows the right rows. No second output to join. |
| D6 | One `filesDropped` per gesture, after the whole walk. The new files are added to the list as it is *then*, not as it was at the drop. | The app may have changed the list during the walk. |
| D7 | `filesUnreadable` is an output of its own, emitted just before `filesDropped` in the same task, and only when there is something to tell. A folder that fails halfway keeps what it gave, and its own path is reported. | `filesDropped` keeps its payload. An app that handles the files already knows what is missing. The component shows no message of its own. |
| D8 | State `reading: number`, the walks under way. Above 0 the zone has `aria-busy="true"` and shows `readingFolderCaption`. A second gesture is accepted meanwhile, and has its own emit when it is ready. | Refusing a drop for a second or two would lose it. |
| D9 | The announcement: `folderAddedAnnouncement(name, count)` when the gesture is exactly one folder and nothing else, with 0 for an empty one ("No files found in …" by default, and nothing at all when the folder couldn't be read); otherwise the announcements there are. `count` is every file, listed or not. | "120 files from a Files" would be wrong when the `.job` beside it is one of them. |
| D10 | A walk that outlives its attach is abandoned: it checks `api.signal` after the wait, before `setState`, `emit` **and `announceToPage`**. The disposer sets `reading` to 0. | CLAUDE.md, "An attach lives until it is torn down". `announceToPage` isn't guarded by the api. A drop can't be redone by the next attach. |
| D11 | A second native input, `.dropzone-folder-input`, hidden visually inside the zone, with its own label. The focus rule becomes one per pair. It renders only with `folders`. | A second stretched input would cover the first and take its clicks. |
| D12 | The folder input has the same `name`. Hydrated, an unnamed one is cleared after a choice, as the files input is. | No-JS tier 1: the form submits both. A server then gets paths as file names, and an empty part for the input that wasn't used; the docs say so. |
| D13 | `index` of a new file is the highest in the list + 1, not the length of the list. | An existing bug in the function that changes anyway: after an app removes a row, the next file gets an `index` that is taken, and `index` is the row's key. |

## 5. Not in this pull request

- Cancelling a walk, progress of a walk, a limit on the number of files. Mercator's plan asks for none of them.
- Folders in the file manager.
- `accept` and `multiple` on a drop. Neither is applied to a drop today, and that stays so.
- `showDirectoryPicker` and `getAsFileSystemHandle`: Blink only.

**Without `listed`, a folder of 5,000 files gives 5,000 rows.** The docs and the demo say so; there is no hidden limit.

## 6. Tests

**Unit, `read-entries.spec.ts`** (made-up entries): nested folders; 250 entries in batches of 100; a reader that refuses an
overlapping call; the order when reads end out of order; an entry whose `file()` fails; `readEntries()` failing on the first
and on a later batch; string items; `null` entries; no `webkitGetAsEntry`.

**Unit, `file-upload.core.spec.ts`:** a file beside a folder; the same `path` dropped and chosen; `listed` leaves out the
row and not the file; one emit per gesture; two gestures at once; the list changed during a walk; `filesUnreadable` before
`filesDropped`, and alone when nothing could be read; an empty folder; the announcements; `disabled`, and `folders` off, as now;
an `index` after a removal; a disposal during a walk, with no announcement after it.

**`reattach.spec.ts`:** a row with `transient: { reading: 1 }`, `idle: { reading: 0 }`.

**`file-upload.aria.spec.ts`:** both inputs' names, `aria-busy`, and no folder input without `folders`.

**e2e** (new; no demo e2e project covers file-upload now): choosing a folder with `setInputFiles(<folder>)`, and in Chromium a
real drop through CDP's `Input.dispatchDragEvent`, as the spike does.

## 7. Questions, answered 2026-12-22 (Mercator, passed on by the owner)

| # | Question | Answer |
|---|---|---|
| Q1 | `path` as a required property breaks code that builds `FileUpload` objects itself. In this repo that is only specs; in Spark only a spec that casts to `any`. By the changelog's rule a breaking change makes ui-core and web-components a major. | **Required**, as the issue asks, and named as breaking in the changelog. Optional would make every reader handle an `undefined` that never comes. |
| Q2 | D5: the unlisted files are in `files` too. The issue leaves the choice open. | **Yes.** |
| Q3 | Mercator's first gesture (the `.job` with its folder) is announced as "Added 120 files", without the folder's name (D9). | **Yes.** The folder is named only for a single folder with nothing else. An app can override `filesAddedAnnouncement`. |

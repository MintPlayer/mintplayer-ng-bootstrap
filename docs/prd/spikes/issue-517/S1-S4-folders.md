# S1–S4 — Folders, dropped and chosen (#517)

Run on Windows 11 on 2026-12-22, with Playwright 1.62.1: Chromium 151.0.7922.34, Firefox 153.0, WebKit 26.5.

```
node docs/prd/spikes/issue-517/probe.mjs <an empty work folder>     # S1-S3
node docs/prd/spikes/issue-517/probe-zone.mjs                       # S4
```

`probe.mjs` makes its own files in the work folder. A real folder drop goes through CDP's `Input.dispatchDragEvent`, so
**only Chromium's drop was measured**. Playwright's WebKit on Windows is not Safari. "Chosen" is `setInputFiles(<folder>)`,
not the browser's own dialog.

The same probe ran in `mcr.microsoft.com/playwright:v1.62.1-noble` (Linux). It differs in three places, noted below as
"Linux"; everything else was the same.

## S1 — Do a drop and a choice give the same files and paths?

Yes, in Chromium. The project holds 256 files in nested folders, with `.hidden`, `.dot/inside.txt`, `Thumbs.db`,
`é #1 100%.txt`, 250 photographs and an empty folder.

| | Result |
|---|---|
| Chosen, in each of the three engines | 256 files, the same paths. Linux: 254 in WebKit, which skips `.hidden` and `.dot` |
| Chosen but not dropped | none |
| Dropped but not chosen | only `loose.job`, which was dropped beside the folder |
| `dataTransfer.files` for the folder | one `File`, `project`, size 0 |
| `dataTransfer.items` after the handler | 0 |
| Batches | 7, 1, 2, 1, then 100, 100, 50 |
| `webkitRelativePath` of dropped files | empty |
| Two `readEntries()` at once on one reader | the second fails, `InvalidStateError` |

## S2 — Speed and failures (Chromium)

| | Result |
|---|---|
| 5,000 files in 50 folders, one at a time | 2,301 and 2,241 ms |
| The same, in parallel | 1,049 and 1,744 ms |
| A folder with a 3 GB file | 4 ms |
| A file and a folder removed between the drop and the read | `NotFoundError` for each; the rest came |
| A path over 260 characters, dropped | `NotFoundError` on the folder where the path got too long |
| The same, chosen | the file is missing, without an error. Linux: both the dropped and the chosen one are there |

Two runs only (and one on Linux, in Docker: 8,141 and 4,797 ms), so the times show the order of size and no more.

## S3 — Script, clearing and forms

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| `webkitGetAsEntry()` in a drop made in script | `null` | an entry | an entry |
| `getAsFile()` in the same drop | the file | the file | the file |
| Files readable after `input.value = ''` | yes | yes | yes |
| File names in a submitted form | relative paths | relative paths | **the page crashed**, every time, also on Linux |
| The same form with a plain file | its name | its name | its name |

The input that wasn't used is submitted too, as one part with an empty file name.

## S4 — Two buttons over one stretched input

In all three engines: the files button and a click elsewhere in the zone open the files input, the folder button opens the
folder input, and Tab goes from one to the other with the focus ring on the matching button only.

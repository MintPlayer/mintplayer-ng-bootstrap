# S5: the uploads panel (D10)

Measured 2026-12-10 on `S5-uploads-panel.html` in Chromium, Firefox and WebKit (Playwright 1.62.1).
The page models a 480px content pane (the demo's height) and the panel at its bottom. The panel holds
one entry per upload: name, Cancel or Dismiss, a Bootstrap progress bar and a status line. Its CSS:
`flex: 0 1 auto; max-height: min(40%, 14rem); overflow-y: auto`, with the list keeping `min-height: 6rem`.

## Results

| Uploads | List height | Panel height | Panel scrolls |
|---|---|---|---|
| 1 | 410–413px | 67–70px | no |
| 5 | 279px | 201px | yes |
| 20 | 279px | 201px | yes |

- The same at 1280px and 390px wide. An entry is 58–61px tall, since a long name ellipsizes and the
  button stays on its line.
- **Keyboard:** each entry's button is a tab stop, so 20 uploads add 20 stops before the next control.
  Focusing the last button scrolls it into the panel's view in all three engines. Firefox also stops on
  the scrolling panel itself (Firefox makes scroll containers focusable); Chromium and WebKit do not,
  because the panel has focusable children.
- **Accessibility tree (Chromium, CDP):** `region "Uploads"`, then one `progressbar` per entry named by the
  file name, with `valuenow` 40 and no `valuetext`.

## What it settles

- **The panel is bounded, not collapsed:** `max-height: min(40%, 14rem)` and its own scroll. The list
  always keeps at least 279px of a 480px pane, at any number of uploads.
- **No automatic collapse.** Collapsing past N entries would move or remove the buttons a keyboard
  user is about to reach. Instead:
  - a header line, "Uploads" plus a count ("3 of 20 done"), as a native `<details open>` summary, so the
    user can fold the panel without script, and the core keeps no extra state;
  - one **Dismiss finished** button in that header removes every done, failed and cancelled entry at once.
    That caps the tab-stop cost after a big drop.
  The PRD gains the two strings (`messages.uploadsSummary(done, total)`, `messages.dismissFinished`)
  and `data-fm-uploads-dismiss-all`. Raise it at M0 as part of D10, since it adds to the issue's scope.
- **The progress bar is the progress-bar group, named by the file** (its `label` input). During a `phase`
  ("Converting…") the bar is indeterminate (no `aria-valuenow`) and the phase is the status text. The
  status line is not also put in `aria-valuetext`: one message, one channel.
- **D10's markup holds:** a `region` labelled `messages.uploads`, a list, and per entry name, action,
  bar and status.

# S6: links in a listbox and a grid (D15)

Measured 2026-12-10 on `S6-links.html` in Chromium, Firefox and WebKit (Playwright 1.62.1, Windows),
with a mouse and the keyboard. The page's handlers do what D15 proposes. The grid replica keeps the
datatable's rule that row keys work only while the row itself has focus (`datatable.core.ts`
`onKeydown`: "Keys from a control inside the row operate that control, not the row").

## Results

| Check | Chromium | Firefox | WebKit |
|---|---|---|---|
| Plain click on a card selects it, no navigation | yes | yes | yes |
| Ctrl+click toggles the card, no new tab | yes | yes | yes |
| Middle click: `auxclick`, new tab, selection unchanged | yes | yes | **navigated the same tab** (see below) |
| Double click: two selecting clicks, then open, no navigation | yes | yes | yes |
| Enter on a card: open, and the link does not fire (keydown `preventDefault`) | yes | yes | yes |
| Mouse drag on a card or name link with `draggable="false"`: no `dragstart` | yes | yes | yes |
| Click on the name link **without** focusing the row: focus stays on the link, ArrowDown ignored | yes | yes | yes |
| Click on the name link, handler focuses the row: ArrowDown moves to the next row | yes | yes | yes |
| Tab from a row leaves the grid (the `tabindex="-1"` links are no tab stops) | yes | yes | yes |
| Accessibility tree (Chromium, CDP): a card is `option`; the name link in a cell is `link` inside `gridcell` | yes | – | – |

WebKit's middle click is Playwright's Windows WebKit port, not Safari: it has no tabs to open. The e2e
suite must not assert a middle click there.

## What it settles

- **D15 click handling holds as proposed.** A plain or Ctrl/⌘ left click is `preventDefault`ed and selects
  or toggles. The middle button is left to the browser. Enter is handled on keydown with `preventDefault`.
  Double click opens.
- **Cards stay `option`s** when they carry `href`: Chromium exposes `option`, and ARIA in HTML allows `option`
  on `a[href]`.
- **New: the name link is `tabindex="-1"`**, or every row adds a tab stop and the grid loses its single one.
  The core spec's `nameLink` bag expectation gains it.
- **New: a click inside a row must leave focus on the row.** Otherwise the datatable's keymap goes dead
  until the user clicks elsewhere. This is best done in the datatable, since any consumer with a link in a
  cell hits it: after a row click, if focus landed on an element inside the row that is not a tab stop
  (`tabIndex < 0`), focus the row. That keeps the file manager out of the datatable's DOM. It needs a
  datatable spec in M4.
- `draggable="false"` on both links is confirmed. Without it the native link drag would cancel D12's
  pointer drag (S3).

## Not measured

- NVDA and VoiceOver (owner's check): a card should read as an option with its selection state, not as a
  link.

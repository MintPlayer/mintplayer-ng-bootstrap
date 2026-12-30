# S6 — SVG, PNG and print

2026-12-30, Playwright's Chromium, Firefox and WebKit on Windows. [`export/probe.mjs`](./export/probe.mjs) draws a chart as SVG on a canvas and reads
the pixels back: a block and a line, text, a web font, dark colours, and one block with HTML in a `foreignObject`.

**Yes, with two rules: load the SVG from a `data:` URL, and flatten positioned HTML first.**

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| Real SVG only, from `data:` or `blob:` | right | right | right |
| A web font as `data:` inside the SVG | right | right | right |
| HTML in a `foreignObject`, from `data:` | right | right | drawn, but **positioned content is in the wrong place** |
| The same from `blob:` | **canvas tainted** | right | **canvas tainted** |
| Canvas of 16,384 × 16,384, and 32,767 wide | works | works | works |

- **`blob:` taints the canvas** in Chromium and WebKit as soon as there is a `foreignObject`. Reading it back is refused. `data:` works in all three.
- **WebKit** put an image with `position: absolute` in the HTML at the edge of the whole drawing, and not in its block. An app's own content is
  likely to have such elements. That is a second reason for D15: only an app's content goes in a `foreignObject`.
- `print()` of an SVG in a hidden `iframe` can be called in all three. What comes out on paper wasn't looked at.

## Not looked at

- Safari itself: this WebKit isn't it, and the largest canvas on an iPhone is much smaller. The export needs a limit and an error.
- Inkscape, or another drawing program.
- An app's real styles: the probe's HTML had its styles written out. The export has to copy the computed ones.
- Blocks that aren't rendered. Standard blocks come from the document (their SVG text is made in Polyglot), so they don't need to be. An app's own
  content does have to be rendered for a moment, which takes a render and therefore makes the export asynchronous.

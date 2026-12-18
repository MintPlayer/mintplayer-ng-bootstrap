# S3 — Where the priority nav's panel can open without being cut off (#512)

**Question.** The issue proposes `position: fixed` with `placeBeside` and `trackBeside`, as the button bar does. Does
that work in the dock, and if not, what does?

## Harness

`harness.ts` mounts the real Lit priority nav from source, in the real dock or in a plain box, 120px from the left and
90px from the top of the page. Once the nav has opened its panel, the harness shows it in one of five ways, from
outside, and `probe.mjs` records:
- **pressable**: the share of a 7×7 grid over the panel's box that `elementFromPoint` finds in the panel;
- **off by**: its distance from its place just under (or over) the nav, flush with the nav's end (x, y);
- **Tab**: where the focus goes from More;
- **dropdown inside**: how much of a `bsDropdown` menu opened from an item in the panel is pressable.

| `how` | What it does |
|---|---|
| `today` | nothing |
| `fixed` | the issue's proposal: `position: fixed`, placed by `placeBeside` |
| `popover` | `popover="manual"` and `showPopover()` (the top layer), placed the same way |
| `popover+host` | the same, with an overlay stack that puts an overlay in the top layer too while a popover is open (`PROMOTE=1`, patched into `overlay-stack.ts` as it is served) |
| `body` | the panel moved to the end of `<body>`, as the button bar's teleport does |

```
npx vite --config docs/prd/spikes/issue-512/vite.config.mts                         # :4811
PROMOTE=1 PORT=4812 npx vite --config docs/prd/spikes/issue-512/vite.config.mts     # popover+host
node docs/prd/spikes/issue-512/probe.mjs
```

## Results (2026-12-18)

Chromium, Firefox and WebKit give the same numbers in every cell.

| Where the nav stands | `today` | `fixed` | `popover` |
|---|---|---|---|
| a plain box | 100% | 100% | 100% |
| a box with `overflow: hidden` | **0%** | 100% | 100% |
| the dock's top tray | **0%** | **29%**, off by 120, 92 | 100% |
| the dock's bottom tray | **0%** | **0%**, off by 120, 92 | 100% |
| the dock's left tray | **0%** | **29%**, off by 120, 92 | 100% |
| a floating toolbar window | **0%** | **43%**, off by 120, 93 | 100% |
| a box with `overflow: hidden` and a `transform` | **0%** | **0%**, off by 121, 93 | 100% |
| the dock's top tray, right to left | **0%**, off by 230, 2 | off by 160, 92 | 100% |

Unless a cell says otherwise, the panel is off by 0, 2: the gap `placeBeside` was asked for.

| | `today`, `fixed` | `popover` | `popover+host` | `body` |
|---|---|---|---|---|
| Tab from More goes to | the panel | the panel | the panel | **past the panel** |
| a dropdown opened from inside it | 100% | **39%** | 100% | 100% |

## What it means

- **`fixed` alone does not fix the dock.** `.dock` has `contain: layout paint size style` (`dock.scoped.scss:30`). That
  makes it the containing block of fixed content in it, and it clips that content. `placeBeside` writes viewport
  coordinates, so the panel lands off by exactly the dock's place on the page (120, 90), and is cut at the dock's edge.
  It looks right only in a dock at the page's top left corner.
- **The button bar doesn't escape by `position: fixed`.** Its panel is teleported to `<body>`
  (`button-bar.view.vue:72`), outside the dock.
- **Mercator's workaround works because of the containment**, not in spite of it: the fixed panel skips the tray's
  `overflow: hidden`, keeps its static position (no `top`), and is still clipped by the dock.
- **The top layer works everywhere**, transformed ancestors included, and leaves the panel where it is in the document.
- **`<body>` breaks the keyboard.** The panel is a disclosure with plain links, not a menu with its own arrow keys. At the
  end of the document, Tab from More goes to whatever follows the nav.
- **The top layer paints over the shared overlays.** A dropdown opened from an item in the panel is mostly behind it.
  Mercator has one there (its Windows menu). With the overlay stack putting that overlay in the top layer too, it is on
  top again.
- **Right to left is wrong today**: the panel hangs from the nav's physical right (`right: 0`), which is the start.
  `placeBeside` reads the direction.

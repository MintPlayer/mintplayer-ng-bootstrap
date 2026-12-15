# S1 — A stack in a window sized by its content (#492)

**Question.** Is `.dock-stack { height: 100% }` the whole cause, which windows have it, and does a rule that
stretches the stack change anything else?

**How.** `harness.mjs` serves the real Lit dock from source (1000 × 500, so 1200px of content does not fit);
`probe.mjs` loads each scene with each candidate rule in Chromium, Firefox and WebKit (the workspace's Playwright)
and measures the window, its `.dock-floating__stack`, the root inside it and the pane host. The content is a block
with a `min-height`, like a list of rows: content that may shrink proves nothing, because the flex chain shrinks it
and nothing needs to scroll (a first run with a plain `height` did exactly that).

## Measured (master `4dc29bd9a`, all three engines the same to the pixel)

| Scene | No rule | The issue's rule | Root rule |
|---|---|---|---|
| Tool window, auto size, 1200px tall content | window 164×500, stack **1202**, host 1200: nothing scrolls, the end is cut off | stack 474, host 472, scrolls to 1200 | same as the issue's |
| Document window (tabs), the same | window 182×500, stack **1244**, host 1200 | stack 465, host 421, scrolls | same |
| Tool window, auto size, 2000px **wide** content | window 1000×109 (capped), host 996 wide, scrolls to 2000 | unchanged | unchanged |
| Tool window, 220×300 pixels, tall content | host 216×272, scrolls | unchanged | unchanged |
| Tool window, auto size, content that fits | window 164×149 | unchanged | unchanged |
| Split of two tool stacks, 220×400 pixels | stacks 178 each, hosts 148 | — | unchanged |

- The issue's rule: `.dock-floating[data-auto-height='true'] > .dock-floating__stack > .dock-stack { height: auto }`.
- The root rule: `.dock-floating__stack > .dock-stack, .dock-floating__stack > .dock-split { height: auto }`, in
  every window.

## What it settles

- **The cause is the one the issue names.** `.dock-floating__stack` is a row flex box. In a window with no height
  of its own, the root's `height: 100%` has nothing to resolve against, so it is the content's height, and a
  percentage height also keeps `align-items: stretch` from sizing it. The window caps at the dock
  (`max-height: 100%`), clips the rest, and the pane host is as tall as its content: its `overflow: auto` (#493)
  never has anything to scroll.
- **The width has no such bug.** Width is the row's main axis, where `flex: 1 1 0` and `min-width: 0` win over
  `width: 100%`: wide content scrolls sideways already.
- **The root rule is safe in every window.** In a window with a pixel height, stretching gives the root the height
  `100%` gave it (the fixed-size scenes are unchanged to the pixel), so the rule needs no `data-auto-height`
  qualifier, and a split root is covered by the same sentence: "the window's root stretches".
- **Nothing the core measures moves.** The core measures the window (`offsetWidth` / `offsetHeight`), which keeps
  its size in every scene; only what is inside it changes.
- **A window whose root is a split is not fixed by any rule here** — see S2.

## After the fix (`probe.mjs none`, the rule in the dock's own sheet)

Every row of the root-rule column above, in all three engines, with no rule added by the page: the tall tool and
document windows scroll to 1200, the wide one sideways to 2000, the fixed-size and fitting ones are unchanged. The
`tall-split` scene, a layout with a split and no size, is now 160 × 240 (S2's D4), both panes 68px and scrolling.

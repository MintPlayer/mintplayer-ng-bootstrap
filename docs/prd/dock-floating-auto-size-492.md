# PRD — Dock: a floating window sized by its content scrolls, and never collapses (#492)

Issue: [#492](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/492) · Plan:
[dock-floating-auto-size-492-plan.md](./dock-floating-auto-size-492-plan.md) · Spikes: `docs/prd/spikes/issue-492/` ·
Status: **Accepted, 2026-12-15.** The owner asked for the investigation, this PRD and the fix in one go; the
decisions below follow from the spikes and are Claude's, recorded for review in the pull request.

## 1. The problem

A floating window without a height of its own (`bounds` without `height`, `data-auto-height="true"`, #474 D16)
grows with its content up to the dock's height. When the content is taller than that, the window cuts it off: the
pane cannot scroll, and whatever is at the bottom cannot be reached. Mercator reported it with 22.40.0 (a list of
27 rows in a dock of 845px), and carries the issue's rule in its own `styles.scss` until a release has it
(MintPlayer/MintPlayer.Spark#833).

#493 made every pane host `overflow: auto`, but that does not reach this case: the host never gets shorter than its
content, so it has nothing to scroll. Measured on the live demo after #493 and #494: window 446px, its stack
**1210px**, the pane host 1208px and not scrolling.

The investigation found a second, worse failure in the same windows: **a window sized by its content whose root is
a split collapses to its chrome** (164 × 51, the panes 0px tall), and the user can get one by keyboard.

## 2. What the code does today (master `4dc29bd9a`)

Paths are under `libs/mintplayer-ui-core/dock/src/`.

- `styles/dock.scoped.scss`: `.dock-floating[data-auto-height='true'] { height: auto; max-height: 100% }` (:271);
  `.dock-floating__stack` is a row flex box (:383); its child, the window's root, is `.dock-stack` or `.dock-split`,
  both `flex: 1 1 0; width: 100%; height: 100%` (:478, :527). Those percentages came with the headless catalog
  (#437, `b28e1ac48`), before windows could size themselves (#474 D16, `a6d1d7d8b`); #474's S4 checked that content
  can grow a window, not what happens past the cap.
- In a window with no height, the root's `height: 100%` resolves to its content's height, and a percentage height
  is not stretched either. The window clips it. (S1, three engines.)
- The width has no such bug: it is the row's main axis, where `flex: 1 1 0` and `min-width: 0` win. (S1.)
- A split's splitter writes each panel's size in pixels, from the space it measures. A window sized by its content
  gives it none, so the panels get 4px each. No CSS rule fixes that. (S2.)
- `dock.core.ts`: docking a pane from elsewhere beside a stack in a floating window writes the window's size in
  pixels (`growForMerge`, :2446), but two routes leave an auto window with a split root: a move **inside the same
  window** (`within`, :2423; the keyboard move targets the pane's own stack by default, so M then B on a tab does
  it), and `growForMerge` when the incoming pane was not measured. A layout the app gives may have one too. (S2.)

## 3. Decisions

- **D1. The window's root stretches.** `.dock-floating__stack > .dock-stack` and `> .dock-split` get
  `height: auto`, in every floating window: in an auto window the root is now the window's height, so the pane host
  is as tall as the space left and its `overflow: auto` scrolls; in a window with a pixel height stretching gives
  the height `100%` gave (S1: unchanged to the pixel). No `data-auto-height` qualifier, so one sentence covers both
  kinds of window and both kinds of root. The base `.dock-stack` / `.dock-split` rules stay, for stacks inside
  splitter panes, which are blocks.
- **D2. A window whose root becomes a split keeps the size it has, in pixels.** Where a move docks a pane beside
  another inside the same window, the core writes the window's on-screen size into `bounds` first, on each axis it
  has measured, so "rearranging inside one window keeps its size" holds for an auto window too. A pane from elsewhere
  still grows it (#474 D3).
- **D3. The same when the incoming pane has no size.** `growForMerge` without a measured incoming pane keeps the
  window's size instead of leaving it auto.
- **D4. A layout with a split root never arrives without a size.** `normalizeDockSnapshot` gives such a window each
  missing axis from its tree: `FLOATING_INTAKE_MINIMUM` (160 × 120) per stack along that axis, so two stacks one
  above the other are 160 × 240, two side by side 320 × 120. It is the smallest window whose chrome works, for each
  stack: a floor the user can resize, not a guess at the content. It also catches an axis D2 could not measure
  (writing 0 would get only the single-stack floor). A toolbar window is never a split; nothing changes for it.
- **D5. What stays auto.** A window whose root is one stack (a palette, a tool window, a group of tabs) keeps
  sizing itself from its content, capped at the dock, and now scrolls past the cap. When a split in a pinned window
  collapses back to one stack (a pane closed or moved out), the window keeps its pixels, as any window with a size
  does.

## 4. Out of scope

- A window sized by its content whose root is a split, sized *from its content* (the sum of its stacks). The
  splitter shares out measured space; doing that would need a measuring pass like #485 D9. Nothing asks for it.
- #490's three gaps and #488 (the resizable's handles): other issues, untouched.

## 5. Tests

- **e2e (ng, `dock-tools.spec.ts`)**: the auto-sized Modify palette in a dock shorter than it keeps its window
  inside the dock and its content scrolls to the last tool (D1); Draw moved into Modify's window as a tab, then
  M, B on its tab: the window keeps its size, holds both palettes one above the other, and no longer sizes itself
  (D2).
- **Lit (`mp-dock-manager.spec.ts`, jsdom)**: M, B on a tab of an auto-sized two-tab window gives the layout a
  window of 160 × 240 (D2 measures nothing in jsdom, so D4 sizes it: the core path end to end).
- **ui-core (`layout-tree.spec.ts`)**: `normalizeDockSnapshot` sizes a split window that has no size (both
  directions, nested), keeps a size it has, and leaves a stack window and a toolbar window auto (D4, D5).

## 6. Docs

- The dock README's auto-size caveat: content past the cap scrolls; a window whose root is a split always has a
  size (D2, D4).
- `CHANGELOG.md` [Unreleased], a "Fixed" entry.
- After the release, Mercator drops its copy of the rule (Spark#833's workaround): a step in MintPlayer.Spark, not
  in this pull request.

## 7. As built

- **D1** is one rule beside `.dock-floating__stack` in `dock.scoped.scss`, for both roots, in every window.
- **D2** is `keepFloatingSize` in `dock.core.ts`. It runs in `handleDrop` **before** the pane leaves its stack: the
  dock keys a window's measurement by the panes it holds, so after the removal the measurement no longer matched and
  the box came back 0 × 0 (S2, "After the fix"). It writes only into a window that has an axis without pixels, so a
  move inside a window with a size changes its bounds no more than before; and only the axes it has measured.
- **D3**: `growForMerge` calls the same function when the incoming pane has no size.
- **D4** is `sizeSplitFloatingBounds` (with `floatingTreeMinimum`) in `core/snapshot.ts`, applied by
  `normalizeDockSnapshot` before the floor. Both are private: the public surface is `normalizeDockSnapshot`, which
  every layout passes through.
- The e2e was not recorded red against the unfixed code: S1 and S2 measured that failure in all three engines with
  the same harness the probes rerun green.

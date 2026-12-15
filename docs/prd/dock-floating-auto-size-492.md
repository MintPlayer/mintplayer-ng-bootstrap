# PRD — Dock: a floating window sized by its content scrolls, and never collapses; move mode reaches every target (#492)

Issue: [#492](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/492) · Plan:
[dock-floating-auto-size-492-plan.md](./dock-floating-auto-size-492-plan.md) · Spikes: `docs/prd/spikes/issue-492/` ·
Status: **Accepted, 2026-12-15.** The owner asked for the investigation, this PRD and the fix in one go; the
decisions below follow from the spikes and are Claude's, recorded for review in the pull request. D6 and D7 were
added the same day: the owner asked for what the work had found to be fixed in this pull request, not filed.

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
- **D2. A window sized by its content that a move splits gets a size, grown by the stack it split.** Where a move
  docks a pane beside another inside the same window, and the window has an axis without pixels, the core treats
  the move as a pane from elsewhere does (#474 D3, `growForMerge`): the window grows by the moving pane's stack along
  the split's axis, and both axes are written in pixels. So nothing it showed shrinks, and its splitter has space to
  share. A window that already has a size keeps it, as before ("rearranging inside one window keeps its size").
  *(Revised during M4: first built as "keeps the size it has on screen". In the demo that left each of two palettes
  8px of content, the window's chrome and two captions taking the rest; see §7.)*
- **D3. The same when the incoming pane has no size.** `growForMerge` without a measured incoming pane keeps the
  window's size instead of leaving it auto.
- **D4. A layout with a split root never arrives without a size.** `normalizeDockSnapshot` gives such a window each
  missing axis from its tree: `FLOATING_INTAKE_MINIMUM` (160 × 120) per stack along that axis, so two stacks one
  above the other are 160 × 240, two side by side 320 × 120. It is the smallest window whose chrome works, for each
  stack: a floor the user can resize, not a guess at the content. It also catches an axis D2 could not measure
  (writing 0 would get only the single-stack floor). A toolbar window is never a split; nothing changes for it.
- **D6. Move mode's arrows reach every target a pointer drop has.** Found while writing D2's e2e (§4 of the first
  draft listed it as out of scope; the owner asked for it in this pull request). `buildCandidates` walked the
  docked tree only, with the four sides of each stack: a pane could join another stack as a tab, or any stack of a
  floating window, by pointer only, which the workspace's accessibility rules count as a missing keyboard
  equivalent. The README already promised "the arrows cycle every drop target", and the commit that added the
  enumeration (`7fdd71148`, #393) "every stack x zone": no decision left them out. Now every stack but the pane's
  own, docked first, then those of each floating window in order, each with its middle first and then its four
  sides; then Float. A toolbar window holds no stack a pane can join (a pointer finds no `.dock-stack` in it
  either), so it offers none. Enter commits through `handleDrop`, as before, so a target lands where the pointer
  drop would, D2 included.
- **D7. Move mode names the zones in the dock's own words.** The candidate ("Top of Editor") and "docked to
  bottom" announcements put the zone's key in, an English word no label could change, while the edge and tray
  announcements already use the `side*` labels. D6 adds the middle, so the zones now come from `sideTop` …
  `sideLeft` and a new `zoneCenter` label ('center'), capitalized to open the candidate. The English output is
  unchanged. `zoneCenter` is a new optional key of `DockLabels` (consumers pass a partial).
- **D5. What stays auto.** A window whose root is one stack (a palette, a tool window, a group of tabs) keeps
  sizing itself from its content, capped at the dock, and now scrolls past the cap. When a split in a pinned window
  collapses back to one stack (a pane closed or moved out), the window keeps its pixels, as any window with a size
  does.

## 4. Out of scope

- A window sized by its content whose root is a split, sized *from its content* (the sum of its stacks). The
  splitter shares out measured space; doing that would need a measuring pass like #485 D9. Nothing asks for it.
- #490's three gaps and #488 (the resizable's handles): other issues, untouched.
- Nothing found along the way is left out: the move mode gap the first draft listed here is D6, and the zone names
  it led to are D7.

## 5. Tests

- **e2e (ng, `dock-tools.spec.ts`)**: the auto-sized Modify palette in a dock shorter than it keeps its window
  inside the dock and its content scrolls to the end of its last tool (D1); Draw moved by keyboard into the middle of
  Modify's window (D6), then M, B on its tab: the window gets a size of its own, grown by the stack it split, and
  both palettes keep room for their content (D2).
- **Lit (`mp-dock-manager.spec.ts`, jsdom)**: M, B on a tab of an auto-sized two-tab window gives the layout a
  window of 160 × 240 (D2 measures nothing in jsdom, so D4 sizes it: the core path end to end). Move mode: the
  first arrow is the middle of the other stack, and Enter joins it as a tab ("Center of Editor, option 1 of 6");
  a floating window's stack is reached and joined, a toolbar window offers nothing (11 targets); the zones follow
  the dock's labels (D6, D7).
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
- **D2** calls `growForMerge` from `handleDrop` for a move inside an auto-sized window, with the moving pane's stack
  as the incoming size. It runs **before** the pane leaves its stack: the dock keys a window's measurement by the
  panes it holds, so after the removal the measurement no longer matched and the box came back 0 × 0 (S2, "After the
  fix"). A window with both sizes is not touched, so a move inside it changes its bounds no more than before. A
  written size obeys the floor every stored size does (160 × 120, `floorFloatingBounds`): in the demo, Draw and
  Modify as tabs make a window about 152px wide, which becomes 160.
- **D2, first build.** The window kept its on-screen size. The e2e showed what that means for small windows: Draw
  and Modify as tabs, about 152 × 110, split one above the other inside 160 × 120, with the window's chrome and two
  tool captions, left each palette's content 8px. Growing by the split stack keeps each palette's room (the harness:
  a 182 × 199 window with a 164px stack becomes 182 × 363, two stacks of 160).
- **D3** is `keepFloatingSize`: `growForMerge` calls it when the incoming pane has no size, to keep the window's
  on-screen size, on the axes it has measured.
- **D4** is `sizeSplitFloatingBounds` (with `floatingTreeMinimum`) in `core/snapshot.ts`, applied by
  `normalizeDockSnapshot` before the floor. Both are private: the public surface is `normalizeDockSnapshot`, which
  every layout passes through.
- **D6** is `buildCandidates` in `dock.core.ts`: the stacks of the docked tree and of every window that is not a
  toolbar window (`isToolbarWindow`), less the pane's own, each with `PANE_MOVE_ZONE_ORDER`, now
  `['center', 'top', 'right', 'bottom', 'left']`. The keymap text in the README and the three demos says so.
- **D7** replaces `zoneLabel`, which nothing called, with `zoneName`: `zoneCenter` or `dockSideLabel`.
- The e2e was not recorded red against the unfixed code: S1 and S2 measured that failure in all three engines with
  the same harness the probes rerun green. The D6 and D7 specs were written with the fix; against the old code the
  first arrow announced "Top of Editor, option 1 of 5."

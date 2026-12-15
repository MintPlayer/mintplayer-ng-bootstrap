# PRD — Dock: every docked region resizes, and stacked tool windows fit their column (#493)

Issue: [#493](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/493) · Plan:
[dock-tool-window-sizing-493-plan.md](./dock-tool-window-sizing-493-plan.md) · Spikes:
`docs/prd/spikes/issue-493/` · Status: **Accepted, 2026-12-15.** The owner answered Q1–Q7 in a grill the same day
(§8). Spikes S1–S3 done; implemented as §9 describes.

Follow-up PR: [#494 auto-hide](./dock-auto-hide-494.md) builds on this one. It ships separately (the owner left
the split to Claude; see the auto-hide PRD §1).

## 1. The problem

Mercator (live at mercator.mintplayer.com) docks its palettes (Select, Draw, Modify, …) as `kind: 'tool'` panes
with `size: 'auto'`, as #474 M13 asked. Two things go wrong, both reported by the owner on 2026-12-15 with
screenshots:

1. **A lone edge region cannot be resized.** With "Select" docked alone along the left edge, the divider
   between it and the drawing does not move. Dock "Draw" below "Select", and the column suddenly resizes. At the
   top and bottom edges, the second window beside the first does the same.
2. **Stacked tool windows overflow their column.** Stack Draw, Annotate and Modify in the left column, and the
   column runs past the bottom of the region, under the status bar. The palettes below the edge cannot be reached.

In Visual Studio, the stacked tool windows fill their column, every edge can be dragged, and a tool window's
content scrolls when the window is too small. That is the target.

## 2. What the code does today (read at master `b53a9cbab`)

All paths are under `libs/mintplayer-ui-core/` unless they say otherwise.

### 2.1 Both bugs, confirmed

**Confirmed in production** (2026-12-15, Playwright, "Select" docked along the left edge with Shift+L): the
panel carries `data-size="auto"`, computes `flex: 0 0 auto`, and the divider beside it is `data-inert`.

**Bug 1 is #474 D13/D14 working as written.**
- A pane's `size` (`'auto' | number`) applies "along the axis of the split holding its stack"
  (`dock/src/dock-layout.ts:146-151`). Either value "makes the divider beside it inert".
- `dockStackConstraint` gives a stack the size its panes agree on (`dock/src/core/constraints.ts:24-35`). A nested
  split always gets `{ size: null }`: weighted (`constraints.ts:42-46`, #474 D14 S2).
- So "Select" alone is a stack in the root's horizontal split: its *width* is locked. "Select" above "Draw" is a
  vertical split inside that horizontal split: the column's width is weighted (live divider), and `auto` now locks
  each palette's *height*.
- The same option means width in one place and height in another, so the user sees a region that is resizable or
  not depending on what sits beside it.

**Bug 2 is the lock plus a clip.**
- The splitter renders a sized panel `flex: 0 0 auto` (`splitter/src/styles/splitter.scoped.scss:61-67`): it never
  shrinks. The engine leaves it out of every computation (`splitter/src/splitter.ts:162-186`, `fitSizes`).
- Auto panels that add up to more than the column push past its end. The splitter pane is `overflow: hidden`
  (`splitter.scoped.scss:54`), and so is `.dock-stack__pane` (`dock/src/styles/dock.scoped.scss:661-667`), so the
  content past the edge is unreachable. Nothing scrolls.

### 2.2 Facts that shape the design

| Area | Today | Consequence |
|---|---|---|
| Splitter locks | `data-size` (`splitter.ts:152`); `SplitterPanelLimit.locked` and `isDividerInert` (`:162-171`); `fitSizes` leaves locked panes out (`:181-186`); `dragSizes` (`:227`) and `keySizes` (`:275`) refuse an inert divider. `splitter.core.ts`: `limitsOf` (`:160-173`), `apply` strips inline sizes from locked panes (`:176-190`), `describe` marks the divider inert (`:205-229`), `observeAutoPanes` watches auto panes (`:254-265`). | The lock is a **splitter** feature with its own specs (`splitter.spec.ts:15-56`). The dock can stop using it without changing the splitter. |
| Starting size | The splitter's `initialSize` (#481 D7: `data-initial-size`, `flex: 0 1 min(size, 100% - reserve)`, `splitter.scoped.scss:72-74`) is a size a panel starts at and a divider can change. It is suppressed when `size` is set (`splitter.ts:141`). | A "size to start at, not a lock" already exists in the splitter, but the dock pushes stored weights as pixels (`pushSplitSizes`, `dock/src/dock.core.ts:786-811`), which overrides it. The dock needs the start as a **weight**, at the moment it docks. |
| Shares when docking | Along an outer edge, `edgeShare` gives the docked pane its own extent over the area, at most half (`dock.core.ts:713-719`, `:741`). Beside a stack, `dockNodeBeside` is called without a share at `dock.core.ts:2066` and `:2134`, so the default 0.5 applies (`core/layout-tree.ts:144`). | Without the lock, a palette docked beside the drawing would take half the dock. Every dock path must start an auto pane at its content's share. |
| Write-back | `weightsFromPixels` keeps a locked panel's old weight (`dock.core.ts:899-908`), used by `splitResizeEnd` (`:2733-2739`) and the intersection drag (`:968-971`). | A stored layout holds stale weights for every panel that was locked. Once nothing is locked, those weights are what the user sees (§7). |
| Pane host | The core seats each pane's host (`.dock-pane-content`) in `.dock-stack__pane` (`dock.ts:687-693`). The host is a column flexbox, `min-height: 0`; its child is `flex: 1 1 auto; min-height: 0` (`dock.scoped.scss:831-849`). | A child that is as tall as its content (a palette) overflows the host invisibly. A child that scrolls itself (a list, a datatable) or fills (a canvas) already behaves. |
| Toolbars | A toolbar's body clips on purpose (#483 Q15, `dock.scoped.scss:182-191`): its content handles what does not fit. | Scrolling in panes must not reach toolbars. |
| Floating windows | Their auto size comes from `bounds` without a width or height (`dock.ts:733`), not from `size`. Nothing else reads `size` (`constraints.ts:26` is the only reader). | Changing `size` touches only the docked tree. |
| Users of `size` | The ng demo's CAD section: `size: 'auto'` on Draw and Modify (`apps/ng-bootstrap-demo/src/app/pages/enterprise/dock/dock.component.ts:142-143`, `:316`). React and Vue demos: none. Mercator: its palettes. | Small blast radius: one demo section, one consumer. |
| Tests | `dock-tools.spec.ts:75-82` asserts the inert divider beside the auto palette. `core/constraints.spec.ts` covers the stack and split rules. | Both flip. |

## 3. Goals

- **G1.** Every divider in the docked tree moves, by pointer and by keyboard. A lone region at an edge is
  resizable like any other.
- **G2.** The panels of a split never overflow it. When they do not fit, they shrink, and a pane whose content is
  larger than the pane scrolls.
- **G3.** A tool window still *starts* at its content's size (what `size: 'auto'` was for, #474 M13). It is no
  longer *held* there.
- **G4.** An option means the same thing wherever the pane is docked. A width bound is a width bound, at the left
  edge and in a column.
- **G5.** The persisted layout still holds weights only (#474 D13).

## 4. Non-goals

- **Changing the splitter's locked panels.** `mp-splitter-panel`'s `size` stays as it is for its other consumers.
  The dock stops passing it.
- **"Fit to content" on demand** (double-clicking a divider to fit the panel before it). See Q6.
- **Auto-hide.** It is #494.
- **Floating windows.** Their auto size is unchanged (§2.2).

## 5. Design

### 5.1 A starting size, not a lock

**D1. Nothing in the docked tree is locked.** The dock passes no `size` to `mp-splitter-panel`. Every panel is
weighted, every divider is live. `weightsFromPixels`, `splitResizeEnd` and the intersection drag lose their
locked branches in the dock, because no dock panel is locked.

**D2. `'auto'` is where a pane starts.** When an auto pane enters a split, it takes the share its content needs
along that split, at most half, as `edgeShare` already does at the outer edges:
- docking beside a stack (`dock.core.ts:2066`, `:2134`): measured from the dragged stack or window;
- docking along an outer edge (`dockAtEdge`): unchanged;
- reopening a closed pane: its anchor's stored `share`, as today (`core/closing.ts:130`);
- a pane that cannot be measured (in parking, `display: none`): the default share.
After that it is a weight like any other, and the user moves it.

**D3. A number is a starting size too.** `size: 240` starts the pane at 240 px along its split. The only way to
pin an extent is `min` = `max` (D4). One concept, two values.

### 5.2 Bounds per axis

**D4. `minWidth`, `maxWidth`, `minHeight` and `maxHeight` replace `minSize` and `maxSize`.** A bound has one axis,
wherever the pane is docked (G4).

**D5. A nested split carries its panes' bounds.** One pure function, `dockNodeBounds(node, axis, panes,
minPaneSize)`:
- a stack: its panes' bounds on that axis: the largest minimum and the smallest maximum (#474 D14, per axis);
- a split *along* the axis: the sum of its children's, plus the dividers;
- a split *across* the axis: the largest of its children's minimums, the smallest of their maximums.
So a column of palettes is as narrow as its widest palette allows, wherever it stands. #474 S2 measured the sum
and the maximum and then chose `minPaneSize` only; this change takes the rule it measured.

### 5.3 Panels shrink, and content scrolls

**D6. Weighted panels always fit.** That is already true of weighted panels: the engine shares out the split's
extent, and below the sum of the minimums it drops them in proportion (#474 D14 S2). D1 removes the only panels
that did not fit.

**D7. The pane host scrolls.** `.dock-pane-content` becomes `overflow: auto` in tool and document stacks, docked
and floating:
- a palette (content as tall as itself) overflows its child box, and the host scrolls it;
- content that scrolls itself (`overflow: auto` at `100%`) never overflows the host, so it keeps its own
  scrolling;
- content that fills (a canvas) fills exactly and nothing scrolls.
A toolbar's body keeps clipping (#483 Q15). S2 measures all four cases in three engines before this is final.

**D8. A change in the dock's size is shared in proportion** (Q7). Every panel keeps its share when the dock grows
or shrinks, as the splitter does today (`fitSizes`, `splitter/src/splitter.ts:181`).
- **On a narrow screen** everything gives way together, and the drawing is not squeezed to its minimum first.
- **The stored weights** always match the screen, so a layout saved on one screen restores sensibly on another.
- **On a wide screen** the palettes grow with the window, and the user drags them back.
- A per-panel "this one absorbs the change" flag in the splitter (Visual Studio gives it to the documents) can be
  added later without breaking anything.

### 5.4 The API change

```ts
export interface DockPaneOptions {
  // …
  /** Where the pane starts along the split it joins: its content's extent, or px. The user can resize it. */
  size?: 'auto' | number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
}
```

- **Breaking:** `minSize` and `maxSize` are removed. `size` keeps its name and its values. Its meaning changes
  from "locked" to "starts at". Recorded under `### Breaking` in the CHANGELOG.
- The dock's `minPaneSize` input (default 48) stays the floor every panel keeps on both axes.

### 5.5 Cross-cutting

- **Accessibility.** Every divider becomes focusable with its value attributes, as live dividers already are. A
  scrolling pane host is keyboard-scrollable: S2 checks whether it needs `tabindex="0"` when its content has no
  focusable element (axe `scrollable-region-focusable`).
- **No-JS.** Unchanged: Tier 2. Without JS the panels split evenly (`flex: 1 1 0`), and the host scrolls by CSS
  alone.
- **Fronts.** No template change is expected: the panel inputs come from the view bag (`dock.ts:709-719`,
  `templates/dock-node.view.vue:24`). Regenerate anyway and check `compile-components-check`.

## 6. Decisions

| # | Decision | Rejected |
|---|---|---|
| D1 | No panel in the docked tree is locked | Keep the lock and fix only the overflow: bug 1 stays |
| D2 | `auto` sets the starting share, measured when docking | A shrinkable auto panel (`flex: 0 1 auto`) that a drag turns into a weight: the layout would need a per-child "still auto" flag, and #474 D13 rejected polymorphic `sizes` |
| D3 | A number is a starting size; pin with min = max | A number stays a lock: two meanings for one option |
| D4 | Per-axis bounds | Axis-relative `minSize` / `maxSize`: the same bound meant width at the edge and height in a column |
| D5 | Nested splits carry their panes' bounds | Only `minPaneSize` (#474 S2): a column could be made narrower than its palettes allow |
| D6 | Weighted panels always fit | — |
| D7 | The pane host scrolls | Each consumer adds `overflow: auto` to its own content: every palette must remember it, and Mercator's do not |
| D8 | A change in the dock's size is shared in proportion | The documents absorb it, as in Visual Studio: on a narrow screen the drawing reaches its minimum before any palette gives way, and the stored weights drift from the screen. Literal flexbox (equal growth): neither Visual Studio nor today |

## 7. Risks

- **Stale weights in stored layouts.** A panel that was locked kept its old weight (`weightsFromPixels`), often the
  0.5 of `dockNodeBeside`. Once D1 lands, a palette docked beside the drawing in a saved layout can open at half
  the dock. Mercator, the only known consumer with saved layouts, resets them once (Q4).
- **Consumers that relied on the clip.** Content larger than its pane was cut off before. It now scrolls. That is
  the point, but a consumer with a deliberately oversized child sees a scrollbar. S2 lists what it finds.
- **Nested overflow.** A pane host that scrolls inside a column that also scrolls would give two scrollbars. D6
  keeps the column from overflowing, so only the host scrolls. S2 checks it.

## 8. Questions answered (2026-12-15)

Answered by the owner in a grill. Where the owner left the choice to Claude, the answer says so. The owner's guide
throughout: "more or less how Visual Studio behaves", which is "kind of like a CSS flexbox".

| # | Question | Answer | Why |
|---|---|---|---|
| Q1 | Does `size: 'auto'` stop locking (D1, D2), reversing #474 D13's "a fixed size is what not resizable means"? | **Yes: a starting size** | The lock causes both bugs. What Mercator wanted from it, palettes at their content's size, D2 keeps for the start. A shrinkable lock still left bug 1; a per-axis lock still needed shrinking; "auto until dragged" needed a per-child flag in the layout |
| Q2 | Does a number stop locking too (D3)? | **Yes**: `min` = `max` pins an extent | No demo or known consumer uses a number. One meaning for `size`. A pinned extent still gives way on a screen too small for every minimum (#474 D14) |
| Q7 | When the dock grows or shrinks, which panels take the change (D8)? | **Every panel, in proportion** (Claude's choice) | It works on narrow screens, and the stored weights match the screen. "The documents absorb it" (Visual Studio) crushes the drawing first on a narrow screen and makes the weights drift |
| Q3 | Per-axis bounds that nested splits carry (D4, D5)? Breaking: `minSize`/`maxSize` go | **Yes** (Claude's choice) | Without the carrying, a bound stops working as soon as a second palette joins the column: bug 1 again. Nothing in this repo sets `minSize`/`maxSize` |
| Q4 | Stale weights in saved layouts (§7)? | **Mercator resets its saved layouts once** (a new storage key) | The dock cannot tell a weight the user chose from one a lock left behind. Keeping the layouts would open palettes at half the dock; a migration in the dock would need a version field in every layout for one consumer |
| Q5 | Does the dock's pane host scroll by default (D7)? | **Yes**, toolbars excepted | Visual Studio does, and it is what makes D6 safe. S2 measures stray scrollbars and keyboard scrolling |
| Q6 | "Fit to content" by double-clicking a divider (with a key for it)? | **Not now** | D2 gives the content's size at docking, and Visual Studio has no such gesture. Add it later without breaking anything |

## 9. As built

- **The starting share is a one-frame fit** (S1). A pane that enters a docked split through a dock operation (a drop
  beside a stack, a floating stack docked beside one, an edge dock by drag, guide or Shift+T/R/B/L) is added to
  `visual.fitting`. For that frame its splitter panel gets the stack's `size` (`'auto'` or px; only when every pane
  of the stack agrees), so it is measured where it now stands and in the orientation it now has. The layout frame
  then keeps the fitted panel's pixels, shares the rest among the others by the weights they had, writes the
  split's `sizes` and commits. From then on it is a weight like any other. No cap at one half: the other children's
  minimums still hold through the splitter. A split without a size yet waits; the resize observer schedules the
  frame again while anything is fitting.
- **A layout from outside fits once** (`dockFitPanes`): the first state and every adopted `layout` input fit the
  sized stacks of each split that has no valid `sizes`. A split with `sizes` is never refitted, so a stored layout
  reopens as it was saved. The server renders the fitting frame, so the SSR HTML shows the palette at its content's
  size.
- **Bounds** (`dockNodeBounds`, S3): a stack takes its panes' largest minimum (at least `minPaneSize`) and smallest
  maximum; a split along the axis sums its children; a split across it takes the largest minimum and the smallest
  maximum; a minimum beats a smaller maximum. Dividers are not added to the sums.
- **The pane host scrolls** (S2): `.dock-pane-content { overflow: auto }`; a toolbar's host keeps
  `overflow: visible` inside its clipping body. No `tabindex`: Chromium and Firefox make a scrolling host without
  focusable content keyboard-focusable themselves.
- **Demos:** the CAD layouts in the three demos drop `sizes: [1, 5]`, so Draw is fitted to its content on the first
  render. No third palette was added: the e2e shrinks the dock to fill a column of two instead.
- **Tests:** `constraints.spec.ts` (the pure functions), a Lit spec (nothing is locked; a split without weights is
  fitted and then weighted), and the ng e2e: the divider beside the palette is live, a palette docked alone along
  the left edge resizes (bug 1), two palettes in a short column stay inside it and their content scrolls (bug 2).

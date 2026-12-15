# PRD — Dock: pin and unpin tool windows (auto-hide) (#494)

Issue: [#494](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/494) · Plan:
[dock-auto-hide-494-plan.md](./dock-auto-hide-494-plan.md) · Spikes: `docs/prd/spikes/issue-494/` · Status:
**Draft, 2026-12-15.** The open questions (§8) need the owner's answer before M1.

Builds on [#493](./dock-tool-window-sizing-493.md): the slide-out uses its per-axis bounds and its scrolling pane
host.

## 1. The problem

Mercator's palettes take permanent room beside the drawing. Visual Studio solves this with auto-hide: a tool
window's pushpin collapses it to a tab on the edge of the window, and the tool window slides out over the editor
when it is needed. #474 listed auto-hide as a non-goal (§4). The owner asked for it on 2026-12-15.

**Two PRs, not one.** The owner left the split to Claude. #493 fixes two bugs in today's sizing and is a small,
self-contained change. This PRD adds a new part to the layout model, a new overlay and a new keyboard surface. They
ship separately so the fix does not wait for the feature. The order is fixed: #493 first, because the slide-out is
sized and scrolled by its rules.

### 1.1 What Visual Studio does

Sources: [window layouts](https://learn.microsoft.com/en-us/visualstudio/ide/customizing-window-layouts-in-visual-studio),
[General options](https://learn.microsoft.com/en-us/visualstudio/ide/reference/general-environment-options-dialog-box),
[Shift+Click](https://learn.microsoft.com/zh-hk/archive/blogs/saraford/did-you-know-shiftclick-automatically-docks-an-auto-hiding-tool-window-129).
- **The pushpin hides the whole tab group by default.** "Auto Hide button affects active tool window only" is an
  option, off by default. "Close button affects active tool window only" is on by default.
- **A hidden window's name is a tab on the edge** of the IDE. Selecting the tab slides the window into view; it
  slides back when it loses focus.
- **Pressing the pushpin again docks it.** Shift+Click on a tab docks it too.
- **Window > Auto Hide All** exists. There is no "pin all".
- Floating tool windows and documents cannot be auto-hidden.

JetBrains' "Dock Unpinned" mode is the same idea: the window shows only while active and hides when it loses
focus ([viewing modes](https://www.jetbrains.com/help/idea/viewing-modes.html)).

## 2. What the code does today (read at master `b53a9cbab`)

All paths are under `libs/mintplayer-ui-core/dock/src/` unless they say otherwise.

| Area | Today | Consequence |
|---|---|---|
| Layout | `DockLayout` holds `root`, `floating`, `toolbars` and `closed` (`dock-layout.ts:110-124`). `DockPaneAnchor` is `stack`, `beside`, `floating` or `tray` (`:95-103`). | Auto-hidden panes are a new sibling list. A new anchor kind brings a pane closed from a slide-out back to its strip. |
| Intake | `toDockSnapshot` and the sanitizers (`core/snapshot.ts:31-67`), `cloneDockSnapshot` (`:70`) and `normalizeDockSnapshot` (`:145-200`) each rebuild the snapshot field by field. `dockPaneNames` (`:202`) lists every open pane; `closed` is pruned of open panes (`:178-185`). | A new key is dropped silently unless all of them carry it (#474 §2.2 learned this). Auto-hidden panes count as open. |
| Anchors | `dockPaneAnchors` (`core/closing.ts:55-77`) records where a pane stands; `placeAt` (`:112-143`) puts one back at the first anchor that holds; `openDockPane` falls back to a floating window (`:151-167`). | Pinning is "place the stack at its anchors". It needs a `placeAt` for a whole stack. |
| Open, close, show by name | `closeDockPanes` (`:94-103`), `removePane` (`:79-87`), `showDockPane` (`:181`), `dockFrontPanes` (`:38-49`). | Each must know the new list: remove from it, show from it, never count an auto-hidden pane as in front. |
| Root grid | A 3×3 grid: `top / left docked right / bottom` (`styles/dock.scoped.scss:19-25`). Trays take their areas and collapse when empty (`:66-85`). The docked area is `display: flex; position: relative; z-index: 0` (`:44-49`). | The strips can sit inside the docked area, between the trays and the tree. The docked area is the containing block for the slide-out. |
| Floating layer | Inside the dock root, absolute, inset 0, z 5 (`dock.scoped.scss:208`). Raising a window writes `max + 2` (`dock.core.ts:517`), at most 500 (`core/snapshot.ts:116-143`). Intersections sit at z 120. | The slide-out renders inside the dock, like the floating layer, not in a body host: it is confined to the dock, and SSR renders the same tree. |
| Pane hosts | Made once per pane (`dock.core.ts:362-373`), seated by `seatPaneHosts` (`:2588`) into the rendered `[data-dock-pane-body=<pane>]`, or into `.dock-parking` (`:2581`), which is `display: none`. | An auto-hidden pane's content waits in parking and keeps its state. The slide-out needs a `data-dock-pane-body` of its own. |
| Caption | The tool caption: a title button and the × (`dock.ts:655-675`). Clicks are routed by class in `onClick` (`dock.core.ts:2440-2455`). Pane gates: `dockPaneAllows` (`core/panes.ts:35-42`). | The pin button is a sibling of the ×, gated like it. |
| Keys | The root's capture `onKeyDown` (`dock.core.ts:2502`) handles move mode (`:2321`) and toolbar move (`:1514`). Floating windows have no Escape. | Escape on a slide-out is new. |
| Focus | `restoreFocus` (`dock.core.ts:~2618`) re-finds the focused control by `FOCUS_CLASSES`. | Strip tabs and the pin button join the list. |
| Announcements | `announce()` through the live region, as `closePanes` does (`dock.core.ts:1217-1233`). | Auto-hide and pin announce the same way. |
| Integrity | `verifyIntegrity` (`dock.core.ts:~2700`) expects every pane rendered as a tab, toolbar or body. | It must accept a pane rendered as a strip tab. |
| Tests | Pure specs: `core/closing.spec.ts`, `showing.spec.ts`, `trays.spec.ts`, `layout-tree.spec.ts`, `panes.spec.ts`; view bags in `dock.spec.ts`. ARIA: `libs/mintplayer-web-components/dock/src/mp-dock-manager.aria.spec.ts`. e2e: `apps/ng-bootstrap-demo-e2e/e2e/dock*.spec.ts`; React and Vue `dock-483`/`dock-485`. | New logic goes into pure `core/*` functions with specs, DOM behaviour into the Lit spec, gestures into the e2e. |

## 3. Goals

- **G1.** A docked tool stack can be auto-hidden and pinned again, by pointer and by keyboard.
- **G2.** An auto-hidden stack is a tab on a strip along the dock's edge. Activating a tab slides its window out
  over the docked area. It slides back when focus leaves it, on a press outside it, or on Escape.
- **G3.** Pinning puts the stack back where it stood.
- **G4.** The auto-hidden state is part of the layout. It is saved, restored and normalized like the rest, and the
  open, close and show functions understand it.
- **G5.** The same tree in SSR and on the client, in all four fronts.

## 4. Non-goals

- **Auto-hiding documents, toolbars or floating windows.** Visual Studio does not either.
- **Dragging a pane onto a strip** to auto-hide it. The pin button does that.
- **A dock-owned "Auto Hide All" button.** A pure function for the consumer's menu is enough (D14).
- **Animation beyond a short slide**, which `prefers-reduced-motion` turns off.

## 5. Design

### 5.1 The layout

**D1. A new list, `autoHidden`.**

```ts
export interface DockAutoHiddenGroup {
  side: DockTraySide;
  /** The stack's panes, in tab order. */
  panes: string[];
  activePane?: string;
  /** Where the stack stood, best first. Pinning puts it back at the first that holds. */
  at: DockPaneAnchor[];
  /** The slide-out's extent across its side, as a share of the docked area. */
  share?: number;
}

export interface DockLayout {
  // root, floating, toolbars, closed …
  autoHidden?: DockAutoHiddenGroup[];
}
```

- **Intake carries it**: `toDockSnapshot`, a sanitizer, `cloneDockSnapshot` and `normalizeDockSnapshot`.
  Normalize drops unknown and duplicate panes, a pane that is also open elsewhere (the other place wins), and
  empty groups.
- **An auto-hidden pane is open.** `dockPaneNames` lists it, so `isDockPaneOpen` and `openDockPane` treat it as
  open, and `closed` never holds it.
- **No pixels** (#474 D13): `share` is a fraction, as the `beside` anchor's is.

**D2. A group is the whole stack** (Visual Studio's default, Q1). One pin button, one meaning: the stack leaves
the tree together and comes back together.

**D3. Which side.** The edge of the docked area that the stack touches. A pure function over the tree,
`dockAutoHideSide(root, stack)`: a stack touches the left edge if it is the first child of every horizontal split
above it, and so on. Where it touches two edges, the edge across its own split wins (a column at the left goes
left). Where it touches none, the measured rects decide. S3 settles the rule with a table of cases.

**D4. Pinning puts it back.** The group's `at` comes from `dockPaneAnchors` for the stack, without its own
stack-mates (they travel with it): its `beside` anchors and, for a docked stack, nothing else. Pinning tries them
in order with a new `placeStackAt`. If none holds, the stack docks along its group's `side` with its `share`
(`dockNodeAtEdge`), which puts it back on the side it came from.

**D5. A new anchor kind, `{ kind: 'autoHidden'; side }`.** A pane closed from a slide-out reopens on its strip,
joining its group if the group is still there.

### 5.2 The strips and the slide-out

**D6. Four strips, inside the docked area.** The docked area becomes a grid: a strip on each side and the tree in
the middle. The trays stay outside, as now. An empty strip takes no space. Each pane of each group is one tab,
groups separated by a gap, in the order they were hidden. The tabs on the left and right strips run vertically
(S1).

**D7. The slide-out renders in the dock root,** absolutely positioned in the docked area against its side, above
the tree and below the floating layer (S1 picks the z-order). It shows the group as a tool stack (#474 D8): the
caption with the title, the pin button and the ×, and tabs at the bottom when the group has two or more panes. The
active pane's host is seated in it by `data-dock-pane-body`, as anywhere else.

**D8. Its size.** Its extent across its side is `share` × the docked area's extent. It is clamped by the
group's per-axis bounds (#493 D4), and by the docked area. Its default is the share the stack had when it was
hidden. Its inner edge is a resizer, by pointer and by the arrow keys, and writes `share` back. Along its side it
spans the whole docked area. Its content scrolls (#493 D7).

**D9. One slide-out at a time.** Opening another group's tab closes the open one.

### 5.3 Behaviour

**D10. Opening.** A press, Enter or Space on a strip tab opens the slide-out with that pane active, and moves
focus into it (to the caption's title button). Pressing the open pane's tab again closes it. Opening on hover is
Q2.

**D11. Closing (sliding back).** The slide-out closes when:
- focus moves out of it and out of its strip, except into an overlay opened from inside it (a dropdown or a
  tooltip in a palette renders into a body host; S2 decides how the dock recognises one);
- a pointer press lands outside it and outside its strip;
- Escape is pressed inside it. Focus returns to the strip tab.
It does not close during a drag, a resize or move mode.

**D12. Pinning, moving and closing from the slide-out.**
- **The pin button** pins the group (D4). **Shift+click on a strip tab** pins too (Visual Studio).
- **Move mode** works from the caption's title, as on any tool caption. Committing a drop pins the group at the
  drop: docked, beside, along an edge or floating.
- **The ×** closes the active pane (#474's tool caption rule). Its anchor is D5.

**D13. The pin button.** In a docked tool stack's caption, beside the ×: "Auto-hide {title}". In the slide-out:
"Pin {title}". The label carries the state, because the button moves the pane; it has no `aria-pressed`.

**D14. Pure functions**, like `closeDockPane` (#474 D15):
- `autoHideDockPane(layout, pane, panes)`: hides the stack holding `pane`;
- `pinDockPane(layout, pane, panes)`: pins the group holding `pane`;
- `isDockPaneAutoHidden(layout, pane)`;
- `autoHideAllDockPanes(layout, panes)`: every docked tool stack that may be hidden.
- **`showDockPane` on an auto-hidden pane** opens its slide-out. The layout carries no visual state, and React
  exposes no methods (#474 §2.2), so S4 decides how the core learns it should open.

**D15. The gate: `pinnable?: boolean`** in `DockPaneOptions`. `false`: the pane is always pinned and its caption
has no pin button. It defaults to `true` for `kind: 'tool'`; documents and toolbars never auto-hide. A stack is
hidden only if every pane in it is pinnable.

### 5.4 Accessibility

- **The strip** is a `toolbar` with a roving tabindex once hydrated (one Tab stop per strip, the arrows move along
  it), labelled "Auto-hidden panes, left" and so on. S5 checks it against the APG toolbar pattern.
- **A strip tab** is a `button` with `aria-expanded` and `aria-controls` naming the slide-out: the APG
  [disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/).
- **The slide-out** is not a dialog: it traps nothing and is not modal. The stack inside keeps its `region`. Its
  focus follows the APG dialog rules for opening and Escape: focus goes in, and Escape returns it to the invoker.
- **Announcements**, one channel each: "Draw auto-hidden, left", "Draw pinned".
- **Labels** are `DockLabels` entries, localizable like the rest.
- **Reduced motion:** no slide.

### 5.5 Cross-cutting

- **No-JS: Tier 2.** The server renders the strips, with their tabs `disabled` until hydrated, as the floating ×
  is. The slide-out is closed, so it is not rendered. The panes' content waits in parking.
- **Fronts.** The strips and the slide-out are new markup in `templates/dock-manager.view.vue`, the pin button in
  the caption of `templates/dock-node.view.vue`. The compiler generates all four fronts. Angular renders the
  slide-out in the dock root, not a body host, so SSR and hydration see the same tree.
- **Output.** No new output: `layoutChange` carries every auto-hide and pin. Q7.

## 6. Decisions

| # | Decision | Rejected |
|---|---|---|
| D1 | A new `autoHidden` list in the layout | A flag on the stack in the tree: the tree would hold panes that take no room, and every tree walk would have to skip them |
| D2 | A group is the whole stack | The active pane only: a second mode behind an option, as in Visual Studio |
| D3 | The side from the tree, rects as the fallback | Always the nearest edge by geometry: the same layout could hide to different sides on different screens |
| D4 | Pinning uses the stack's anchors, then its side's edge | Always the edge: the stack would not come back where it stood |
| D5 | A closed auto-hidden pane reopens on its strip | It reopens floating: the user hid it, and expects it hidden |
| D6 | Strips inside the docked area | Strips outside the trays: a toolbar would stand between a strip and the window it opens |
| D7 | The slide-out renders in the dock root | A body-host overlay (CLAUDE.md's rule for popups): the slide-out belongs to the dock's area and must SSR as the same tree |
| D9 | One slide-out at a time | Several: they would overlap on the same side |
| D13 | The label carries the state | `aria-pressed`: the button moves the pane rather than toggling a setting |
| D15 | `pinnable` gate, tools only | Every kind |

## 7. Risks

- **Overlays inside a slide-out.** A palette's dropdown renders into a body host outside the dock. A naive
  focus-out rule closes the slide-out as soon as the dropdown opens. S2 must settle the rule before M4.
- **The docked area changes size.** A strip appearing narrows the tree by its width, which moves the drawing under
  the cursor. Mercator fought exactly this with trays (#474 Q2). Here it follows a user's own press, once. The
  strip's width is constant, so later hides on the same side move nothing.
- **Hit-testing.** Toolbar drags target trays, and pane drags target edge guides. Neither may land on a strip. S1
  checks it.
- **Integrity and seating.** `verifyIntegrity` and `seatPaneHosts` both assume a pane is rendered in a known
  place. Each gets a case for strips and the slide-out, with a spec.
- **Coverage.** The model changes are pure `core/*` functions with specs, where the coverage gate can see them.

## 8. Open questions (for the owner)

| # | Question | Recommendation | Why |
|---|---|---|---|
| Q1 | Does the pin hide the whole stack or only the active pane? | **The whole stack** (D2) | Visual Studio's default. One button, one meaning |
| Q2 | Does hovering a strip tab open the slide-out (Visual Studio does, after a delay)? | **Press only**, for now | Touch has no hover, and a hover that opens an overlay is easy to trigger by accident. It can be added later as an input, without breaking anything |
| Q3 | Where do the strips go: inside the docked area, or outside the trays? | **Inside** (D6) | The tab sits next to the window it opens |
| Q4 | Which panes may auto-hide? | **Docked tool stacks only** (D15) | As in Visual Studio. A document hidden at the edge has nowhere to slide back from |
| Q5 | "Auto Hide All": a dock button, or a pure function? | **A pure function** (D14) | The dock has no window menu. The consumer's menu calls it |
| Q6 | Does the slide-out's size persist as a share or in pixels? | **A share** (D1) | #474 D13: no pixels in a stored layout |
| Q7 | A new output (`panesAutoHidden`)? | **No** | `layoutChange` carries it, and nothing in Mercator needs a separate event. Can be added later |

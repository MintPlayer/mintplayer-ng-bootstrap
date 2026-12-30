# PRD — Flowchart editor (#187)

Issue: [#187](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/187) · Plan:
[flowchart-187-plan.md](./flowchart-187-plan.md) · Status: **Draft, 2026-12-30.** No spike has run and no code is written.
Two questions are open (§9).

The issue is the list of requirements and is not repeated here. This document says how they are met, what was found in
the code and in the literature, and what is still a guess.

## 1. The problem

There is no diagram editor in this workspace. The first user is Mercator's circuit simulator (MintPlayer.Spark#964, decision
D34): a user draws what the pins of a microcontroller do, and while the simulation runs the chart shows the active block.
On a desktop and on a phone. The owner chose a complete library at once, over a small one that grows.

The library knows nothing of circuits. The app supplies the kinds of block, how they look, what may be connected, and what
the chart means. The library never runs a chart.

## 2. What it looks like to an app

```ts
import { FlowEditor } from '@mintplayer/ui-core/flowchart';
import { layeredLayout } from '@mintplayer/ui-core/flowchart-layout';

const editor = new FlowEditor({
  chart,                                  // plain JSON
  kinds: [{ kind: 'set-pin', label: 'Set a pin', shape: 'process', ports: [...] }],
  canConnect: (from, to) => to.kind !== 'start' || 'Nothing can lead to the start.',
  layout: layeredLayout,                  // leave it out and it is not shipped
});

editor.mark({ active: ['b7'] });          // 60 times a second: no document change, no undo step
```

```html
<bs-flowchart [editor]="editor" (chartEdit)="save($event)">
  <ng-template bsFlowBlock let-block>…</ng-template>
</bs-flowchart>
<bs-flowchart-palette [editor]="editor" />
<bs-flowchart-minimap [editor]="editor" />
<bs-flowchart-outline [editor]="editor" />
```

A simple app needs no `FlowEditor`: `<bs-flowchart [(chart)]="chart" />` makes its own. React, Vue and Lit get the same
components, generated as usual. The exact slot syntax per front is whatever the compiler emits.

## 3. What was found

### 3.1 In this repository

Read in the code at `5cb64ef29`; nothing was run. Items marked (inferred) follow from the code but were not seen happening.

| # | Finding | Consequence |
|---|---|---|
| F1 | **Confirmed: a Lit partial always emits `html`** (`emit-lit.mjs`, the generated function's `return`). `v-if` and `v-for` *inside* an `<svg>` do emit `svg`. An Angular partial becomes a top-level `ng-template`, so it likely has the same fault (inferred). | A partial rooted at `<g>` or `<path>` never draws, without any error. D16, S1 |
| F2 | **Every `setState` runs the whole `view()` again**, in all four fronts. The DOM writes are diffed; the bags are not memoised. There is no partial subscription. | 500 blocks can't go through the state on every frame. D5, D6, S2 |
| F3 | The bags of Angular and Lit compare with the *previous bag*, not with the DOM, and refuse `style` and `href`. The splitter writes styles directly during a drag. | A direct write survives unrelated renders, but nobody undoes it on a cancel. D5 |
| F4 | Scoped slots in a `v-for`, recursion, and several components in one entry all exist (tile manager, dock, ribbon). | The `block` slot and the companions need nothing new. |
| F5 | React fronts have no imperative methods. | Undo, fit and "go to a block" need an object the app holds. D1 |
| F6 | The hierarchy chart's pan and zoom is bound to its own content, never below 100 %, and its gestures are closures in that chart. No other pinch code was found. | New maths, one shared gesture. D8 |
| F7 | `DragGesture` (4 px threshold, 600 ms hold, no DOM), `Announcer`, `placeAtPoint` and `SupersedingRequest` fit as they are. | Reused. |
| F8 | `context-menu` has no long press and no public way to open at a point; the file manager has its own long press. `sortable` drops only between lists, not at a point. `roving` goes by index. `virtual-window` knows only rows of a fixed height. | Missing pieces: §4.7 |
| F9 | No history, no SVG or PNG export and no print code exist. | New: `history`, `flowchart-export` |
| F10 | `mintplayer-dijkstra` takes a ready-made graph with string keys, has no early exit, and sorts its queue again on each push. | Not used. The router is its own. |
| F11 | `sortable` has the best precedents: `messages` with functions in it, and `canDrop` / `confirmDrop` to refuse. No component has a cancelable "before" event. | D3, D4 |

### 3.2 Outside

- **Orthogonal routing.** The visibility-graph method of Wybrow, Marriott and Stuckey (libavoid) took 306 ms for 143
  connectors and 2.0 s for 413, in C++ in 2009 ([paper](https://people.eng.unimelb.edu.au/pstuckey/papers/gd09.pdf)). So
  about 2 to 5 ms each: routing *everything* in a frame is out, routing the few that a drag touches is not.
- **Layered layout.** ELK's defaults are greedy cycle breaking, network simplex for the layers, a layer sweep, and
  Brandes-Köpf for the coordinates ([reference](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html)).
  Brandes-Köpf has a published [erratum](https://arxiv.org/pdf/2008.01252): an implementation from the original paper alone
  is wrong. It has no notion of a main path.
- **Licences.** libavoid is LGPL-2.1, ELK EPL-2.0, dagre MIT. We work from papers and **don't read or copy their source**.
- **2.5.7 Dragging:** a keyboard alternative doesn't meet it; a single pointer without dragging must do
  ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)). **2.5.8 Target size:** 24 × 24 CSS px,
  or 24 px circles that don't overlap, or an equivalent control that is large enough. Zooming in doesn't count
  ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
- **Touch is real work:** bpmn-js 17 removed its touch support as an unmaintained burden
  ([post](https://bpmn.io/blog/posts/2024-bpmn-js-17-removing-touch-interaction-support)).
- **Sharp text:** a permanent `will-change: transform` keeps Chromium from drawing again at the new scale
  ([Chrome](https://developer.chrome.com/blog/re-rastering-composite)).
- **PNG:** an SVG with `foreignObject` from a `data:` URL doesn't taint the canvas in Chromium. Safari wasn't verified. S6.
- **Mermaid** has no positions, so a round trip through it loses them ([syntax](https://mermaid.js.org/syntax/flowchart.html)).

Not read: the network simplex paper of Gansner et al. (only its abstract page), and what maxGraph does.

## 4. Design

### 4.1 Entry points

| Entry | In | Holds |
|---|---|---|
| `flowchart` | ui-core and the four fronts | `FlowEditor`, the document functions, the router, and four components: `flowchart`, `-palette`, `-minimap`, `-outline` |
| `flowchart-layout` | ui-core | `layeredLayout(chart, options)` |
| `flowchart-mermaid` | ui-core | `parseMermaid(text)`, `toMermaid(chart)` |
| `flowchart-export` | ui-core | `toSvg`, `toPng`, `printFlowChart` |
| `pan-zoom` | ui-core | Unbounded viewport maths, and the gesture: wheel, pinch, drag |
| `history` | ui-core | Undo and redo over anything that has an inverse |

The three plain-TypeScript entries are the same for each framework and are imported from ui-core. `flowchart` never imports
them: the app hands the layout to the editor.

### 4.2 The editor object

`FlowEditor` is a `Machine` (`ui-core/store`) that owns the document, the selection, the view, the marks and the history.
It has no DOM, so nearly every rule can be tested without a browser. A component subscribes in `attach` and lets go on
`api.signal`. The view function reads the editor's snapshot, so the server renders from the same object. An app makes one per
request on the server, never one for the module.

`chart` is also a two-way model of `<bs-flowchart>`. A `chart` that the component didn't write itself replaces the document
and **clears the history**: undoing into a document that is gone would corrupt it.

### 4.3 The document

```ts
interface FlowChart {
  version: 1;
  blocks: FlowBlock[];             // id, kind, x, y, width, height, text, tone?, data?, ports?, group?, lane?, chart?
  connections: FlowConnection[];   // id, from: {block, port}, to: {block, port}, label?, line?, waypoints?
  groups: FlowGroup[];             // id, label, folded?, parent?
  lanes?: FlowLanes;               // direction, and an ordered list of { id, label, size }
}
```

- Units are CSS px at 100 %, whole numbers.
- **Routes are not in it.** They are worked out from the blocks and the user's waypoints, and cached per document.
- A sub-chart is a `chart` in a block. The surface shows one level at a time, with a path back up; which level is view state.
- `folded` is in the document: folding moves things, and the next reader should see the same picture.
- `tone` names a theme colour (`primary`, `danger`, …), never a CSS value.
- `parseFlowChart(value)` checks anything from outside: a file, a paste, a server. It reports what is wrong (unknown version,
  double id, a connection to nothing, a group in itself) and never repairs in silence.

### 4.4 Changes

One edit is a name and a list of patches, each of them add, remove or update on one of the four collections:

```ts
interface FlowEdit { readonly name: 'move' | 'connect' | 'insert' | 'layout' | …; readonly patches: readonly FlowPatch[] }
applyFlowEdit(chart, edit): FlowChart
invertFlowEdit(chart, edit): FlowEdit
```

Inserting a block in a connection is one edit of four patches, so it is one undo step. `canChange(edit, chart)` returns `true`
or the reason why not, as text that is shown and announced. It is asked for undo and redo too. `chartEdit` reports the edit
that was made. `canConnect(from, to, chart)` works the same way and is also asked while a target is being chosen, so ports that
refuse can look it. `loops: false` refuses a cycle.

### 4.5 Drawing

- One scene element with `transform: translate() scale()`; in it one SVG with all connections, and above that the blocks as
  absolutely placed HTML. No `will-change` at rest.
- A block's outline is an SVG path in the block, from `shapePath(shape, width, height)`. `shapePort(...)` puts a port on the
  outline and not on the box: the side of a "data" parallelogram leans.
- **Arrowheads and line jumps are paths we compute, not `<marker>`.** Markers need ids that are unique per page and a
  colour that follows the line, and would have to be proven in four fronts and in the export.
- **The hot path.** During a gesture the core writes directly to the DOM, once per frame: the scene's transform, the dragged
  blocks' position, the `d` of the routes concerned, and the marks. At the end it writes the final values **to the same
  properties the template binds**, and then commits the state. The render that follows, whenever a zoneless front does it, sets what
  is already there, so nothing jumps. On Escape or a refusal the state doesn't change, so no render comes: the core puts the
  old values back itself.
- **Culling.** Blocks and connections outside the window plus a margin aren't rendered. The set changes only when the
  view leaves the margin. A focused, selected or dragged block always stays.
- **Without JavaScript** the server renders the whole chart, unculled, in a surface that scrolls. The client hydrates the
  same tree and culls only after `attach`.

### 4.6 Routing and layout

**Router.** A* over a sparse grid made from the blocks' edges and the ports, with the direction in the search state and a price
for each bend. Whole numbers and fixed tie-breaks, so the server and the client find the same route. During a drag only the
connections on the dragged blocks, and those whose route now runs into them, are routed again. If a frame's budget is used up,
the rest is drawn as a plain elbow and routed after the drop. Parallel lines are spread apart after the drop, not during it.

**Layout.** Break cycles depth-first from the start block in document order; network simplex for the layers; median sweeps
with swaps for the order; network simplex again for the coordinates. The *main path* follows the first exit of each block (an
app can name another), and its connections weigh so much that it comes out straight. The other exits leave at the side by
their port. Returning connections run in a lane kept free along the outside. A group is laid out first and then placed as one
block. Lanes limit where a block may stand across the direction of flow. It is one edit, so one undo step.

### 4.7 Pieces that become shared

| Piece | From | Also used by |
|---|---|---|
| `ui-core/pan-zoom` | new maths; the pinch and wheel gesture out of the hierarchy chart | the hierarchy chart, moved over in this pull request |
| `ui-core/history` | new | nothing yet |
| `openAt(point)` and a long press in `context-menu` | the file manager's long press | the file manager, only if it stays a small change |

### 4.8 Input

| | Pointer | Taps or clicks only (2.5.7) | Keyboard |
|---|---|---|---|
| Add | drag from the palette | tap a kind, tap the place; or "+" on a free exit | the kind in the palette, Enter; or `+` on a block |
| Move | drag | *Move* in the block's toolbar, tap the place | Alt+arrows; Shift for a larger step |
| Resize | drag a corner | *Size* in the toolbar: width and height | the same fields |
| Connect | drag from a port | tap a port, tap the target | `C`, arrows choose, Enter, Escape |
| Move an end | drag the end | tap the end, tap the target | in the connection's menu |
| Waypoint | drag the line | *Add a bend*, tap the place | in the connection's menu, arrows move it |
| Select several | rubber band | *Select several* in the toolbar | Shift+arrows, Ctrl+A |
| Pan, zoom | wheel, drag, pinch | buttons, a tap in the minimap | Ctrl+arrows, `+`, `-`, `0`, with Ctrl |

The keys are a proposal; S5 checks them against screen readers and the browsers' own shortcuts. A single letter works
only while the surface has focus (2.1.4).

- **Ports.** A press belongs to the nearest port within 12 CSS px, worked out in screen px, so the drawn dot can be small and
  the target stays 24 px at each zoom. When zooming out brings two ports closer than 24 px, ports stop being targets and a tap
  goes to the block, whose toolbar has *Connect* with a list of its exits: the "equivalent" exception.
- **Copy and paste** use the page's own `copy`, `cut` and `paste` events with JSON as text, so it works between charts and tabs.
  A paste goes through `parseFlowChart` and gets new ids.
- **Text** is edited in place. If it needs more room, the block's new height is part of the same edit.

### 4.9 Accessibility

- The surface is one tab stop. Arrow keys move the focus between blocks by where they stand; two more keys follow a
  connection forward and back. Which role makes screen readers pass the arrow keys on is **not known**: `application` on the surface alone, or
  `listbox` with options. S5 decides; `application` is the starting point, because an option can't hold ports or the app's
  own controls.
- A block's name says what it is and where it leads: "Decision, *Pin 3 high?*, yes to *Set pin 5*, no to *Wait*". Marks and
  errors are part of it. Drawn lines are hidden from the accessibility tree.
- **The outline is the full alternative**, not a summary: a nested list of real buttons in which each block and connection
  can be added, renamed, connected, moved in the order, and deleted. It is what a screen reader on a phone uses.
- "Active" is a thick ring and an icon as well as a colour. It is **not** announced: 60 changes a second can't be. The app may
  announce what it finds important with `editor.announce(text)`.
- Moving the view to a block jumps under reduced motion.

### 4.10 Right to left, and texts

The scene is always left to right: a chart is a drawing, and mirroring the coordinates would make two readers of one file see
two charts. Texts in blocks follow their own direction; the toolbar, palette and outline mirror. Arrow keys mean the
direction on the screen. All texts go through `messages`, with functions for the ones that have names in them, as in `sortable`.

## 5. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | A `FlowEditor` object that the app may hold; the four components take it as `editor`. | F5. It also connects a palette in one dock pane with a surface in another. |
| D2 | Selection, view, marks and level live in the editor, never in the document. | The issue's requirement. Undo can't trip over them. |
| D3 | An edit is a list of patches with one inverse, not a class per command. | Three verbs and four collections cover everything, and it is data: it can be logged, sent and replayed. |
| D4 | Refusing is a function that returns `true` or a reason. It is synchronous. | F11. A promise would leave the chart in a state that is neither. An app that must ask a server undoes afterwards. |
| D5 | Gestures and marks write to the DOM and then commit the same values. | F2, F3. |
| D6 | `editor.mark()` touches only the elements concerned. The state is brought up to date without a render of its own; the next render draws the same marks. | 60 a second on 500 blocks. |
| D7 | HTML for blocks, one SVG for lines. No canvas. | The app's own content, text, focus and the server all need real elements. |
| D8 | A new `pan-zoom`, and the hierarchy chart moves to it for the gesture and keeps its own limits. | Two pinch implementations would drift apart. |
| D9 | Ctrl or Cmd with the wheel zooms (a trackpad's pinch arrives like that). The plain wheel pans once the chart has focus; until then the page scrolls. | A chart in a long page must not trap the reader. Open: Q2 |
| D10 | No `<marker>`; arrowheads are paths. | §4.5 |
| D11 | Routes aren't saved. | They would go stale and make each move a large edit. |
| D12 | Network simplex for the layers and the coordinates, not Brandes-Köpf. | One solver used twice, and a weight can keep the main path straight. S4 can overturn it. |
| D13 | Zoom from 10 % to 400 %. | S2 measures at 25 % and 400 %. |
| D14 | Mermaid keeps what the document can hold: blocks, shapes, connections, labels, line styles, subgraphs and direction. `click`, `style` and `classDef` are dropped **and reported**. Positions don't survive; an imported chart is laid out if the app gave a layout. | A silent loss looks like a bug. |
| D15 | In an exported SVG, shapes, lines and the text of standard blocks are real SVG. Only an app's own block content becomes `foreignObject`. | Drawing programs mostly ignore `foreignObject`. |
| D16 | The compiler gives a partial that is used inside `<svg>` the SVG namespace, and refuses one used both inside and outside. | F1: today it fails without an error. |

## 6. Limits

| What | Limit | Measured in |
|---|---|---|
| Drag or pan, 500 blocks and 700 connections, desktop | 95 % of the frames within 16.7 ms | S2 |
| Routes during a drag, 100 blocks | under 4 ms a frame | S3 |
| Marks | 60 a second, no `view()` run | S2 |
| Layout of 500 blocks | under 1 s; under 100 ms for 50 | S4 |
| Server rendering of 500 blocks and 700 connections | under 500 ms | S3 |
| An app that doesn't use the layout, Mermaid or the export | no byte of them in its bundle | M12 |

## 7. Not in this pull request

Running a chart, several people in one chart at once, BPMN, and a layout that keeps the old positions as far as it can.
Printing with the browser's own Ctrl+P prints what is in the window; `printFlowChart` prints the whole chart, because blocks
outside the window aren't in the page and no front can render them in time for `beforeprint`.

## 8. Risks

| Risk | What we do |
|---|---|
| **The size.** This is as large as the dock and touches the compiler. | The spikes come first and each has a way out. The headless part (M1 to M4) can be tested complete before anything is drawn. |
| F2: even the *visible* blocks cost too much when the culled set changes. | S2. Way out: keep the bags per block and reuse them while the block hasn't changed. |
| The chart readable to the owner isn't readable to others. | S4 has ten real charts, fixed before the code. |
| No role works in all screen readers. | The outline doesn't depend on it. |
| One finger pans the chart, so a chart as large as the phone can't be scrolled past. | The demo and docs say to leave a margin. A read-only chart that fits the window lets the page scroll. |
| A paste or a file from a stranger. | `parseFlowChart`; text is never HTML; no URLs in the document. |

## 9. Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| Q1 | **May the layout and the router be written in Polyglot?** For: Mercator's D31 writes everything that computes in it, its release has Linux binaries for our CI, and a .NET server could lay out a chart. Against: nothing asks for a layout on .NET today, it adds a generator step to a repository whose rule is one *TypeScript* core, and floats aren't promised to be equal between languages (whole numbers would be). | **TypeScript now.** Both are pure functions on plain numbers, in files of their own, so moving them later changes nothing for an app. If you already want the .NET side, say so before S3: then the spikes are written in Polyglot at once. |
| Q2 | D9: may the plain wheel scroll the page until the chart has focus? | **Yes.** Other editors take the wheel at once, which suits a page that is only an editor; `wheel: 'always'` can give them that. |

## 10. Tests

- **Unit, without DOM:** each patch and its inverse (random edits, undone, give the same document); `parseFlowChart` on broken
  input; the router on fixed cases, and the same input twice; layout on the ten charts of S4; Mermaid there and back;
  the pan-zoom maths at 10 %, 100 % and 400 %; the history, also with refusals.
- **Core:** the gestures; Escape puts the DOM back; a refusal does too; `reattach.spec.ts` with a drag under way.
- **`flowchart.aria.spec.ts`:** names, roles and states after edits too, and the outline.
- **Compiler:** an SVG partial in the four fronts, and the refusal of a mixed one.
- **e2e:** drag at 25 % and 400 %, pinch, tap to connect, the whole chart by keyboard, no JavaScript, hydration without a
  difference, copy between two charts.
- **By hand (owner):** NVDA, and a real phone.

# PRD — Flowchart editor (#187)

Issue: [#187](https://github.com/MintPlayer/mintplayer-ng-bootstrap/issues/187) · Plan:
[flowchart-187-plan.md](./flowchart-187-plan.md) · Status: **Built, 2026-12-30**, M0 to M12 of the plan. Q1 and Q2 are answered (§9): as much
as possible is written in Polyglot. Open, and the owner's: a screen reader and a real phone (S5), and whether the ten charts of
S4 read well. Where the code differs from the first draft, this text was changed and says so.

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
  canConnect: (from, to) => to.block.kind !== 'start' || 'Nothing can lead to the start.',
  layout: layeredLayout,                  // leave it out and it is not shipped
});

editor.mark({ active: ['b7'] });          // 60 times a second: no document change, no undo step
```

```html
<bs-flowchart [editor]="editor" (chartEdit)="save($event)">
  <ng-template bsFlowchartBlock let-block="block">…</ng-template>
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
| F1 | **Confirmed: a Lit partial always emits `html`** (`emit-lit.mjs`, the generated function's `return`). `v-if` and `v-for` *inside* an `<svg>` do emit `svg`. An Angular partial becomes a top-level `ng-template` and has the same fault. **Both seen in a browser** ([S1](./spikes/issue-187/S1-svg-partials.md)); React and Vue are right. | A partial rooted at `<g>` or `<path>` never draws, without any error. D16, S1 |
| F2 | **Every `setState` runs the whole `view()` again**, in all four fronts. The DOM writes are diffed; the bags are not memoised. There is no partial subscription. | 500 blocks can't go through the state on every frame. D5, D6, S2 |
| F3 | The bags of Angular and Lit compare with the *previous bag*, not with the DOM, and refuse `style` and `href`. The splitter writes styles directly during a drag. | Nobody undoes a direct write on a cancel. **And a bound `:style` doesn't survive an unrelated render in Vue and Lit** (seen in S2; this row said it did): they write the whole style again. A bag's attribute wasn't tried. D5 |
| F4 | Scoped slots in a `v-for`, recursion, and several components in one entry all exist (tile manager, dock, ribbon). | The `block` slot and the companions need nothing new. |
| F5 | React fronts have no imperative methods. | Undo, fit and "go to a block" need an object the app holds. D1 |
| F6 | The hierarchy chart's pan and zoom is bound to its own content, never below 100 %, and its gestures are closures in that chart. No other pinch code was found. | New maths, one shared gesture. D8 |
| F7 | `DragGesture` (4 px threshold, 600 ms hold, no DOM), `Announcer`, `placeAtPoint` and `SupersedingRequest` fit as they are. | Reused. |
| F8 | `context-menu` has no long press and no public way to open at a point; the file manager has its own long press. `sortable` drops only between lists, not at a point. `roving` goes by index. `virtual-window` knows only rows of a fixed height. | Missing pieces: §4.7 |
| F9 | No history, no SVG or PNG export and no print code exist. | New: `history`, `flowchart-export` |
| F10 | `mintplayer-dijkstra` takes a ready-made graph with string keys, has no early exit, and sorts its queue again on each push. | Not used. The router is its own. |
| F11 | `sortable` has the best precedents: `messages` with functions in it, and `canDrop` / `confirmDrop` to refuse. No component has a cancelable "before" event. | D3, D4 |

**Polyglot** (0.12.0, the released version; run, [S0](./spikes/issue-187/S0-polyglot.md)):

| # | Finding | Consequence |
|---|---|---|
| F12 | A generic document, a union of patches and an editor with a "refuse" function compile. The TypeScript passes `tsc --strict`; C# is emitted too (not compiled). | D17 is possible |
| F13 | A `record` becomes a TypeScript **class** with `equals()`. A plain object from `JSON.parse` doesn't have its type. | D18 |
| F14 | `data: D?` with a type parameter becomes `{ tag: 'Some', value }`, and would be saved like that. `data: D` is needed. | D18 |
| F15 | `List<(List<i32>) => i32>()` doesn't parse: a function type with a generic parameter, as an explicit type argument. An annotation with `= []` does. | Reported: [Polyglot #133](https://github.com/MintPlayer/MintPlayer.Polyglot/issues/133) |
| F16 | Two Polyglot projects that share a class each emit their own copy (Polyglot #129). Its P47 plan solves that with library packages, and makes the CLI installable through npm. P47 is planned, not built. | D19, D20 |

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
- **PNG** ([S6](./spikes/issue-187/S6-export.md), measured in three engines): an SVG with `foreignObject` can be read back from a canvas when it
  comes from a `data:` URL. From a `blob:` URL Chromium and WebKit refuse. WebKit draws positioned HTML in it in the wrong place.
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

The three entries without a component are the same for each framework and are imported from ui-core. `flowchart` never imports
them: the app hands the layout to the editor.

**What is written in what** (D17):

| Polyglot (`.pg`) | TypeScript |
|---|---|
| The document, patches, inverse, and the check of a document | Reading JSON into the document and back |
| The history | `FlowEditor`: a thin `Machine` round the Polyglot model |
| The editor's model: selection, edits, groups, lanes, sub-charts, align, snap, what a copy holds, rules | Clipboard *events*, pointer and keyboard events |
| Shapes, ports, the router, line paths with their jumps and arrowheads | The hot path: writing to the DOM |
| The layout | The `view()` with its attribute bags, the manifest, the template |
| Mermaid, both ways | |
| The nearest block in a direction; the pan and zoom maths | Focus, announcements, menus, the pan and zoom *gesture* |
| What the outline says about each block | The outline's component |
| The SVG text of shapes, lines and standard blocks | An app's own content in an export, fonts, PNG, print |

The rule: **if it needs no browser, it is Polyglot.**

### 4.2 The editor object

`FlowEditor` is a `Machine` (`ui-core/store`) round a Polyglot model. Together they own the document, the selection, the view, the marks and the history.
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
  groups?: FlowGroup[];            // id, label, folded?, parent?
  lanes?: FlowLanes;               // direction, and an ordered list of { id, label, size }
}
```

- This is the JSON that an app sees and saves. Inside, the same document is Polyglot records (F13). `FlowEditor` converts on
  the way in and out, once per document and not per frame, and hands back the *same* object when nothing changed, or a
  controlled app would loop.
- An app's `data` passes through untouched and is never looked into.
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
invertFlowEdit(edit): FlowEdit
```

A patch holds the item before and after, and its places in the document's order. So an edit can be inverted without the chart it was
made on, and undo gives back the same document, order included.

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
  old values back itself. **A render for another reason during a gesture** (a mark, an input) can write the old position: the core sees
  that with a `MutationObserver`, which runs before the next frame is drawn, and paints the gesture again. S2 tests this.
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
their port. A returning connection takes no part in the ordering: the router leads it round the blocks (S4: with a place of its own in
each layer it pushed other branches aside). A group is laid out first and then placed as one
block. Lanes limit where a block may stand across the direction of flow. It is one edit, so one undo step.

**The Reflow button** does this for the whole chart. It is in the toolbar of each chart that can be changed and has a layout, also while
something is selected (owner, 2026-12-30): after a drag the dragged block is selected, and that is when it is wanted. It shows its name,
since no icon explains it, and says so when everything is in its place already. With several blocks selected, the menu has "Reflow the
selection".

### 4.7 Pieces that become shared

| Piece | From | Also used by |
|---|---|---|
| `ui-core/pan-zoom` | new maths; the pinch and wheel gesture out of the hierarchy chart | the hierarchy chart, moved over in this pull request |
| `ui-core/history` | new | nothing yet |

`context-menu` stays as it is. The draft gave it an `openAt(point)` and a long press; the flowchart draws its own menu inside its root
instead, as the dock and the file manager do, because the menu's pages ("Connect", then the targets) are the chart's state.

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

As built: in the palette a finger scrolls the list, so there it is a tap on the kind and a tap on the place; dragging from it is for a
mouse or a pen. On the chart a finger drags only a block that is selected already, and pans otherwise. Ctrl+arrows pan.

Further keys: N and P go along the connections, Shift+F10 opens the menu, Ctrl+0 shows the whole chart, Alt+Shift+arrows take five
steps. The keys are a proposal; S5 checks them against screen readers and the browsers' own shortcuts. A single letter works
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
| D9 | Ctrl or Cmd with the wheel zooms (a trackpad's pinch arrives like that). The plain wheel pans once the chart has focus; until then the page scrolls. | A chart in a long page must not trap the reader. `wheel: 'always'` is there for a page that is only an editor. Left to the design by the owner (Q2). |
| D10 | No `<marker>`; arrowheads are paths. | §4.5 |
| D11 | Routes aren't saved. | They would go stale and make each move a large edit. |
| D12 | Network simplex for the layers and the coordinates, not Brandes-Köpf. | One solver used twice, and a weight can keep the main path straight. S4 can overturn it. |
| D13 | Zoom from 10 % to 400 %. | S2 measures at 25 % and 400 %. |
| D14 | Mermaid keeps what the document can hold: blocks, shapes, connections, labels, line styles, subgraphs and direction. `click`, `style` and `classDef` are dropped **and reported**. Positions don't survive; an imported chart is laid out if the app gave a layout. | A silent loss looks like a bug. |
| D15 | In an exported SVG, shapes, lines and the text of standard blocks are real SVG. Only an app's own block content becomes `foreignObject`, loaded from a `data:` URL. | Drawing programs mostly ignore `foreignObject`, and WebKit misplaces positioned content in it (S6). The docs of the `block` slot say so. |
| D16 | The compiler gives a partial that is used inside `<svg>` the SVG namespace, and refuses one used both inside and outside. | F1: today it fails without an error. |

| D17 | **Everything that computes is written in Polyglot; TypeScript only for what touches the browser** (owner, 2026-12-30, Q1). The table in §4.1 is the border. | The owner's choice, and the same as Mercator's D31: its check and interpreter of a chart can use the very same document. |
| D18 | The public document is plain JSON; Polyglot records stay inside. Records have `data: D`, never `D?`. | F13, F14. The issue asks for plain data, and a class would break `structuredClone`, state libraries and literals. |
| D19 | **One Polyglot project for all of ui-core**, whose output is routed to each entry's `src/generated/`. It is not committed, like all generated code here. | F16: with a project per entry, the layout would get its own `Block` class. |
| D20 | The project targets TypeScript only, and is packed as a Polyglot library (`.pg` sources in the npm package) as soon as P47 is released. No NuGet package from this repository. | Mercator then imports the document in its own `.pg`. By P47's D14 an app may generate C# for a library that has none. |
| D21 | The compiler comes from Polyglot's own SDK for npm, pinned to a version. Until that is released, a script takes the pinned 0.12.0 CLI. The build here must not need .NET. | The owner is reworking Polyglot into an SDK per language. The script is one file, to be deleted. |

## 6. Limits

| What | Limit | Measured in |
|---|---|---|
| Drag or pan, 500 blocks and 700 connections, desktop | 95 % of the frames within 16.7 ms: **16.7**, on the real component | S2, M12 |
| Routes during a drag, 100 blocks | under 4 ms a frame: **3.6** | S3 |
| Marks | 60 a second, no `view()` run | S2 |
| Layout of 500 blocks | under 1 s; under 100 ms for 50: **0.3 s and 4 ms** | S4 |
| Server rendering of 500 blocks and 700 connections | under 500 ms | S3 |
| Generated TypeScript against hand-written, router and layout | at most 1.5 times slower: **not measured**; the limits above are met, so it decides nothing | |
| An app that doesn't use the layout, Mermaid or the export | no byte of them in its bundle: **so** | M12 |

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
| **Polyglot is being reworked at the same time**, and #187 would wait for its release. | The spikes and M1 to M4 run on 0.12.0. Only D20 needs P47, and it can follow without changing the API. |
| Generated code is too slow in the router's inner loop (a checked index, i32 masks). | S3 measures the generated code. Way out: that loop on an `extern` typed array, as Mercator's solver does. |
| Something is missing in Polyglot halfway. | It becomes an issue there, and a way round here. TypeScript is the last resort, noted per file. |
| A paste or a file from a stranger. | `parseFlowChart`; text is never HTML; no URLs in the document. |

## 9. Questions, answered 2026-12-30 (owner)

| # | Question | Answer |
|---|---|---|
| Q1 | May the layout and the router be written in Polyglot? | **"As much code as possible in Polyglot."** The owner is reworking it to ship an isolated SDK per language. D17 to D21. |
| Q2 | May the plain wheel scroll the page until the chart has focus? | **Left to the design:** yes, D9. |

**Changed with this:** invariant 3 of `CLAUDE.md` called a core "ONE framework-neutral TypeScript core". Its point, one core and
four fronts, stands. It now says "in TypeScript, written by hand or generated from Polyglot" (owner, 2026-12-30).

## 10. Tests

- **Where:** the specs are Vitest, on the *generated* TypeScript, since that is what ships.
- **Unit, without DOM:** each patch and its inverse (random edits, undone, give the same document); `parseFlowChart` on broken
  input; the router on fixed cases, and the same input twice; layout on the ten charts of S4; Mermaid there and back;
  the pan-zoom maths at 10 %, 100 % and 400 %; JSON to records and back,
  with an app's `data` untouched; the history, also with refusals.
- **Core:** keys, text, menus and marks; `reattach.spec.ts` with an open menu and a text being typed. jsdom has no layout, so gestures are
  tested in the browser.
- **`flowchart.aria.spec.ts`:** names, roles and states after edits too, and the outline.
- **Compiler:** an SVG partial in the four fronts, and the refusal of a mixed one.
- **e2e, the same file in three demos:** a drag and its undo, Escape during a drag, Reflow, adding and typing by keyboard, a kind placed by
  two clicks, the outline, Mermaid both ways, a running program that refuses changes, view only. Without JavaScript: in Angular.
- **Tried once in a browser, not automated:** pinch, long press, resize, a bend, dragging from a port, copy and paste, 500 blocks.
- **Not tried:** a drag at 400 %, copy between two charts.
- **By hand (owner):** NVDA, and a real phone.

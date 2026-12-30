# Plan — Flowchart editor (#187)

PRD: [flowchart-187.md](./flowchart-187.md)

Status: **M0 to M12 are done, 2026-12-30.** Open is M13, with S5 and the verdict on S4: the owner. Branch `feat/flowchart-187`, from `master` at `5cb64ef29`. One pull request
for everything. The spikes come first; the sweep runs once, at the end; push once.

| Milestone | Scope | Done |
|---|---|---|
| Q | PRD §9: Polyglot for all that computes; the wheel left to the design | yes |
| S0 | Polyglot in this workspace: language, build, bundle | yes; the Nx target is M0's |
| S1 | Compiler: SVG partials in the four fronts | yes: broken in Lit and Angular, and the fix works in both |
| S2 | Surface: 500 blocks, 60 frames a second, sharp, right at each zoom | yes |
| S3 | Router: under 4 ms a frame | yes; built as the library's code |
| S4 | Layout: ten charts that a person can read | yes in numbers; the owner's verdict on the pictures is open |
| S5 | Accessibility: a chart of ten blocks by screen reader alone, and by taps alone | open: the owner, with M13 |
| S6 | Export: SVG, PNG and print in three engines | yes, with two rules; Safari and Inkscape open |
| M0 | PRD brought up to date with the spikes; the Polyglot project and its Nx target | done |
| M1 | Document, patches, inverse, `parseFlowChart`, `history` | done |
| M2 | `FlowEditor`: selection, clipboard, align, groups, lanes, sub-charts, rules, marks | done |
| M3 | Shapes, ports and the router | done |
| M4 | `flowchart-layout` | done |
| M5 | `pan-zoom`, and the hierarchy chart moved to it | done |
| M6 | Compiler fix (D16); the `flowchart` component: view, template, sheet, slots, culling | done |
| M7 | Editing with the pointer and by taps; context menu; text in place; snapping | done |
| M8 | Keyboard, names, announcements, outline | done |
| M9 | Palette and minimap | done |
| M10 | `flowchart-mermaid` and `flowchart-export` | done |
| M11 | Demos in Angular, React and Vue; docs; `CHANGELOG.md` | done |
| M12 | The sweep, the bundle check and the pull request | done: #524 |
| M13 | The owner: NVDA, a real phone. Then Mercator, after the release | |

## Spikes

Code and results go in `docs/prd/spikes/issue-187/`. Throwaway code: none of it is moved into the libraries. A measuring
script runs for about a minute at most. S0 comes before S3 and S4, which are written in Polyglot at once. S1, S2 and S6 depend on
nothing; S5 uses the page of S2.

### S0: Polyglot in this workspace (D17 to D21)

**Question.** Can the core be written in Polyglot, and does its output fit this build?

**Done** (2026-12-30, 0.12.0): the language can say it; [S0-polyglot.md](./spikes/issue-187/S0-polyglot.md).

**Left.**
1. One `pgconfig.json` for ui-core that routes two entries to their own `src/generated/`, where the second imports a record from
   the first. After the Vite build: is the class in the output **once**, and does an app with only `flowchart` get none of the layout?
2. An Nx target with inputs and outputs, before `codegen` and `compile-components`, cached, on Windows and on the Linux runner.
   Without .NET: the CLI from the GitHub release or from an npm package.
3. ESLint, coverage and the conformance specs over generated files: leave out, or let pass?
4. 1,000 blocks from JSON to records and back: time, and is `data` the same object?
5. Look again at the state of P47 and the new SDK, and replace the script of 2 if it is released.

**Good when** 1 and 2 work and 4 takes under 5 ms. **Otherwise** for 1: all `.pg` output in one internal entry that the others import.

### S1: SVG partials in the compiler (F1, D16)

**Question.** Where exactly does an SVG partial break, and does the namespace follow from where it is used?

**How.** A test component with a partial rooted at `<g>`, used in a `v-for` inside `<svg>`, with a `v-if` in it, a `<text>`, and a
`ref` on an SVG element. Generate the four fronts, and read `namespaceURI` in the browser and in the server's HTML. The reports say
Lit breaks (read in the code) and Angular probably does; `ref` types on SVG elements may not compile in Lit and React.

**Good when** all four fronts give `http://www.w3.org/2000/svg` on each node, before and after hydration.

**Otherwise** connections stay one inline `v-for` in one `<svg>`, which already works, and the compiler only gets the error.

### S2: the surface (F2, D5, D6, D7, D13)

**Question.** Do 500 blocks and 700 connections move at 60 frames a second in each front, and does the end of a gesture jump?

**How.** A generated component, not a hand-made page: the cost of the fronts is the point. Routes are plain elbows. Measure
frame times in Chromium, on production builds:

1. pan and zoom, all rendered and culled;
2. drag 1 block, and 50 selected ones;
3. 60 marks a second during a drag;
4. what one `setState` costs with 50, 150 and 500 blocks rendered, with and without bags kept per block;
5. the frame after a drop, after Escape and after a refusal: record positions with `requestAnimationFrame`, and expect no step back;
6. a render for another reason in the middle of a drag;
7. the pointer against the block at 25 % and 400 %: at most 1 px apart;
8. screenshots of text at 25 %, 100 %, 150 % and 400 % in three engines, during and after a zoom.

**Good when** 95 % of the frames take at most 16.7 ms in 1 to 3, and 5 to 8 are right in all four fronts.

**Otherwise**, in this order: keep the bags per block; a component per block; a larger margin with fewer changes of the culled
set. If zooming blurs: draw again at the end of the zoom.

### S3: the router

**Question.** Right-angled routes round 100 blocks in under 4 ms a frame, and all of 500 / 700 on the server in under 500 ms?

**How.** In Polyglot, with the inner loop also in hand-written TypeScript to compare. Node and Chromium, no framework. Random charts with a fixed seed, and the charts of S4. Compare the grid of all block
edges with one limited to the surroundings of the connection. Time a drag of 200 steps: which connections are found to be
concerned, how long each frame takes at the 95th percentile, and how often a route flips between two equally long ones.

**Good when** the 95th percentile is under 4 ms, no route crosses a block when there is a way round, and two runs are equal.

**Otherwise** elbows during the drag and routes after the drop; for the server, the same elbows when a chart is above a size.

### S4: the layout (D12)

**Question.** Does a person find ten real flowcharts readable?

**How.** In Polyglot. Fix the ten charts first, as JSON: a straight line, one decision, a decision that joins again, nested decisions, a loop, a
loop in a loop, a loop with an exit in the middle, two ends, a chart with a group, one with lanes. At least three are Mercator's
kind (blink, wait for a button, count and repeat). Lay them out downwards and to the right with network simplex coordinates, and
with Brandes-Köpf **including its erratum**, as SVG side by side. Count crossings, bends and the main path's sideways steps.
Read Gansner et al. first; it hasn't been read yet. No source of ELK, dagre or libavoid.

**Good when** the main path has no sideways step in any of the ten, the owner calls at least nine readable, 500 blocks take under
1 s, and two runs are equal.

**Otherwise** Brandes-Köpf with the main path fixed as a column. If time is the problem: longest-path layers.

### S5: accessibility and touch (§4.8, §4.9)

**Question.** Can somebody build a chart of ten blocks with a screen reader alone, and with taps alone on a phone?

**How.** The page of S2 with add, connect, move and delete, and two versions of the surface: `application`, and `listbox` with
options. A simple outline beside it.

1. NVDA with Firefox and Chrome: do the arrow keys arrive, is the name read, is it read again after a change?
2. The outline alone, in browse mode.
3. A real phone, taps only: ten blocks, connected, one moved, one connection moved to another port.
4. A real phone: one finger on the background, on a block, two fingers, a long press; and scrolling past the chart.
5. The keys of §4.8 against what the browsers and NVDA take themselves. `Alt+←` is "back" in browsers.

Automation can prepare 3 and 4, but **1 to 4 need the owner**, and this is a release blocker in the issue.

**Good when** both charts get built without help. **Otherwise** the outline is what a screen reader gets by default, and the
surface says so.

### S6: export and print (D15)

**Question.** Do SVG and PNG look like the screen in Chromium, Firefox and WebKit?

**How.** A chart with standard blocks, one block with an app's own content, a web font, an image, and dark mode. Export with real SVG
text, and with `foreignObject`. Open the SVG in a browser and in Inkscape. Does `toBlob` work, or is the canvas tainted, from
a `data:` and from a `blob:` URL? What is the largest canvas? Print an SVG from a hidden `iframe`. How does the export get at blocks
that aren't rendered: does it render everything for a moment, or draw from the document?

**Good when** both formats are right in three engines. **Otherwise** in the engine that fails, an app's own content is drawn as
its text, and the docs say so.

## What each milestone changes

Paths are under `libs/mintplayer-ui-core/` unless said otherwise. Start with
`nx g ./libs/mintplayer-component-compiler:component flowchart`.

The `.pg` files are in `pg/<entry>/`, with one `pgconfig.json` in ui-core; what is TypeScript is in `<entry>/src/`. A file named
`.pg` below is Polyglot.

**M0** `pgconfig.json`, the Nx target, `.gitignore`, and the generated twins in the inputs that `coverage.yml` and the release use (#519).

**M1** `document.pg`, `edit.pg`, `check.pg`, `history.pg`; `json.ts` (plain JSON to records and back). Pure functions. An update keeps the *old* values in its inverse,
and removing a block takes its connections along in the same edit.

**M2** `editor.pg` (the model) and `editor.ts` (`FlowEditor`, the `Machine` round it). The clipboard here is only "make this selection text, and back"; the events are M7's. Also: everything
before or after a block, align and distribute, fold and unfold, go in and out of a sub-chart.

**M3** `shapes.pg` (the 17 symbols of ISO 5807, their ports and outlines), `router.pg`, `line.pg` (rounded corners, jumps,
arrowheads, where a label stands). The cache of routes is keyed by the document.

**M4** `flowchart-layout`, all `.pg`. Layers, order and coordinates in a file each, and one network simplex.

**M5** `pan-zoom`: the maths in `.pg`, the gesture in TypeScript. Then `charts/hierarchy/src/hierarchy.core.ts` uses the gesture. Its `view-window.ts` stays, because its limits are
that chart's own. Its existing pinch and gesture specs must pass unchanged.

**M6** `libs/mintplayer-component-compiler/src/templates/emit-lit.mjs`, `emit-angular.mjs`, `source.mjs`. Then
`flowchart.component.ts`, `flowchart.core.ts`, `flowchart.view.vue`, `flowchart.scoped.scss`. The manifest lists the Bootstrap
partials the markup uses and nothing more. `:style` is bound in the template, since the bags refuse it.

**M7** The gestures use `DragGesture`. `context-menu` stayed as it is: the flowchart draws its own menu (PRD §4.7). Every row of §4.8's second and third column
is in this milestone, not left for later.

**M8** `spatial.pg`: the nearest block in a direction. What is said about each block. The outline component. The messages.

**M9** The palette and the minimap. A drag from the palette ends on another component, so the editor holds the drag: the surface
that is under the pointer takes the drop.

**M10** `flowchart-mermaid`, all `.pg`: a hand-written parser, also for `@{ shape: … }`; a report of what was dropped.
`flowchart-export`: the SVG text in `.pg`, the rest in TypeScript, as S6 decides.

**M11** One demo page per framework: a chart to edit, one that is "running" (marks), one read-only, Mermaid in and out, and the
keys. `README.md` and the core's doc comment name the no-JS tier: tier 2, readable and not editable.

**M12** Once, in parts that run at the same time where they don't share a worker: `compile-components-check`, `codegen`, `cem`,
the compiler's specs, the unit and conformance specs of the five libraries, the e2e of the flowchart and of the hierarchy chart in
the three demos. Bundle check: build a demo page without layout, Mermaid and export, and search its chunks.

## Traps

- **A Polyglot record is a class.** Never let one out through `chart` or `chartEdit`, and never take a plain object as one:
  it has no `equals()`, and `with` drops fields the record doesn't know.
- **`==` on two charts compares their lists by reference,** as in .NET. That is right for "has it changed", wrong for "is it equal".
- **`D?` on a type parameter is saved as `{ tag, value }`.**
- **`let` in `.pg` can't be changed; `var` can.** `List` needs its import from `std.collections`.
- **Never edit or commit `src/generated/`.**
- **A partial inside `<svg>` draws nothing and says nothing** in Lit until M6.
- **Escape doesn't render.** The state is unchanged, so no front restores what the gesture wrote. The core must.
- **Never end a gesture by *removing* its styles and waiting for the render.** A zoneless Angular render comes later, and the block
  jumps back for a frame. Write the final value first.
- **An element that is culled and comes back has the state's values,** not the gesture's. Paint again after such a render.
- **`chart` is a model**, so an output must not be called `chartChange`: the compiler refuses it. It is `chartEdit`.
- **Vue wraps objects in proxies** (#483): never compare blocks by identity; use the id. Caches keyed by object need the raw one.
- **A `FlowEditor` at module level is shared by all requests** on a server.
- **React StrictMode attaches twice** with the state the first left behind: a drag under way ends in the disposer.
- **`touch-action` is fixed at `touchstart`.** It can't be changed during a gesture.
- **Pointer positions are screen px, the document is chart px.** Convert in one function in `pan-zoom` and nowhere else.
- **Whole numbers in the router and the layout.** A rounding difference between Node and the browser is a hydration mismatch.
- **Safari's own pinch** also sends `gesturestart`; it must not zoom the page.
- **No backticks in comments** in generated templates and Lit styles.
- The Nx plugin worker times out when unit specs and e2e run together (#517): run those two one after the other.

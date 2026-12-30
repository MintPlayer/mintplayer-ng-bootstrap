# @mintplayer/nx-component-compiler

Write a headless component ONCE and generate its Angular, React, Vue and Lit components (PRD #437 D10).
A component group is three sources in the core library:

| Source | What it is |
|-|-|
| `<group>/src/<group>.core.ts` | a `ComponentCore` per element (`@mintplayer/ui-core/component`): state, a pure `view()` returning the template's props, `attach`, `inputsChanged`, `methods`, and context (`consume` / `provides`) |
| `<group>/src/templates/*.view.vue` | the markup, as a Vue SFC subset (Volar gives completion and type-checking for free) |
| `<group>/src/<group>.component.ts` | the manifest: plain data `satisfies ComponentGroup`, `import type` only, so Node loads it with types stripped. Inputs (`default`, `kind`, `reflect`, `model`), outputs, methods, styles, docs |

The compiler writes a complete component, plus an `index.ts` barrel, into each front lib's
`<group>/src/generated/` (gitignored). The front lib's entry just does `export * from './generated'`.

| Front | Generated |
|-|-|
| Angular | `<el>.component.generated.ts` + `.html`: signal inputs (`model()` for two-way), `output()`, slot directives `[bs<El><Slot>]`, context through DI |
| React | `Bs<El>.generated.tsx`: `forwardRef` to the root element (no imperative handle: a manifest's methods are not reachable in React, so an API every front needs is a pure function exported beside the component, like the dock's `openDockPane`), `Omit<HTMLAttributes, own>` props, a context provider |
| Vue | `Bs<El>.generated.vue`: runtime props, `defineEmits` (+ `update:x` for models), `defineExpose` |
| Lit | `mp-<el>.generated.ts`: a light-DOM `LitElement` with `CoreController` and `LightChildren` |

Outputs are keyed camelCase in the manifest, and each front names them by its own convention: Angular
`(itemSelect)`, Vue `itemSelect` (`@item-select` in a template), React `onItemSelect`, and Lit a lowercase
DOM event `itemselect`. A two-way input (`model: true`) is the core state key of the same name, written back
when the core changes it, and it is its own change channel: Angular's `model()` (`(xChange)`), Vue
`update:x`, React `onXChange`, Lit an `xchange` event. A manifest output `xChange` beside a model `x` is an
error.

**Escape hatch.** Put a front-only need in `<front lib>/<group>/src/<element>.<front>.ts`. The generator
picks up these named exports:

- Angular: `hostDirectives`, `providers`, `extendInputs`
- Vue: `extendInputs`, `Children` (a component wrapped around the default slot's content)
- React: `useExtendInputs(inputs, { children })` (a hook; the declared children let it read what the server render must know, like a carousel's slide count), `Children` (a component wrapped around the default slot's content)
- Lit: `children(nodes, host)` (called with the default slot's captured nodes before every render)

`dropdown-menu.angular.ts` (router-active state) is the example. `nav-item` and `navbar-item` use
`Children` / `children` with each lib's `markLinks` (`machine` entry) to mark the consumer's link a
`.nav-link`; Angular does that with a directive on the link itself (`BsNavLinkDirective`,
`BsNavbarLinkDirective`), as the old nav-link directive did.

**Directives** (#458). A manifest's `directives:` map declares behaviour or class-only directives
on a consumer's own element. Examples are the grid's `[bsRow]` / `[col]` / `[md]`, and later
`[bsDropdown]`. A directive has a core whose view returns that element's bag. It has no template,
slots, content or methods. The compiler adds the group's `data-mps` to the bag.

| Front | Generated |
|-|-|
| Angular | `@Directive` with selector `[bs<Name>]`, which hosts the core through `useCore`'s `hostBag` |
| React | a `useBs<Name>(options)` hook that returns props plus a callback ref. Combine them with the consumer's props using `mergeProps` |
| Vue | a `vBs<Name>` object directive, through `vueCoreDirective`. `getSSRProps` server-renders the bag |
| Lit | a `bs<Name>(inputs)` element-part directive, through `coreDirective` |

Vue and Lit share ui-core's imperative `elementCore`. Names can be overridden per front with
`names:` in the directive's manifest entry.

## Nx

`./src/nx/plugin.cjs` infers two targets on every project that holds a `component-compiler.config.mjs`:

- `compile-components`: cached; its outputs are the fronts' `generated` dirs.
- `compile-components-check`: writes nothing, and fails when a file is missing, stale or orphaned.

To scaffold a group, run `nx g ./libs/mintplayer-component-compiler:component <name>`.

```bash
node libs/mintplayer-component-compiler/bin/component-compiler.mjs --config libs/mintplayer-ui-core/component-compiler.config.mjs [--check]
```

## Config

```js
import { defineConfig } from '@mintplayer/nx-component-compiler';

export default defineConfig({
  root: 'libs/my-core',               // <root>/<entry>/src/templates/<name>.view.vue
  package: '@my/core',                // how generated components import the cores
  templates: 'src/templates',         // optional
  fronts: {                           // any subset of angular | react | vue | lit
    angular: { outDir: (entry) => `libs/my-ng/${entry}/src/generated`, runtime: '@my/ng/machine' },
    react: { outDir: (entry) => `libs/my-react/${entry}/src/generated`, runtime: { file: 'libs/my-react/machine/src/index' } },
    vue: { outDir: (entry) => `libs/my-vue/${entry}/src/generated`, runtime: { file: 'libs/my-vue/machine/src/index' } },
    lit: { outDir: (entry) => `libs/my-wc/${entry}/src/generated`, runtime: '@my/wc/machine' },
  },
});
```

`runtime` names the module that exports the front's helpers:

- Prop bags: React needs `reactProps` and `reactFormProps`; Lit needs the `props()` directive.
- Component hosts: `useCore` (Angular, React, Vue) or `CoreController` (Lit).

Give it as a package specifier, or as `{ file }` to have each generated file import it by a relative path.

Two options serve composition:

- `entryModule` (per front, `(entry) => specifier | { file }`) is how a template in another entry imports this entry's
  components, e.g. `(e) => '@my/ng/' + e`. Without it, the import is a relative path to `<outDir>/index`. Set it
  where a front publishes one package entry per directory (ng-packagr, Vite sub-entries), so the composed child is
  not bundled twice.
- `registry: ['libs/other/component-compiler.config.mjs']` lets templates here compose that config's elements. Those
  manifests are read, never emitted. The Nx plugin adds their globs to the `compile-components` inputs.

The same API is available programmatically as `await compileComponents(config, { cwd, check })`.
The stages are also exported separately: `readSource`, `emitAngular` / `emitReact` / `emitVue` / `emitLit`
(templates), and `emit*Component` (components).

## Templates

A template is the component's markup, written as a Vue single-file component and compiled into
the template of every front. A template without a manifest is still compiled on its own.

| Source `<name>.view.vue` | Angular `.html` | React `.tsx` | Vue `.vue` | Lit `.ts` |
|-|-|-|-|-|
| the whole template | `templateUrl` of the component | `<Name>Template` component | the SFC itself | `nameTemplate({…})` function |
| prop `x` | `props().x` on a manifest component, else signal `x()` | prop `x` | prop `x` | argument `x` |
| `<slot name="a">` | `slots().a` template ref, else `<ng-content select>` / fallback | `slots.a` (node or `(args) => node`) | `<slot>` | `slots.a` (nodes or callback) |
| `ref="root"` | `#root` | `rootRef` prop | `ref` | `rootRef` argument |

### Template rules

- **Script.** `<script setup lang="ts">` holds only `import type` lines (by package path) plus
  `defineProps<{…}>()` and `defineSlots<{…}>()`, each with an inline type literal.
- **Attribute bags.** An element may have one `v-bind="bag"`. Next to it, use only bound
  attributes, not a static `class`: the bag owns `class`.
- **Bindings.**
  - `:attr` becomes an attribute binding, `:class` a class binding, and `.prop` a property binding.
  - `@event="handler"` binds a handler passed in as a prop.
  - `:style="bag"` takes a core-computed record of geometry custom properties (PRD D7), below the
    root only: Angular `[style]`, React `style={reactStyle(bag)}`, Lit `styleMap`. It is refused on
    the root, `mp-host` and `mp-attrs` elements, which belong to the consumer. Every other style
    belongs in the scoped sheet.
- **Scope.** A group names one scope in its manifest (`style: { scope: 'navbar' }`): the sheet
  `<camelScope>ScopedStyles` is installed once per front, and the compiler stamps
  `data-mps="<scope>"` on every native element of the group's templates and partials, and on the
  Angular/Lit host. Composed children, slots, teleports and `<selectedcontent>` are not stamped.
  A template that writes `data-mps` itself is refused, and a core's bags carry none.
- **Control flow.**
  - `v-if` / `v-else-if` / `v-else` are supported.
  - `v-for="(item, i) in items"` is supported, with `:key`.
- **`v-html`** sets an element's content from a string: Angular `[innerHTML]` through the `mpTrustedHtml` pipe (core-produced markup: the sanitiser would drop SVG), React
  `dangerouslySetInnerHTML`, Lit `unsafeHTML`, Vue `v-html`. The element takes no other content.
  The string must be markup the core built from escaped input (highlighted code, say), never
  consumer HTML. Its nodes carry no `data-mps`, so style them by anchoring on a scoped ancestor
  with `/*! @mps-global */`.
- **`<teleport :to="el">`** renders its content into the element `el` names, and nothing where the
  tag sits. React uses `createPortal`, Vue `<Teleport>`, Angular the `[mpTeleport]` directive
  (moves an embedded view's nodes) and Lit the `teleport()` directive. Nothing renders while `el`
  is null, which is the server's case, so teleported content never server-renders. It takes `:to`
  only: put `v-for` / `v-if` on a `<template>` around it. The target is a node the core owns and
  keeps for the content's lifetime (the dock's per-pane hosts). The core moves it around the DOM,
  and the content keeps its state in every front.
- **`<teleport to="body">`** (static, #458) is the overlay form. Its content renders into a
  `div[data-mp-overlay]` that the runtime appends to the end of `<body>`, outside every clipping
  ancestor. The host copies `data-bs-theme`, `dir` and `lang` from the declaring position, and is
  removed when the teleport unmounts.
  - Angular: `<ng-template mpBodyTeleport>`, a detached view. It server-renders, and the client
    replaces the server's host with its own copy without a hydration mismatch.
  - React: `<BodyPortal>`, with `from={rootRef}` when the root has `ref="root"`.
  - Vue: `MpBodyTeleport`, around `<Teleport>`.
  - Lit: the `bodyTeleport()` directive.

  React, Vue and Lit mount it on the client only, because an overlay cannot be opened without JS.
- **`<instance-style :name="key" :css="text" />`** (#458 M4) renders one instance's own sheet,
  such as the tile manager's server layout rules. It takes `:name` (unique per instance) and
  `:css` (the text, or null for none) and nothing else. Angular strips `<style>` from templates,
  so `MpInstanceStyleDirective` writes it into the head under `name`, on the server too, and
  removes it when `css` turns null or the component is destroyed. React and Vue render a
  `<style>` in place; Lit the `instanceStyle()` directive. Not for a component's own sheet:
  that is the scoped sheet, installed once per page.
  The overlay's core puts the host on `openOverlay` (ui-core `overlay`), which handles z-order,
  focus trap and return, `inert`, and Escape and outside dismissal.
- **Expressions.** They may read props, loop locals and `$slots`, and nothing else. Functions
  and arrow functions are refused, so all logic stays in the core.
- **Elements.** Native elements, `<slot>`, partials and composed `mp-*` elements (below). Vue's
  parser reads an unknown tag as a component, so newer native elements are listed in `NATIVE_TAGS`
  (`source.mjs`), today only `<selectedcontent>`. Such an element takes no attributes or content.
- **Partials** are how a template recurses (a tree, a nested query). A partial is a sibling
  `<name>.view.vue` with no manifest, imported as its default under its PascalCase file name
  (`import QbNode from './qb-node.view.vue'`). It may call itself by that name.
  - A use site takes `:prop` bindings only (plus `v-if` / `v-for` / `:key`), checked against the
    partial's `defineProps`. It takes no content; the partial's slots are filled from the calling
    template's own slots, so every slot the partial declares must exist there.
  - A partial has no standalone output. Each front folds it into the template that imports it: an
    Angular `ng-template` called through `ngTemplateOutlet`, a React function component, a Vue SFC,
    a Lit template function.
  - A partial called inside an `<svg>` is made in the SVG namespace: the compiler sees where it is called. One called
    both inside and outside an `<svg>` is an error.
  - A partial nobody imports, and a cycle between partials, are errors.
- **Composed elements.** `<mp-x>` is another manifest element, of this group, of another group, or of
  a config listed in `registry`. It compiles to `<bs-x>` (Angular), `<BsX>` (React, Vue) or `<mp-x>`
  (Lit), imported from the child's entry. It renders the full child component with its own core.
  - Static attributes, `:input`, `@output` and the bag's attributes are checked against the child's
    manifest. A static input stays an attribute, so Angular runs it through the input's transform.
  - `v-model:x="view.thing"` needs a `model: true` input `x` and a member path whose value is a
    `ModelBinding<T>` (`ui-core/component`). It compiles to the value plus a `set` handler. A view
    builds `set` from `api()` in its `ViewArgs`.
  - Content uses Vue's own syntax: `<template #name="{ a }">` for a named or scoped slot, plain
    children for the default one. Each name is checked against the child's `defineSlots`. Lit passes
    every slot, the default one included, as a `<slot>Renderer` callback, never as light children.
  - In Lit the composed listeners only hear the child's own events (`e.target === e.currentTarget`).
    Otherwise a nested element of the same kind would bubble into them.
  - A template may compose its own element (recursion ends with the data under `v-if` / `v-for`).
    A cycle between groups is an error, and so is a tag claimed by two manifests.
- **Output names.** An output whose lowercase name is a native DOM event (`change`, `select`,
  `toggle`, `animationend`, ...) is refused: the Lit element dispatches it under that name, so the
  native event would also reach the listener.
- **`:value.prop` on a `<select>`** is a seed for React only: React emits it as `defaultValue`
  because it refuses `selected` on an `<option>`. The other fronts drop it and select through
  each option's `selected` bag key. A live `select.value` write would land before the options
  exist, and would turn a multiple select's array into a string that matches nothing.
- **`:value.prop` on an `<input>` or `<textarea>`** is `defaultValue` in React (the server HTML)
  plus a ref that writes `node.value` when it differs. Without that write, a slider the user has
  moved would ignore a later outside change (a form reset, a "set red" button), because React
  never touches a dirty input's value through `defaultValue`. Every `.prop` value is read during
  render, so `v-if` narrowing holds for it; the ref only writes.
- **White space** is what Vue's parser leaves: one space beside a text, also for a line break, and between two
  elements on one line. It separates words, on the screen and in an accessible name. JSX drops it, so React writes
  `{" "}`.
- **`mp-attrs`.** Marks the element that receives the consumer's attributes (`aria-*`, `id`,
  `tabindex`, ...) when that is not the root, e.g. the `<select>` inside the select's wrapper.
  - React spreads `attrs` there and types the props for that element.
  - Vue sets `inheritAttrs: false` and merges `$attrs` into its bag. The consumer's `class` and
    `style` stay on the root.
  - A `role` in the element's bag is the core's ARIA contract, so it wins over a consumer's
    `role` in both fronts. A consumer's `role` applies only when the bag sets none.
  - The marked element must always render: no `v-if` or `v-for` on it.
  - Angular and Lit have a host element, which keeps the attributes. Their cores read `aria-label`
    as the view's `label` argument.
- **Scoped slots in Lit.** A slot with parameters also gets a `<slot>Renderer` property on the Lit
  element, typed with the template's exported `<Name><Slot>SlotArgs`. It wins over `slot="…"`
  children. Angular's slot directives import the types named in the slot's parameters.
- **Scoped slots in Angular.** The context carries every argument by name (`let-row="row"`) and
  the FIRST argument as `$implicit`, as `ngFor` does, so the structural form reads
  `<a *bsPriorityNavItemTemplate="let item">` and
  `*bsDatatableCellTemplate="let row; let column = column"`. Order a slot's arguments with that in
  mind.
- **Lit attributes** are the kebab-case form of a camelCase input (`numberVisible` →
  `number-visible`). A string input typed in the core as a union of string literals (directly,
  through an alias, or as `Other['member']`) gets those literals in its converter: an attribute
  naming none of them restores the input's default rather than reaching the core.
- **Slot names** are camelCase identifiers and never an input's name. A slot is a prop in React and
  Vue, so a slot named like an input would silently replace it (the navbar dropdown's `label`
  slot did, and is now `labelTemplate`). The compiler refuses both.
- **Content queries** (the manifest's `content: { tabs: { component: 'ribbon-tab', within:
  'ribbon-contextual-tab-set' } }`) hand a parent the children the consumer authored, so it can
  render chrome for them that the children cannot render themselves (the ribbon's tab strip):
  - The core receives `inputs.tabs` as `ContentChild[]` (`@mintplayer/ui-core/component`), in
    document order: each child's declared inputs, plus its `within` wrapper's inputs or `null`.
  - Every front reads the declaration, never a mounted component, so the list exists on the
    server and the chrome is server-rendered: Angular `contentChildren()`, React and Vue `useContent()`, a walk
    of the children/slot vnodes, Lit a `ContentQuery` over the light children kept current by a
    `MutationObserver` and the children's `notifyContentChange`.
  - The inputs are as written: an omitted input is missing rather than defaulted, and Vue's
    boolean shorthand arrives as `''`. Normalise in the core.
  - The query name may not also be a manifest input, and both elements must be in the group.
- **Declarations** (the manifest's `declarations: { 'tab-page': { inputs, slots } }`, #458 Q15)
  are queried children that render nothing: inputs and slots, no core, no template. The parent
  renders their slots with `<content-slot query="pages" name="header" :index="i" />`: `query` is
  a content query over a declaration, `name` one of its slots (omitted: the default content) and
  `:index` the child's position. It takes no other attribute and no content, and a partial may
  not use it. A declaration may not be a query's `within`.
  - Angular: the declaration lends `TemplateRef`s (`contentSlots`); the parent renders them
    with `ngTemplateOutlet`, and a declaration belongs to its nearest parent (`contentParent`).
  - React: the child element's `children` and slot props; Vue: the child vnode's slot
    functions, forwarded as `content:<query>:<i>:<slot>` slots.
  - Lit: the declaration is `hidden` and lends its light children by `slot=`; the parent moves
    them into place. A child whose nearest parent host is another instance is not queried.
- **`mp-host`.** Marking the root element `mp-host` makes it the front's host element in
  Angular and Lit:
  - Those two fronts emit only its children. The component applies the root's bag to itself
    (`useHostProps` / `applyHostProps`).
  - React and Vue render the element as written.

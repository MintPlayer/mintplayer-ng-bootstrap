# @mintplayer/ui-core

Headless, framework-neutral cores for the `@mintplayer/*-bootstrap` component libraries.

A core owns everything about a component except its markup: state, transitions, keyboard
intent, async request lifecycles, the ARIA attribute bags each node must carry, and the
component's scoped stylesheet. Four fronts consume a core and render their own template from
it: an Angular component (`@mintplayer/ng-bootstrap`), a React component
(`@mintplayer/react-bootstrap`), a Vue single-file component (`@mintplayer/vue-bootstrap`) and a
Lit web component (`@mintplayer/web-components`). Because every front renders real HTML, server
rendering emits data-filled markup for every component, with no custom element in the way.

Most components are written once here, as a core, a `.view.vue` template and a manifest, and the
component compiler (`libs/mintplayer-component-compiler`) generates the four fronts from them.

## The Bootstrap baseline

`@mintplayer/ui-core/styles/bootstrap` (SCSS) or the prebuilt `styles/bootstrap.css` is the
page-level Bootstrap. Load it once per page, before any component sheet:

- Angular: `@use '@mintplayer/ng-bootstrap/bootstrap';` forwards it.
- React, Vue, plain web components: `@use '@mintplayer/ui-core/styles/bootstrap';`, or link the CSS.

It is meant to hold only the page-level partials: root, reboot, type, images, buttons, helpers and
the utility API. **Component partials (card, forms, table, modal, …) ship with the component that
renders them**, never globally, so an app bundles only the Bootstrap it uses.

> Work in progress (#452): on `master` this baseline still contains every Bootstrap partial. Moving
> them into the components that use them is the open work.

It sits in `@layer mp.bootstrap`, below the components (`@layer mp.components`). Your own unlayered
CSS beats both, so theming needs no `!important`. Dark mode is page-level: `data-bs-theme` on
`<html>`.

On top of Bootstrap, the baseline adds these utilities:

| Classes | Values |
|---|---|
| `.cursor-*` | `auto default pointer wait text move help not-allowed grab grabbing`, and the eight `*-resize` directions (`n-resize`, `ne-resize`, ...) |
| `.white-space-*` | `break-spaces none normal nowrap pre pre-line pre-wrap revert` (Bootstrap's `.text-wrap` / `.text-nowrap` are there too) |
| `.overflow-x-*` | `clip overlay revert unset`, next to Bootstrap's `auto hidden visible scroll` |
| `.w-{sm,md,lg,xl,xxl}-{25,50,75,100,auto}` | Bootstrap's width utilities, made responsive |

## Entries

Infrastructure the cores and fronts share:

- `component`: `defineCore` and the runtime every front hosts a core with.
- `store`: `Machine<S>`, an immutable snapshot with `subscribe` and batched notifications.
- `async`: `SupersedingRequest` (debounce, abort the previous request, drop stale answers).
- `transfer-state`: the SSR seed (`runPrefetch`, `serializeTransferState`, canonical JSON keys).
- `scoped-styles`: the registry that installs each component's rescoped sheet once per document.
- `overlay`, `focus`, `roving`, `drag`, `virtual-window`, `announce`, `forms`, `theming`, `flags`,
  `phone-core`, `scheduler-core`, `swiper-core`.
- `history`: undo and redo over anything that has an inverse. `pan-zoom`: viewport maths without limits, the wheel and the pinch (#187).
- `flowchart-layout`, `flowchart-mermaid`, `flowchart-export`: arranging a chart, Mermaid in and out, and SVG, PNG and print. The
  flowchart never imports them, so an app that doesn't either ships none of it.
- `overflow`: the "More" menu math of the priority nav and the button bar (#483).

Component cores: `accordion`, `button-bar`, `calendar`, `card`, `carousel`, `checkbox`,
`code-snippet`, `datatable`, `datepicker`, `datetime-picker`, `dock`, `dropdown-menu`,
`file-manager`, `flowchart`, `input-group`, `multi-range`, `navbar`, `otp-input`, `pagination`, `phone-input`,
`priority-nav`, `query-builder`, `radio`, `ribbon`, `scheduler`, `select`, `shell`,
`signature-pad`, `sortable`, `splitter`, `tab-control`, `tile-manager`, `timeline`, `timepicker`,
`tree`, `tree-select`, `treeview`, `typeahead`.

The flowchart's computing code is written in [Polyglot](https://github.com/MintPlayer/MintPlayer.Polyglot) (`pg/`). `nx run mintplayer-ui-core:polyglot`
writes its TypeScript into each entry's `src/generated/`; never edit or commit that.

Each is imported as `@mintplayer/ui-core/<entry>`. Architecture: `docs/prd/headless-catalog-437.md`
(the typeahead pilot was #436).

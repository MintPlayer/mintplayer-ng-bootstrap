# S2: the breadcrumb (#481)

Run 2026-12-10, headless, in Chromium, Firefox and WebKit, against the dev servers of the three demos.
Scripts: [`s2-breadcrumb.mjs`](./s2-breadcrumb.mjs), [`s2b-divider-alt-text.mjs`](./s2b-divider-alt-text.mjs).

## The reproduction (master)

In all nine engine × demo pairs, the crumb after Home reads "›  Projects" and its `::before` content is
"/": the file manager's own span plus Bootstrap's divider. The page had no other breadcrumb, so the part
comes from the file manager itself (its manifest lists `breadcrumb`). The Mercator side confirmed the same on
its bench (issue comment, 2026-12-10).

## The prototype

Scratch change, reverted after the run:
- `file-manager.view.vue`: the `<nav>` became `<div class="breadcrumb-bar">` holding the Folders button and an
  `mp-breadcrumb` with one keyed `mp-breadcrumb-item` per crumb (`:active="c.current"`), each holding the
  crumb's `<button>`.
- `file-manager.ts`: the crumb gained `current`; its button lost `aria-current`; the bar lost its
  `aria-label`, which went to the breadcrumb's `label`.
- `file-manager.scoped.scss`: `--bs-breadcrumb-divider: '›'` on the bar, and
  `.breadcrumb-bar[data-mps=file-manager] .breadcrumb { margin-bottom: 0 }` (`@mps-global`).

`compile-components` compiled it into all four fronts with no compiler change. Angular and Lit import the
breadcrumb group's components; React and Vue import `BsBreadcrumb` and `BsBreadcrumbItem`. The Lit output
imports `@mintplayer/web-components/breadcrumb` twice (harmless). All three demos server-render it.

## Measured with the prototype (9 of 9 pairs unless noted)

- **One separator:** every crumb after Home has exactly one, Bootstrap's `::before` "›". No separator span
  is left.
- **Semantics:** `navigation "Breadcrumb"` › `list` › `listitem`s. `aria-current="page"` is on the current
  item: the `<li>` in React and Vue, the `bs-breadcrumb-item` / `mp-breadcrumb-item` host in Angular and Lit.
- **The Folders button** is outside the `<nav>`.
- **Focus after a crumb click** stays on the crumb's button in Chromium and Firefox. WebKit does not focus a
  clicked button (as before).
- **The narrow layout** (390 px): the Folders button shows, opens the drawer, and choosing Imports closes it
  and navigates.
- **Right to left** (`dir="rtl"`, screenshots in three engines): the divider shows as "‹". U+203A is
  bidi-mirrored, so no RTL rule is needed.

## Screen readers and the divider

- Bootstrap's divider is CSS generated content, and it is exposed: Chromium's accessibility tree
  (`Accessibility.getFullAXTree`) has one "›" static text per divider, and Playwright's snapshot shows
  `text: ›` in all three engines. Today's span is `aria-hidden`, so the prototype as such would start
  reading "›" between crumbs.
- **Alternative text silences it:** with `--bs-breadcrumb-divider: "›" / ""` set on the bar, all three engines
  compute `content: "›" / ""` (the syntax is supported), the glyph still shows, Chromium's tree drops the
  divider (1 → 0), and Playwright's snapshots drop it in all three.
- `bs-breadcrumb` itself has the same exposure: its "/" is read today.

## Decides

- **Q1: compose `bs-breadcrumb`.** It works in all four fronts and three engines with no compiler change.
- The divider is kept from being read with CSS alternative text.
- A new question (Q9): give `bs-breadcrumb` the same for its own "/". M0 decided it for every divider: the
  breadcrumb's own rule carries `/ ""`, and the variable takes the glyph only (PRD D2).

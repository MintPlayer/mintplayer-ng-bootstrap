# Plan — Dock: a tool stack is fitted to its own content (#511); Priority nav: the More panel is never cut off (#512)

PRD: [dock-refit-priority-nav-menu-511-512.md](./dock-refit-priority-nav-menu-511-512.md)

Status: **Decided, 2026-12-18. S1–S4 and S8 are done, nothing is built.** Branch `fix/511-512-dock-refit-priority-nav-menu`, from
`master` at `67c9eae59` (after #510). One pull request for everything.

**Every library stays zoneless (PRD R6).** Tests first. The sweep runs once, at the end. Push once.

| Milestone | Scope | Done |
|---|---|---|
| S1 | #511 in three fronts and three engines, and the three fixes compared | yes |
| S2 | Two fits in one layout, with D1 alone and with D2 and D3; the screen against the stored weights | yes |
| S3 | Where the More panel can open: five ways, eight places, three engines | yes |
| S4 | A long panel, a modal over it, a nav that widens, a nav that moves | yes |
| S5 | Mercator's layouts against D1–D3, without its workaround (a Spark session; doesn't block) | open |
| S6 | A nav that the dock moves while its panel is open, in Angular, React and Vue; settles D9 | open |
| S7 | D7 on the overlays there are, and an overlay that fades out; settles D7 | open |
| S8 | Escaping without JavaScript: More, two navs on a page, the navbar | yes |
| S9 | The typeahead and the navbar cut off in a clipping box and in the dock, with scripts on; before M5 and M6 | open |
| M1 | #511 specs, red: the splitter, the Lit dock with honest stubs | |
| M2 | D1 in `splitter.core.ts`; D2 in `fitPending`; D3 in `pushSplitSizes` | |
| M3 | D7 in `overlay-stack.ts`, with its specs (after S7) | |
| M4 | D5, D6, D8, D9, D12 in the priority nav: core, template, sheet, specs, the reattach row (after S6) | |
| M5 | D10 in the typeahead | |
| M6 | D11 and D13 in the navbar | |
| M7 | Demos: a button that replaces a weighted layout, and a priority nav in a dock toolbar (Angular, React, Vue) | |
| M8 | e2e (PRD §7), the READMEs, `CHANGELOG.md` | |
| M9 | Sweep and pull request: `compile-components-check`, `codegen`, `cem`, the ui-core, Lit and Angular unit specs, the conformance specs, the dock, priority nav, typeahead and navbar e2e | |
| M10 | The owner: the nested fit in the demo (Q5). A real iPhone and Android phone: the panel above and below the nav, scrolling it, with the address bar moving | |

M1–M2 don't depend on the rest. M5 and M6 come after M3, since an overlay can open over them too.

## What each milestone changes

Paths are under `libs/mintplayer-ui-core/`.

**M2, D1** (`splitter/src/splitter.core.ts`). Take the locked branch out of `apply` (:181) as a function that clears
`flex`, `width` and `height` of every locked pane. Call it from `apply`, and from the MutationObserver callback (:427)
before `schedule()`.

**M2, D3** (`dock/src/dock.core.ts`, `pushSplitSizes`, :1342). One more reason to retry: a pane of the split still has
`data-size`. The check comes after the one on `fitting`, so here a locked panel can only be one the DOM has not caught up
with (#493 D1: nothing in the docked tree stays locked). Its render changes `data-size`, which the dock's observer watches.

**M2, D2** (`fitPending`, :1389). After the `fresh` check, return unless `pushed.get(splitter) === pushKey(node)` holds for
every split around this one. Build D3 first: without it `pushed` says yes too early. D3 without D2 is worse than neither
(S2: 0 of 4 in React). The stack stays in `fitting`. A split that is done asks for another frame whatever
the retry budget says, and a later render wakes the dock by itself.

**M3, D7** (`overlay/src/overlay-stack.ts`, `openOverlay`, :95). After the z-index: if `:popover-open` matches anything in
the document, reset the browser's own popover styles on the host (`margin`, `padding`, `border`, `overflow`, `background`,
`color`, `width`, `height`), set `popover="manual"` and call `showPopover()`. `close()` removes the attribute and those
styles. Skip all of it where `showPopover` doesn't exist. Correct the comment at :27, which says the pickers' popups stay
where they are.

**M4** (`priority-nav/src/`):
- the overflow bag gets `popover: 'manual'` once hydrated;
- `setOpen` shows and hides the popover, caps it, places it, and tracks it;
- the sheet gets a `:popover-open` rule that reads `--mp-anchored-left`, `--mp-anchored-top` and the room, resets the
  browser's popover styles, and hides a hydrated panel that isn't open;
- `measure()` closes the panel when nothing overflows any more;
- the disposer clears `open`;
- before hydration: the button with `popovertarget` in place of the checkbox and its label, `popover` on the panel, and the
  anchored rules in the sheet. The button is the same node after hydration, so the focus stays on it.

**M5** (`typeahead/src/`): `popover: 'manual'` on the listbox bag once hydrated. `trackOpenSide` gives way to `placeBeside` with
`trackBeside`, and the list gets the input's width as a custom property. `data-side` stays.

**M6** (`navbar/src/`): `connectDropdownDisclosure` gives a top-level panel `popover: 'manual'` too, once hydrated and wide.
`onToggle` shows and places it as it does a submenu, below its trigger, and `fitPanel` keeps the cap. The bar can change
between wide and narrow while a dropdown is open. The sheet gets D13's rules under `:not([data-mp-hydrated])`, inside
`@supports`.

## The spikes that are left

- **S5** needs Mercator, so it runs in a Spark session, with these packages linked or the three changes patched in: sheet →
  board and back, at 992px or wider, without `sizes`. Record each split's reported weights and each pane's size against
  its content. The right column is the interesting one (PRD §2.1).
- **S6** extends the #512 harness with the #498 fronts (React, Vue), and uses the ng demo for Angular. Open More in a
  toolbar, then move the toolbar to another tray by keyboard. Does the panel stay, close, or turn up in the wrong place?
  Compare two signals: the ResizeObserver that `trackBeside` already has, which sees the panel lose its box, and a
  check after the core's own render.
- **S7** runs the patched overlay stack (`PROMOTE=1`) under a dropdown and a tooltip in a datatable filter panel and a
  modal opened from a picker. Read pixels, not `elementFromPoint` (S4). Then close each, and watch whether it drops
  behind the popover during its fade. If it does, `close()` keeps the popover until the phase is `closed`.

- **S9** puts a typeahead and a navbar in the #512 harness, in its clipping box and in the dock, before and after.

## Traps

- **Two anchors with one name**: the last one on the page wins. Put an `anchor-scope` on every element that names one (S8).
- **`100%` in a cap changes its meaning** with the panel's place: the trigger's height when absolute, the screen's when fixed,
  the room in a `position-area` (S8: a 24px menu).
- **`elementFromPoint` skips inert content.** A modal makes everything behind it inert, so a hit test says the modal covers
  the panel while the panel is painted over it. Read a pixel.
- **A dock element given `display: block` loses its grid**, and its bottom tray lands at the top. Style a probe's dock with
  a width and a height only.
- **The stubs of the #493, #498 and #504 describes return a fixed width**, whatever the inline style says. #511 can't go
  red on them.
- **A Lit list straight inside an element that captures its children** (`mp-dropdown-menu`) throws "This `ChildPart` has no
  `parentNode`". Write the children out.
- **`wait` in a script that also started servers** waits for the servers. Wait for the probes' own process ids.
- jsdom 27.4 has no `showPopover`. `:popover-open` is valid there and matches nothing.
- `apps/ng-bootstrap-demo-e2e/playwright.config.ts` reuses a server already on :4200, so a stale one passes or fails for
  the wrong reason. Stop it first.
- After a core or template change, rerun `nx run mintplayer-ui-core:compile-components`; after a sheet, `codegen`; after a
  Lit front's inputs, `nx run mintplayer-web-components:cem --skip-nx-cache`.

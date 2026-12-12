# Plan — Customizable tool UIs: a sortable list, dock pane helpers, and a button bar with overflow and a customize mode (#483)

PRD: [customizable-tool-uis-483.md](./customizable-tool-uis-483.md)

Status: **Accepted, 2026-12-11; M0 and M2–M9 implemented, 2026-12-12. M1 was not done as written (below).**
- The three read-only investigations are done (PRD §2).
- S1–S7 are run (PRD §8.3), with notes for S1–S6 in `docs/prd/spikes/issue-483/`. S7 ran on the real bar, after M9.
- M0 took three grilling rounds (PRD §8.1, §8.2, §8.4). The third came after M9; its answers (Q17–Q20) are built.
- M10 is the sweep, the push and the pull request, whose description lists what ran.
- The milestones below are the original plan. A line that starts with **As built** says where the result differs;
  PRD §4 is the full description.

Branch `feat/483-customizable-tool-uis`, from `master` 2795f7013.
- One PR here, as one task. Mercator's adoption is part of MintPlayer.Spark#822, after the release (PRD §10).
- **The spikes come before M0's answers are final.** Several questions depend on what the spikes measure:
  Q2 and Q3 on S1 and S4, Q5 on S5, Q15 on S6, Q16 on S7. M0 can open with the other questions.

**Tests first** was the plan, as in #479 and #481. **As built**, each milestone's specs were written with its code:
- No red run on `master` was recorded, so nothing shows that a spec fails without its feature.
- Everything else is verified by reading and type-checking.
- The full sweep runs **once**, in M10. Push once, at the end of M10.

| Milestone | Scope |
|---|---|
| S1–S7 | Spikes (below) |
| M0 | The owner's answers to PRD §8 |
| M1 | Specs written, each recorded red on `master` for its recorded reason (not done: written per milestone) |
| M2 | The overflow core (D5); priority-nav moves onto it |
| M3 | Dock: `showDockPane`, `reconcileDockLayout`, the `zIndex` compaction (D8, D9) |
| M4 | The sortable engine: pointer, touch, hit test, preview, keyboard, announcements (D2, D3) |
| M5 | `sortable-list` (D4) |
| M6 | `dropdown-menu` keeps authored roles (F8); `button-bar` in use mode (D6) |
| M7 | The customize mode and `applyButtonBarChange` (D7) |
| M8 | The bar in dock toolbars (D10) |
| M9 | Demos (PRD §7) and docs |
| M10 | One verification sweep; push once; open the PR |

## Spikes

Each spike is small and throwaway: a scratch patch, a scratch D10 group compiled into the four fronts, or a
probe of the running demos through the `playwright_node` MCP. None of it is committed as product code. Each
spike leaves one note in `docs/prd/spikes/issue-483/`, and its result is folded into the PRD.

**Order.** S2 and S3 first, because they shape the engine. S5 then decides the overflow math, and S6 and S7
build on it. S1 and S4 need real devices and screen readers, so they run with the owner, in parallel with
M2 and M3, which do not depend on them.

### S1: touch, hold to drag against page scroll
- **Why:** `touch-action` is frozen at `touchstart`. The file manager calls `preventDefault` on a non-passive
  `touchmove` after the hold (`file-manager.core.ts:1438-1441`). The dock instead sets `touch-action: none`
  on its tabs and scrolls from JS. A sortable list inside a scrolling page, or a dock pane, must keep the page
  scrollable.
- **Build:** a scratch list of 30 items in a scrolling page and in a dock pane, in three variants:
  - A: no `touch-action`, and `preventDefault` after the hold;
  - B: `touch-action: none` on a handle only;
  - C: `touch-action: none` on the whole item, with JS scroll.
- **Measure, on iOS Safari and Android Chrome (real devices; emulation does not show the callout):**
  - Does the page still scroll from an item's body?
  - Does the hold start a drag without the native callout, text selection or context menu?
  - Does Chrome fire `pointercancel` once a scroll started?
  - How many false starts does a trembling finger cause at 300, 450 and 600 ms holds?
- **Decides:** handle or whole item on touch, the hold (Q3), and the `touch-action` strategy.

### S2: the drop preview while the consumer owns the data
- **Why:** the list may not reorder the data. Three preview strategies behave differently under each front's
  keyed render: transforms on the real nodes, an indicator line, or a placeholder element. Focus must then
  follow the moved item by key.
- **Build:** a scratch D10 group whose core only writes a drop index (a bag attribute and a CSS custom
  property), compiled into the four fronts. On drop it emits a move, and the demo applies it after
  `setTimeout(0)`. Also nest one list inside another's `item` slot.
- **Measure, in each front:**
  - flicker or a jump between the drop and the re-render;
  - node identity across the move (focus, hydration);
  - layout shift in a wrapping list;
  - renders per `pointermove` (the target is none);
  - whether `FocusRestore` by key lands on the moved item, within one list and across two;
  - whether a nested list works in all four fronts.
- **Decides:** the preview strategy (D2), whether the item slot needs a core-owned wrapper, and the focus
  restore hook.

### S3: hit testing across connected and nested lists
- **Why:** the engine needs an insertion index across lists that live in different subtrees, at two levels,
  in wrapping rows, with auto-scroll moving a list under a still pointer.
- **Build:** in the scratch group from S2, compare two strategies, `elementsFromPoint` on every move (the
  query builder's way) and rects cached when the drag starts. Include:
  - two levels;
  - a wrapping row;
  - an empty list;
  - a list in a dock floating window;
  - a list in an inactive dock tab.
- **Measure:**
  - the index at the edges and between rows;
  - the cost per move with 200 items;
  - what an inactive tab's list reports (hidden means no rects);
  - whether a floating window above another list wins the hit test.
- **Decides:** the hit-test design, the innermost-first rule (D2), and whether hovering over a tab could
  switch it (not planned).

### S4: keyboard collisions and screen readers
- **Why:** Alt+Left and Alt+Right are Back and Forward in Chrome and Firefox on Windows and Linux, and the
  bar's axis is horizontal. Some Linux window managers take Alt+Up and Alt+Down. Also, a move's announcement
  may be spoken twice: once by the live region, and again as the focused item's name after the consumer
  re-renders.
- **Build:** the scratch list, horizontal and vertical, with Alt+Arrow and Alt+PageUp/PageDown.
- **Measure:**
  - whether `keydown` arrives and `preventDefault` keeps the page in Chromium, Firefox and WebKit;
  - what NVDA (Firefox, Chrome) speaks for one move, in browse and focus mode;
  - VoiceOver on iOS and macOS, if a device is available.
- **Decides:** the keymap (Q2) and the announcement's timing and wording.

### S5: measuring a grouped bar
- **Why:** `computeOverflowIds` assumes one uniform gap and widths that add up (F7). A bar adds groups,
  separators, and `.btn-group`'s joined buttons (negative margins). Priority-nav's measuring copy also renders
  every consumer template a third time.
- **Build:** a scratch bar with 12 buttons in 4 groups, horizontal and vertical. Measure per button and per
  group from a measuring copy, and compare with the live strip.
- **Measure:**
  - the sum of the measured sizes plus the gaps against the strip's real `scrollWidth`, from 200 to 900px, in
    Chromium, Firefox and WebKit, at DPR 1 and 2;
  - whether `SUBPIXEL_TOLERANCE` (0.5) is enough;
  - the cost of the third copy with an `iconTemplate`, against a copy that holds a fixed-size icon
    placeholder.
- **Decides:** per-button or per-group measuring, whether the math needs a leading gap per item (D5), and
  what the measuring copy contains. Its numbers feed Q5.

### S6: the bar in a dock toolbar and a narrow pane
- **Why:**
  - Toolbars shrink through `flex-shrink: 1000^index` down to `--dock-toolbar-min-content`.
  - A floating toolbar window is `max-content`.
  - A host with `container-type` has zero intrinsic width.
  - The toolbar body hides its scroll, so it clips an in-flow panel.
- **Build:** the bar inside the dock demo, in four places:
  - a top tray row with three toolbars;
  - a vertical left tray;
  - a floating toolbar window;
  - a narrow tool pane.

  The "More" menu goes through the overlay body host.
- **Measure:**
  - the strip's width against the toolbar body's, and whether the dock's `overflowing` stays false;
  - whether the bar collapses in the `max-content` window;
  - ResizeObserver loops between the bar's measurer and the dock's `measureSizes`;
  - the menu: not clipped, above floating windows (their growing `zIndex`, F3) and below the dock's overlays
    at 9000, `data-bs-theme` copied, and what happens when a toolbar is dragged while its menu is open.
- **Decides:** D10's contract, whether the dock needs a change, the menu's layering, and Q15.

### S7: the server render of a one-row bar
- **Why:** the server cannot measure. Priority-nav forces `overflowing` empty before hydration
  (`priority-nav.core.ts:129`), so a one-row bar at 390px shows every button until the first frame.
- **Build:** the bar in the Angular demo with SSR, at 390px. Compare two variants: wrapped until hydrated, and
  `nowrap` with the overflow clipped.
- **Measure:**
  - the layout shift (CLS) at hydration;
  - how long the flash lasts;
  - how disabled-until-hydrated buttons look;
  - what JS-off shows.
- **Decides:** the server layout (Q16, D6's Tier 2 note).

## Milestones

### M0: the owner's answers
- The owner answers PRD §8, in a grilling session as in #481. Q2, Q3, Q5, Q15 and Q16 wait for their
  spikes.
- The decisions the answers change are rewritten in the PRD, and the PRD's status becomes Accepted.

### M1: specs, red
- The specs in PRD §9:
  - the engine's and `sortable-list`'s;
  - the overflow core's;
  - `button-bar`'s and `dropdown-menu`'s;
  - the dock's `closing.spec.ts` and `snapshot.spec.ts`;
  - the e2e suites of the three demos.
- **Red for the recorded reason:** each test fails on `master`, on a missing export or its defect. A test that
  fails for another reason, such as a missing selector or a timeout, does not count.
- **As built:** skipped. The unit specs came with M2–M7, the e2e specs after M9, and the two `*.aria.spec.ts`,
  the touch e2e and the phone e2e last, when the PRD was checked against the branch.
- Record them red with one targeted run each:
  - from the lib folder, `npx vitest run --config vite.config.mts <file>`;
  - the e2e with `--grep` on the new tests, in Chromium.

### M2: the overflow core (D5)
- New entry `ui-core/overflow`:
  - the math, moved from `priority-nav/src/overflow.ts` with its spec;
  - `observeOverflow`, extracted from `priority-nav.core.ts:198-243`, with an axis;
  - what S5 found the math needs.
- `priority-nav` imports from it and re-exports the math. Its specs stay green unchanged.

### M3: dock (D8, D9)
- `dock/src/core/closing.ts`: `showDockPane`.
- `dock/src/core/snapshot.ts`: `reconcileDockLayout`, and the `zIndex` compaction in normalize. `removePane`
  becomes shared inside the core.
- **As built:** both functions have their specs in `showing.spec.ts`, and toolbar content shrinks with its
  toolbar (Q15, S6).
- Re-export both functions from the four fronts' `dock/src/index.ts`.
- `dock/README.md`: next to "Open and close by name", a section each on showing a pane and restoring a saved
  layout.

### M4: the sortable engine (D2, D3)
- `ui-core/sortable`: `SortableController`, the `connect` registry, the hit test S3 chose, the preview S2
  chose, auto-scroll on both axes, the keymap S4 chose, `DEFAULT_SORTABLE_MESSAGES`, and focus by key.
- `DragGesture` with the hold S1 chose. `reorderTarget` gains the cross-list keys, or the engine adds them on
  top of it.
- The core's doc comment states Tier 2.
- **As built:** the engine class is `SortableList`, and it does not use `reorderTarget`'s keys: a chord always
  belongs to the list (Q17). A visible key hint shows on keyboard focus (Q18).

### M5: `sortable-list` (D4)
- The D10 group: the core, `sortable-list.view.vue` and the manifest. Then `compile-components`, and the Lit
  `cem` target with `--skip-nx-cache`.
- Extend the conformance lists in the same commit.
- **As built:** the group also has the directives `[bsSortable]`, `[bsSortableItem]` and `[bsSortableHandle]` (Q1, Q2).

### M6: `dropdown-menu` and the bar in use mode (D6)
- `dropdown-menu.ts`: keep an authored `menuitemcheckbox` or `menuitemradio`.
- `ui-core/button-bar`:
  - the D10 group: data, groups, separators, row and wrap, the toolbar's roving;
  - overflow through `observeOverflow`;
  - the "More" menu as a `dropdown-menu` in an overlay body host;
  - `iconTemplate`, `messages`;
  - the Tier 2 server render S7 chose.
- The manifest: `bootstrap: ['button-group', 'dropdown']`.

### M7: the customize mode (D7)
- Customize mode in the bar's core and template:
  - visibility toggles, "Move to…", group headers with a handle, inline rename, remove, add and reset;
  - two engine levels.
- The `change` union and `group-<n>`.
- `applyButtonBarChange`.
- `forms` joins the manifest's partials, for the rename input.
- **As built:** no visibility toggles and no generated `group-<n>` ids. Buttons are added from a catalog and removed
  (Q9, Q11), and events carry the consumer's own objects. Reset asks first, unless `changed` is `false` (Q19).

### M8: the bar in dock toolbars (D10)
- Whatever S6 found the dock or the bar needs: the host's sizing, `min-width: 0`, vertical trays, the menu's
  layering.
- Nothing, if S6 found nothing.
- **As built:** S6's change to the dock's toolbar content landed with M3. Toolbars no longer scroll (Q15).

### M9: demos and docs
- The three pages in each demo (PRD §7), each with its keymap.
- READMEs: `sortable`, `overflow`, `button-bar`, `dock` (M3), `priority-nav` (the moved math), and
  `dropdown-menu` (authored roles).
- The demo navigation in each app.

### M10: one sweep, one push, the PR
- **Local sweep:**
  - `compile-components-check`;
  - the four libs' builds;
  - unit tests of `mintplayer-ui-core` and the four fronts;
  - the e2e specs this change touches, in the three demos, in each suite's own browsers: Chromium and Firefox,
    and WebKit for React and Vue.
- **Push once,** then open the PR against `master`. Its description says what ran, and what the spikes
  measured.

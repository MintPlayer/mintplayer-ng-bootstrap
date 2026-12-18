# Plan — Button bar: flyouts, and groups that fold under their names (#509)

PRD: [button-bar-flyouts-509.md](./button-bar-flyouts-509.md)

Status: **Implemented, 2026-12-18.** Branch `feat/button-bar-flyouts`, from `master` at `b6d0c308d` (after #508).

The first version was written from MintPlayer.Spark and had never been built, tested or seen. M1–M3 are that version, as
reviewed; M4 is what the review changed.

| Milestone | Scope | Done |
|---|---|---|
| M1 | The data and the reducer: `flyout`, `folded`, `ButtonBarList`, `ButtonBarFold`, the changes `flyout-add` and `flyout-remove`, the messages (D1, D7, D10–D12) | yes |
| M2 | Use mode: the press, the list and the five ways to open it, the corner mark and the tooltip, `aria-pressed`, More, folding (D2–D6, D8, D13) | yes |
| M3 | Customize mode: the nested list, its options, "Add a command", "Move to…", Delete, the focus after each change (D9–D11) | yes |
| M4 | The review: the list by place, D4's lift and key, D14, D15, the vertical box, and the carried lists in the sortable engine (PRD §4) | yes |
| M5 | Docs and demos: the button bar README, `CHANGELOG.md`, this plan and the PRD, the section "Flyouts and folding groups" in the three demos | yes |
| M6 | Unit sweep: ui-core 3732, Lit 2562 and Angular 549 specs, the React and Vue suites, `typecheck-views`, the Vue type check, `cem` | yes |
| M7 | Browser tests: six per demo, in the three `button-bar.spec.ts` files | written; not run locally, the pull request's workflow is their first run |
| M8 | A real iPhone and Android phone (the hold), and NVDA on a flyout | **open** |

After the release, Mercator builds its three tool layouts on this. That happens in MintPlayer.Spark.

## Traps

- **A spec that redraws everything on each render says nothing about focus after a sortable move.** The engine gives the
  focus back once, and the harness's second render drops it again. The fault of PRD §4.2 showed only in a browser.
- **A synthetic `click` has `detail` 0**, as a screen reader's has. A spec that plays a finger has to send `detail: 1`.
- **A Playwright screenshot resets a viewport set through CDP** in the middle of a touch. Use `page.setViewportSize` and
  take no picture while the finger is down.
- `nx lint` fails on `mintplayer-ng-bootstrap`, `mintplayer-web-components` and `ng-bootstrap-demo` inside ESLint itself,
  and on `mintplayer-ui-core` in files this branch does not touch. The workflow does not run it.

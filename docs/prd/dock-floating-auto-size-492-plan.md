# Plan — Dock: a floating window sized by its content scrolls, and never collapses; move mode reaches every target (#492)

PRD: [dock-floating-auto-size-492.md](./dock-floating-auto-size-492.md)

Status: **S1, S2 and M1–M5 done, 2026-12-15** (what was built is the PRD's §7). Branch
`fix/492-dock-floating-auto-height-scroll`, from `master` at `4dc29bd9a` (after #493 and #494). Pull request #497.

Spike notes are in `docs/prd/spikes/issue-492/`: `harness.mjs` serves the real Lit dock from source on
127.0.0.1:4792 (`?scene=…&rule=…`), `probe.mjs` measures every scene in Chromium, Firefox and WebKit,
`probe-split.mjs` prints every box of one window, `probe-move.mjs` runs M, B on a tab of an auto window.

**Tests first**, as in #493: the new specs are written before the fix and recorded red by one targeted run. The
sweep runs once per round. Push once per round.

| Milestone | Scope |
|---|---|
| S1 | A stack in an auto window: cause, which windows, the rule's effect elsewhere (three engines) |
| S2 | A split in an auto window: the collapse, every route to one |
| M1 | Specs (red): e2e for D1 and D2, Lit for D2/D4, ui-core for D4 |
| M2 | D1 (the sheet), D2–D3 (`dock.core.ts`), D4 (`core/snapshot.ts`) |
| M3 | Docs: README caveat, CHANGELOG; the spike probes rerun without a rule, against the fix |
| M4 | Sweep: compile-components, codegen, the dock specs (ui-core, Lit), the ng dock e2e; PR #497 |
| M5 | The owner's review: fix what the work found, in this pull request. D6 (move mode reaches every drop target) and D7 (its zone names are labels), their specs, the keymap text in the README and the three demos; sweep; push; queue |

## How it went

- **M1.** The ui-core and Lit specs were recorded red by one targeted run: the D4 and D2 specs failed on the
  missing size, and the D5 specs passed, as they describe what stays. The e2e was not run red: S1 and S2 measured
  that failure in all three engines.
- **M4, first e2e run.** Both new tests failed. The scroll test asked for the whole last tool to show in a pane
  shorter than one tool; it now asks for the end of it. The move test tried to bring Draw into Modify's window by
  move mode, which then offered docked stacks only. For this round it dragged Draw onto "Dock to center".
- **M4, second run.** D2 as first built (keep the on-screen size) left each palette 8px of content. D2 was revised
  to grow the window by the stack it split (PRD §3, §7). The dock's unit specs and the two #492 e2e tests were run
  again after it. The other 97 dock e2e tests had passed against the first build. The ng e2e config runs Chromium
  and Firefox; WebKit ran in the spike probes only.
- **M5.** The pull request listed the move mode gap as "found along the way, not fixed here". The owner asked for
  it to be fixed here, not filed. D6 and D7 were written with their specs: the Lit specs for joining a stack as a
  tab, for reaching a floating window's stack but not a toolbar window's, and for the labels. The D2 e2e now brings
  Draw into Modify's window by keyboard, which covers D6 in the demo. The D6/D7 specs were not recorded red: against
  the old code the first arrow announced "Top of Editor, option 1 of 5." The sweep for this round:
  compile-components-check; the dock unit specs of ui-core (431) and the Lit front (77); every dock e2e of the ng
  demo in Chromium and Firefox, where 99 passed and the keyboard version of the D2 test failed in both. Its loop
  matched "Center of Modify" only at the start of the recorded text, which never happened in the demo, so the
  cycle ran out and Enter committed another target. Unanchored, the two #492 tests passed in both engines.

After the release: Mercator removes its copy of the rule (MintPlayer.Spark#833), in that repository.

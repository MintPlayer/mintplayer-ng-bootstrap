# Plan — Dock: a floating window sized by its content scrolls, and never collapses (#492)

PRD: [dock-floating-auto-size-492.md](./dock-floating-auto-size-492.md)

Status: **S1, S2 and M1–M4 done, 2026-12-15** (what was built is the PRD's §7). Branch
`fix/492-dock-floating-auto-height-scroll`, from `master` at `4dc29bd9a` (after #493 and #494).

Red in M1: the ui-core and Lit specs, by one targeted run (the D4 and D2 specs failed on the missing size; the D5
specs passed, as they describe what stays). The e2e was not run red: S1 and S2 measured that failure in all three
engines. Green in M4: compile-components-check; the dock unit specs of ui-core and the Lit front; the ng demo's dock
e2e in Chromium and Firefox (the two engines its config runs); the spike probes, rerun without a rule, in Chromium,
Firefox and WebKit.

The first e2e run failed both new tests: the scroll test asked for the whole last tool to show in a pane shorter
than one tool (it now asks for the end of it), and the move test tried to bring Draw into Modify's window by move
mode, which offers docked stacks only. It now drags Draw onto the window's "Dock to center" button. The second run
showed D2 as first built (keep the on-screen size) leaving each palette 8px of content; D2 was revised to grow the
window by the stack it split (PRD §3, §7). After that change, which only touches a move inside an auto-sized
window, the dock's unit specs and the two #492 e2e tests were run again; the other 97 dock e2e tests had passed
against the first build.

Spike notes are in `docs/prd/spikes/issue-492/`: `harness.mjs` serves the real Lit dock from source on
127.0.0.1:4792 (`?scene=…&rule=…`), `probe.mjs` measures every scene in Chromium, Firefox and WebKit,
`probe-split.mjs` prints every box of one window, `probe-move.mjs` runs M, B on a tab of an auto window.

**Tests first**, as in #493: the new specs are written before the fix and recorded red by one targeted run. The
sweep runs once, in M4. Push once, at the end.

| Milestone | Scope |
|---|---|
| S1 | A stack in an auto window: cause, which windows, the rule's effect elsewhere (three engines) |
| S2 | A split in an auto window: the collapse, every route to one |
| M1 | Specs (red): e2e for D1 and D2, Lit for D2/D4, ui-core for D4 |
| M2 | D1 (the sheet), D2–D3 (`dock.core.ts`), D4 (`core/snapshot.ts`) |
| M3 | Docs: README caveat, CHANGELOG; the spike probes rerun without a rule, against the fix |
| M4 | Sweep: compile-components, codegen, the dock specs (ui-core, Lit), the ng dock e2e in three engines; builds; PR |

After the release: Mercator removes its copy of the rule (MintPlayer.Spark#833), in that repository.

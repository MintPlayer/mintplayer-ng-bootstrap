# Plan — Dock: a floating window sized by its content scrolls, and never collapses (#492)

PRD: [dock-floating-auto-size-492.md](./dock-floating-auto-size-492.md)

Status: **S1, S2 done; M1–M4 in progress, 2026-12-15.** Branch `fix/492-dock-floating-auto-height-scroll`, from
`master` at `4dc29bd9a` (after #493 and #494).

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

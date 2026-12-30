# S3 and S4 — The router and the layout

2026-12-30. Measured on the library's own code (`libs/mintplayer-ui-core/pg/flowchart/router.pg`, `pg/flowchart-layout/`), not on throwaway versions: a
throwaway would have been the same work twice. Generated TypeScript, bundled with esbuild, Node 24, the owner's desktop with other programs open.

## S3: the router. **It is fast enough**

[`router/bench.mjs`](./router/bench.mjs): blocks on a loose raster with a fixed seed; one block dragged across the others for 200 frames.

| | 100 blocks, 133 lines | 500 blocks, 670 lines | Limit |
|---|---|---|---|
| One frame of a drag: scene, routes and paths, 95th percentile | 3.6 ms | 8.8 ms | 4 ms at 100 blocks |
| All routes, first time | 44 ms | 195 ms | 500 ms |
| After the drop, only what changed | 11 ms | 42 ms | |
| Lines through a block | 0 | 0 | |
| Two runs the same | yes | yes | |
| After the drop the same as routing everything | yes | yes | |

A dragged connection changed its number of bends 13 and 10 times in 200 frames.

**What makes it work.** A route depends on its two ends and on the blocks within 80 px of the box round them, and on nothing else. So the grid stays small, and
after a change only the connections with a changed block near them are looked at. A step through a block isn't forbidden but very dear, so there is always
a line, also between two blocks that touch.

**Not done:** the comparison with hand-written TypeScript (the PRD's "at most 1.5 times slower"). The limits are met, so it decides nothing. Chromium itself
wasn't timed apart from Node; both run V8.

## S4: the layout. **The numbers are met; the owner still has to judge the pictures**

[`layout/gallery.mjs`](./layout/gallery.mjs) lays out the ten charts of `flowchart-layout/src/testing/ten-charts.ts` in both directions and writes `out/down.html` and `out/right.html`.

- The main path has no sideways step in nine charts. In the tenth, with lanes, it must cross from lane to lane, and is straight within them.
- Laid out twice, or laid out again: the same.
- 50 blocks: 4 ms. 500 blocks with 199 random returning lines: 0.35 s. The limit is 1 s.

**What the pictures changed:**
- A returning line took part in the ordering at first, with a place in each layer it passes. It pushed "no" branches to the left of the main path, and made 500
  blocks take over 15 s. Now it takes no part, and the router leads it round.
- The bends of a long line share one place when it crosses no other long line. That is also what brought the time down.
- Network simplex stays (D12): it finishes, and the cut values it keeps up to date equal those computed anew.

**Learned about Polyglot:** the default values of a *record* are filled in where `.pg` code makes one. TypeScript that calls the constructor has to pass them all; a value left out is
`undefined`, and silently 0 in a sum.

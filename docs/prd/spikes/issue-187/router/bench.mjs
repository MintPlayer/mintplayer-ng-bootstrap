// S3: the library's own router (libs/mintplayer-ui-core/pg/flowchart/router.pg), on charts with a fixed seed.
//   node docs/prd/spikes/issue-187/router/bench.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const here = import.meta.dirname;
const out = join(here, 'out');
mkdirSync(out, { recursive: true });
const from = '../../../../../libs/mintplayer-ui-core/flowchart/src/generated';
await build({
  stdin: { contents: ['document', 'scene', 'router', 'line', 'shapes'].map((m) => `export * from '${from}/${m}';`).join('\n'), resolveDir: here, loader: 'ts' },
  bundle: true, format: 'esm', outfile: join(out, 'flow.mjs'), logLevel: 'error',
});
const f = await import('./out/flow.mjs');

let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const kinds = new f.Kinds(['process', 'decision', 'data', 'terminator'].map((k) => f.standardKind(k, 'yes', 'no')));
const block = (id, kind, x, y, w, h) => new f.Block(id, kind, x, y, w, h, id, null, null, null, null, null, null);
/** Blocks on a loose raster, each moved a little; connections mostly to a block nearby. */
const chart = (count, lines) => {
  const columns = Math.ceil(Math.sqrt(count));
  const blocks = Array.from({ length: count }, (_, i) => {
    const kind = ['process', 'process', 'decision', 'data'][Math.floor(random() * 4)];
    const k = kinds.find(kind);
    return block(`b${i}`, kind, (i % columns) * 260 + Math.floor(random() * 60), Math.floor(i / columns) * 180 + Math.floor(random() * 50), k.width, k.height);
  });
  const connections = Array.from({ length: lines }, (_, i) => {
    const a = Math.floor(random() * count);
    const b = Math.max(0, Math.min(count - 1, a + (Math.floor(random() * 5) - 1) * columns + Math.floor(random() * 5) - 2));
    const exit = blocks[a].kind === 'decision' ? ['yes', 'no'][i % 2] : 'out';
    return new f.Connection(`c${i}`, new f.End(`b${a}`, exit), new f.End(`b${b}`, 'in'), '', 'orthogonal', 'solid', 'end', []);
  }).filter((c) => c.source.block !== c.target.block);
  return new f.Chart(blocks, connections, [], null);
};
const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.95)].toFixed(2);
const move = (c, id, dx, dy) => new f.Chart(c.blocks.map((b) => (b.id === id ? block(b.id, b.kind, b.x + dx, b.y + dy, b.width, b.height) : b)), c.connections, [], null);
const same = (a, b, edges) => edges.every((e) => JSON.stringify(a.of(e.id)) === JSON.stringify(b.of(e.id)));

for (const [count, lines] of [[100, 140], [500, 700]]) {
  const c = chart(count, lines);
  const scene = f.sceneOf(c, kinds);
  const first = performance.now();
  let routes = new f.Routes(scene);
  const cold = performance.now() - first;
  const all = Array.from({ length: 5 }, () => {
    const t = performance.now();
    routes = new f.Routes(scene);
    return performance.now() - t;
  });
  // The two ends' own blocks are touched by the line, so they count smaller.
  const own = (n, e) => n.id === e.source.node || n.id === e.target.node;
  const through = scene.edges.filter((e) => scene.nodes.some((n) => f.crossesRect(routes.of(e.id), f.grown(n.rect, own(n, e) ? -22 : -1)))).length;
  console.log(`${count} blocks, ${scene.edges.length} lines: all routes ${cold.toFixed(0)} ms cold, ${Math.min(...all).toFixed(0)} ms warm; twice the same: ${same(routes, new f.Routes(scene), scene.edges)}; lines through a block: ${through}`);

  // A drag of 200 steps, across other blocks, of a block in the middle: what one frame costs.
  const id = `b${Math.floor(count / 2 + Math.sqrt(count) / 2)}`;
  const frames = [];
  const parts = { scene: [], routes: [], draw: [] };
  let looked = 0;
  let changes = 0;
  let previous = new Map();
  for (let i = 0; i < 200; i += 1) {
    const t0 = performance.now();
    const next = f.sceneOf(move(c, id, i * 3, i), kinds);
    const t1 = performance.now();
    const found = routes.during(next, [id]);
    const t2 = performance.now();
    const edges = new Map(next.edges.map((e) => [e.id, e]));
    found.forEach((r) => f.drawn(edges.get(r.id), r.points, f.noJumps()));
    const t3 = performance.now();
    frames.push(t3 - t0);
    parts.scene.push(t1 - t0);
    parts.routes.push(t2 - t1);
    parts.draw.push(t3 - t2);
    looked += found.length;
    changes += found.filter((r) => previous.has(r.id) && previous.get(r.id) !== r.points.length).length;
    previous = new Map(found.map((r) => [r.id, r.points.length]));
  }
  console.log(`  a drag frame: p95 ${p95(frames)} ms, worst ${Math.max(...frames).toFixed(2)} (p95 of scene ${p95(parts.scene)}, routes ${p95(parts.routes)}, drawing ${p95(parts.draw)}); ${(looked / 200).toFixed(1)} lines a frame, ${changes} changes of shape in 200 frames`);

  // After the drop: only what changed, against everything.
  const dropped = f.sceneOf(move(c, id, 600, 200), kinds);
  const t = performance.now();
  routes.update(dropped);
  const update = performance.now() - t;
  console.log(`  after the drop ${update.toFixed(1)} ms; equal to routing everything: ${same(routes, new f.Routes(dropped), dropped.edges)}`);

  const up = new f.Uprights(dropped, routes);
  const b = dropped.bounds;
  const nodes = dropped.nodes.map((n) => `<path transform="translate(${n.rect.x},${n.rect.y})" fill="#eef" stroke="#36c" d="${f.shapePath(n.shape, n.rect.width, n.rect.height)}"/>`);
  const edges = dropped.edges.map((e) => {
    const p = routes.of(e.id);
    const d = f.drawn(e, p, up.jumps(p, e.id));
    return `<path fill="none" stroke="#555" stroke-width="1.5" d="${d.d}"/><path fill="#c33" d="${d.head}"/>`;
  });
  writeFileSync(join(out, `${count}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - 60} ${b.y - 60} ${b.width + 120} ${b.height + 120}"><rect x="-999" y="-999" width="99999" height="99999" fill="white"/>${nodes.join('')}${edges.join('')}</svg>`);
}

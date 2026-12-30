// S4: the ten charts laid out by the library's own layout, both ways, as one page to look at; and what it costs.
//   node docs/prd/spikes/issue-187/layout/gallery.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const here = import.meta.dirname;
const out = join(here, 'out');
mkdirSync(out, { recursive: true });
const lib = resolve(here, '../../../../../libs/mintplayer-ui-core');
const generated = (entry, names) => names.map((m) => `export * from '${lib}/${entry}/src/generated/${m}';`.replaceAll('\\', '/')).join('\n');
await build({
  stdin: {
    contents: `${generated('flowchart', ['document', 'scene', 'router', 'line', 'shapes', 'edit'])}\n${generated('flowchart-layout', ['layout'])}
      export { chartRecord } from '${lib}/flowchart/src/json';\nexport { TEN_CHARTS, chartOf } from '${lib}/flowchart-layout/src/testing/ten-charts';`.replaceAll('\\', '/'),
    resolveDir: here,
    loader: 'ts',
  },
  bundle: true, format: 'esm', outfile: join(out, 'flow.mjs'), logLevel: 'error',
});
const f = await import('./out/flow.mjs');
const kinds = new f.Kinds(f.SHAPES.map((s) => f.standardKind(s, 'yes', 'no')));
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const draw = (scene) => {
  const routes = new f.Routes(scene);
  const up = new f.Uprights(scene, routes);
  const frames = [...scene.bands, ...scene.frames].map((g) => `<rect x="${g.rect.x}" y="${g.rect.y}" width="${g.rect.width}" height="${g.rect.height}" fill="#f6f6f6" stroke="#bbb"/><text x="${g.rect.x + 10}" y="${g.rect.y + 20}" font-size="13">${escape(g.label)}</text>`);
  const nodes = scene.nodes.map((n) => `<path transform="translate(${n.rect.x},${n.rect.y})" fill="#eef3ff" stroke="#36c" stroke-width="1.5" d="${f.shapePath(n.shape, n.rect.width, n.rect.height)}"/><text x="${n.rect.centerX}" y="${n.rect.centerY + 4}" text-anchor="middle" font-size="13">${escape(n.text)}</text>`);
  const lines = scene.edges.map((e) => {
    const p = routes.of(e.id);
    const d = f.drawn(e, p, up.jumps(p, e.id));
    return `<path fill="none" stroke="#444" stroke-width="1.5" d="${d.d}"/><path fill="#444" d="${d.head}"/>${e.connection.label ? `<text x="${d.label.x}" y="${d.label.y + 4}" text-anchor="middle" font-size="12" stroke="#fff" stroke-width="4" paint-order="stroke">${e.connection.label}</text>` : ''}`;
  });
  let bends = 0;
  let box = scene.bounds;
  scene.edges.forEach((e) => {
    const points = routes.of(e.id);
    bends += points.length - 2;
    points.forEach((p) => { box = f.joined(box, new f.Rect(p.x, p.y, 0, 0)); });
  });
  const b = f.grown(box, 16);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.width} ${b.height}" width="${Math.round(b.width * 0.62)}" font-family="Segoe UI, sans-serif">${frames.join('')}${lines.join('')}${nodes.join('')}</svg>`, bends };
};

const laid = (chart, direction) => f.layered(chart, kinds, new f.LayoutOptions(direction, 50, 64), []).chart;
/** Steps to the side on the main path: from the first block along each first exit, until a block comes twice. */
const sideways = (scene, right) => {
  const seen = new Set();
  let at = scene.nodes[0];
  let steps = 0;
  while (at && !seen.has(at.id)) {
    seen.add(at.id);
    const first = at.ports.filter((p) => p.direction === 'out').map((p) => scene.edges.find((e) => e.source.node === at.id && e.source.port === p.id)).find(Boolean);
    if (!first || seen.has(first.target.node)) break;
    if (right ? first.source.y !== first.target.y : first.source.x !== first.target.x) steps += 1;
    at = f.findNode(scene, first.target.node);
  }
  return steps;
};
for (const direction of ['down', 'right']) {
  const parts = Object.entries(f.TEN_CHARTS).map(([name, chart]) => {
    const record = f.chartRecord(chart);
    const done = laid(record, direction);
    const scene = f.sceneOf(done, kinds);
    const again = JSON.stringify(laid(done, direction).blocks) === JSON.stringify(done.blocks);
    const { svg, bends } = draw(scene);
    console.log(`${direction.padEnd(6)} ${name.padEnd(48)} sideways steps on the main path ${sideways(scene, done.blocks.some((b) => b.ports))}, bends ${bends}, laid out again the same: ${again}`);
    return `<figure><figcaption>${name}</figcaption>${svg}</figure>`;
  });
  writeFileSync(join(out, `${direction}.html`), `<!doctype html><meta charset="utf-8"><style>body{font:14px Segoe UI;display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}figure{margin:0;border:1px solid #ddd;padding:8px}figcaption{font-weight:600}</style>${parts.join('')}`);
}

// Size: a decision tree with loops, 50 and 500 blocks.
for (const count of [50, 500]) {
  const lines = Array.from({ length: count - 1 }, (_, i) => {
    const parent = Math.floor(i / 1.6);
    return `b${parent}.${i % 2 ? 'yes' : 'no'}:decision:b${parent} > b${i + 1}:decision:b${i + 1}`;
  }).concat(Array.from({ length: Math.floor(count * 0.4) }, (_, i) => `b${count - 1 - i}.no > b${Math.floor((count - 1 - i) / 3)}`));
  const chart = f.chartRecord(f.chartOf(lines.join('\n')));
  const times = Array.from({ length: count > 100 ? 2 : 5 }, () => { const t = performance.now(); laid(chart, 'down'); return performance.now() - t; });
  console.log(`${count} blocks, ${chart.connections.length} connections: ${times[0].toFixed(0)} ms cold, ${Math.min(...times).toFixed(0)} ms warm`);
}

const browser = await chromium.launch();
await Promise.all(['down', 'right'].map(async (direction) => {
  const page = await browser.newPage({ viewport: { width: 1700, height: 1000 } });
  await page.goto(`file:///${join(out, `${direction}.html`).replaceAll('\\', '/')}`);
  await page.screenshot({ path: join(out, `${direction}.png`), fullPage: true });
}));
await browser.close();

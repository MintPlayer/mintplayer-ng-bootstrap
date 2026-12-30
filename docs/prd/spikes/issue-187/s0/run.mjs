// S0: one Polyglot project, two entries. Is the shared record in the library build once, does an app with only
// `flowchart` get none of the layout, and what does JSON to records and back cost?
//   node docs/prd/spikes/issue-187/s0/run.mjs <path to the polyglot CLI>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build as bundle } from 'esbuild';
import { build } from 'vite';

const here = import.meta.dirname;
const out = join(here, 'out');
rmSync(out, { recursive: true, force: true });
const started = performance.now();
execFileSync(process.argv[2], ['build'], { cwd: here, stdio: 'inherit' });
console.log(`polyglot build: ${Math.round(performance.now() - started)} ms`);

for (const entry of ['flowchart', 'flowchart-layout']) {
  writeFileSync(join(out, entry, 'index.ts'), `export * from './src/generated/${entry === 'flowchart' ? 'document' : 'layout'}';\n`);
}
const list = (dir) => readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(ts|m?js)$/.test(f));
console.log('generated:', list(out).join(', '));

// The library build, with the options of libs/mintplayer-ui-core/vite.config.mts.
const dist = join(out, 'dist');
await build({
  root: here,
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir: dist,
    target: 'es2022',
    lib: {
      entry: { 'flowchart/index': join(out, 'flowchart/index.ts'), 'flowchart-layout/index': join(out, 'flowchart-layout/index.ts') },
      formats: ['es'],
      fileName: (_f, name) => `${name}.mjs`,
    },
    rolldownOptions: { output: { preserveModules: false, entryFileNames: '[name].mjs', chunkFileNames: 'chunks/[name]-[hash].mjs' } },
  },
});
const files = list(dist);
const count = (needle) => files.map((f) => [f, readFileSync(join(dist, f), 'utf8').split(needle).length - 1]).filter(([, n]) => n);
console.log('dist:', files.join(', '));
console.log('files that build a Block class:', JSON.stringify(count('class ')));

mkdirSync(join(out, 'app'), { recursive: true });
writeFileSync(join(out, 'app/one.mjs'), `import { moved } from '../dist/flowchart/index.mjs';\nconsole.log(moved);\n`);
const app = await bundle({ entryPoints: [join(out, 'app/one.mjs')], bundle: true, write: false, format: 'esm', minify: true });
const text = app.outputFiles[0].text;
console.log(`app with flowchart only: ${text.length} bytes, layout in it: ${text.includes('LAYERED_LAYOUT_MARKER')}`);

const chart = await import(pathToFileURL(join(dist, 'flowchart/index.mjs')).href);
const layout = await import(pathToFileURL(join(dist, 'flowchart-layout/index.mjs')).href);
const plain = {
  version: 1,
  blocks: Array.from({ length: 1000 }, (_, i) => ({ id: `b${i}`, kind: 'process', x: i, y: 0, width: 160, height: 60, text: `Block ${i}`, data: { n: i } })),
};
const toRecords = (c) => new chart.Chart(c.version, c.blocks.map((b) => new chart.Block(b.id, b.kind, b.x, b.y, b.width, b.height, b.text, b.data)));
const toPlain = (c) => ({ version: c.version, blocks: c.blocks.map((b) => ({ ...b })) });
const times = Array.from({ length: 200 }, () => {
  const t = performance.now();
  toPlain(toRecords(plain));
  return performance.now() - t;
}).sort((a, b) => a - b);
const back = toPlain(toRecords(plain));
console.log(`1,000 blocks there and back: median ${times[100].toFixed(3)} ms, worst ${times.at(-1).toFixed(2)} ms`);
console.log('equal JSON:', JSON.stringify(back) === JSON.stringify(plain), '| data is the same object:', back.blocks[5].data === plain.blocks[5].data);
console.log('plain result:', Object.getPrototypeOf(back.blocks[0]) === Object.prototype);
console.log('the layout returns the same Block class:', layout.column(toRecords(plain), 10).blocks[0] instanceof chart.Block);

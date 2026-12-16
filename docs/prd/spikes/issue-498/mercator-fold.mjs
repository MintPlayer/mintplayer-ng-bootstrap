// Runs mercator-fold.ts against a MintPlayer.Spark checkout (#498 S1).
//   node docs/prd/spikes/issue-498/mercator-fold.mjs C:/Repos/MintPlayer.Spark
import { build } from 'esbuild';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const spark = process.argv[2];
if (!spark) throw new Error('usage: node mercator-fold.mjs <MintPlayer.Spark checkout>');
const editor = resolve(spark, 'apps/Mercator/Mercator/ClientApp/src/app/editor');

const mercator = {
  name: 'mercator',
  setup(b) {
    b.onResolve({ filter: /^mercator:sketch-panes$/ }, () => ({ path: resolve(editor, 'sketch-panes.ts') }));
    // DRAWING_PANE, isSketchPane, SKETCH_PREFIX and isRecord are used (sketch-panes.ts:2), as tool-windows.ts defines them
    // (isRecord since MintPlayer.Spark#862, #505).
    b.onResolve({ filter: /^\.\/tool-windows$/ }, () => ({ path: 'tool-windows', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
      contents:
        "export const DRAWING_PANE = 'drawing'; export const SKETCH_PREFIX = 'sketch:'; export const isSketchPane = (p) => p === DRAWING_PANE || p.startsWith(SKETCH_PREFIX);" +
        " export const isRecord = (v) => typeof v === 'object' && v !== null;",
      loader: 'js',
    }));
  },
};

const result = await build({
  entryPoints: [resolve(here, 'mercator-fold.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  absWorkingDir: repo,
  tsconfig: resolve(repo, 'tsconfig.base.json'),
  plugins: [mercator],
  logLevel: 'warning',
});
const out = resolve(mkdtempSync(resolve(tmpdir(), 'mercator-fold-')), 'probe.mjs');
writeFileSync(out, result.outputFiles[0].contents);
await import(pathToFileURL(out).href);

// Bundles a #504 probe against the workspace's ui-core sources (tsconfig.base.json paths) and runs it.
//   node docs/prd/spikes/issue-504/run.mjs docs/prd/spikes/issue-504/matrix.ts
import { build } from 'esbuild';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const entry = process.argv[2];
if (!entry) throw new Error('usage: node run.mjs <probe.ts>');

const result = await build({
  entryPoints: [resolve(entry)],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  absWorkingDir: repo,
  tsconfig: resolve(repo, 'tsconfig.base.json'),
  logLevel: 'warning',
});
const out = resolve(mkdtempSync(resolve(tmpdir(), 'issue-504-')), 'probe.mjs');
writeFileSync(out, result.outputFiles[0].contents);
await import(pathToFileURL(out).href);

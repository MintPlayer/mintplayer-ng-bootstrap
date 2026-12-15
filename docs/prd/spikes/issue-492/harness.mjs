// Serves harness.ts (the real Lit dock, from source) on 127.0.0.1:4792, bundled anew for each page.
//   node docs/prd/spikes/issue-492/harness.mjs
// Scenes: /?scene=tall-tool|tall-doc|wide-tool|tall-split|fixed-tool|fits-tool&rule=none|issue|...
// Needs the generated fronts and styles: nx run mintplayer-ui-core:compile-components and :codegen.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');

const bundle = () => build({
  entryPoints: [resolve(here, 'harness.ts')],
  bundle: true,
  format: 'esm',
  write: false,
  absWorkingDir: repo,
  tsconfig: resolve(repo, 'tsconfig.base.json'),
  logLevel: 'warning',
});
// The dock is 1000 × 500, so a 1200px tall or 2000px wide block does not fit.
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>probe</title><link rel="stylesheet" href="/b.css">
<style>.probe-dock{display:block;width:1000px;height:500px}body{margin:10px}
.probe-block{background:repeating-linear-gradient(45deg,#ccc 0 10px,#eee 10px 20px)}</style></head>
<body><main id="app"></main><script type="module" src="/m.js"></script></body></html>`;
const files = {
  '/m.js': async () => ['text/javascript', (await bundle()).outputFiles[0].contents],
  '/b.css': () => ['text/css', readFileSync(resolve(repo, 'libs/mintplayer-ui-core/styles/bootstrap.css'))],
};
createServer(async (request, response) => {
  try {
    const [type, body] = (await files[request.url.split('?')[0]]?.()) ?? ['text/html', page];
    response.writeHead(200, { 'content-type': type });
    response.end(body);
  } catch (error) {
    response.writeHead(500).end(String(error));
  }
}).listen(4792, '127.0.0.1', () => console.log('http://127.0.0.1:4792/#tall-tool'));

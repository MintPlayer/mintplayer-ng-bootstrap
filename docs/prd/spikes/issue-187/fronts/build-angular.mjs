// The Angular front without the Vite plugin: ngc compiles ahead of time, esbuild bundles.
//   node docs/prd/spikes/issue-187/fronts/build-angular.mjs [--bundle]     --bundle reuses the last ngc output
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import linker from '@angular/compiler-cli/linker/babel';
import { transformAsync } from '@babel/core';
import { build } from 'esbuild';

const here = import.meta.dirname;
const repo = resolve(here, '../../../../..');
const out = join(here, 'dist/tsc');
const seconds = (from) => `${((performance.now() - from) / 1000).toFixed(1)} s`;

if (!process.argv.includes('--bundle')) {
  rmSync(out, { recursive: true, force: true });
  const started = performance.now();
  const ngc = spawnSync(process.execPath, [join(repo, 'node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js'), '-p', join(here, 'tsconfig.json')], { encoding: 'utf8', timeout: 240_000 });
  console.log(`ngc: exit ${ngc.status} after ${seconds(started)} ${(ngc.stdout + ngc.stderr).slice(0, 1500)}`);
  if (ngc.status !== 0) process.exit(1);
}

const started = performance.now();
const at = (path) => join(out, path);
await build({
  entryPoints: [at('docs/prd/spikes/issue-187/fronts/main-angular.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  outfile: join(here, 'dist/angular/assets/index.js'),
  define: { ngDevMode: 'false', ngJitMode: 'false' },
  nodePaths: [join(repo, 'node_modules')],
  logLevel: 'error',
  plugins: [{
    name: 'workspace',
    setup(b) {
      b.onResolve({ filter: /^@spike\/core\// }, (a) => ({ path: at(`docs/prd/spikes/issue-187/fronts/core/${a.path.slice(12)}/index.js`) }));
      b.onResolve({ filter: /^@mintplayer\// }, (a) => ({ path: at(`libs/mintplayer-${a.path.slice(12)}/index.js`) }));
      // Angular's packages ship partially compiled: unlinked, they ask for the JIT compiler.
      b.onLoad({ filter: /[\\/]@angular[\\/].*\.mjs$/ }, async (a) => {
        const source = readFileSync(a.path, 'utf8');
        if (!source.includes('ɵɵngDeclare')) return { contents: source, loader: 'js' };
        const linked = await transformAsync(source, { filename: a.path, plugins: [linker], configFile: false, babelrc: false, compact: false });
        return { contents: linked.code, loader: 'js' };
      });
    },
  }],
});
writeFileSync(join(here, 'dist/angular/index.html'), readFileSync(join(here, 'index.html'), 'utf8').replace('/MAIN', './assets/index.js'));
console.log(`esbuild: ${seconds(started)}`);

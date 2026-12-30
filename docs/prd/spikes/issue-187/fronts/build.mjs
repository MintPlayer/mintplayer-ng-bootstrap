// Production builds of the spike page, one process per front, at the same time.
//   node docs/prd/spikes/issue-187/fronts/build.mjs [angular,react,vue,lit]
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const here = import.meta.dirname;
const repo = resolve(here, '../../../../..').replace(/\\/g, '/');

if (!process.env.FRONT) {
  const fronts = (process.argv[2] ?? 'angular,react,vue,lit').split(',');
  const codes = await Promise.all(
    fronts.map((front) => new Promise((done) => {
      const started = performance.now();
      const child = spawn(process.execPath, [import.meta.filename], { env: { ...process.env, FRONT: front, NODE_ENV: 'production' }, stdio: 'inherit' });
      const timer = setTimeout(() => child.kill(), 75_000);
      child.on('exit', (code) => {
        clearTimeout(timer);
        console.log(`${front}: exit ${code} after ${((performance.now() - started) / 1000).toFixed(1)} s`);
        done(code);
      });
    })),
  );
  process.exit(codes.every((code) => code === 0) ? 0 : 1);
}

const front = process.env.FRONT;
const { build } = await import('vite');
const plugins = {
  angular: async () => (await import('@analogjs/vite-plugin-angular')).default({ tsconfig: resolve(here, 'tsconfig.json'), disableTypeChecking: true, ...(process.env.FAST ? { fastCompile: true } : {}) }),
  react: async () => (await import('@vitejs/plugin-react')).default(),
  vue: async () => (await import('@vitejs/plugin-vue')).default(),
  lit: async () => [],
};
const main = { angular: 'main-angular.ts', react: 'main-react.tsx', vue: 'main-vue.ts', lit: 'main-lit.ts' }[front];
try {
  await build({
    configFile: false,
    root: here,
    base: './',
    cacheDir: `${repo}/node_modules/.vite/spikes-issue-187-${front}`,
    logLevel: 'error',
    plugins: [
      { name: 'spike-entry', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('MAIN', main) } },
      await plugins[front](),
    ],
    resolve: {
      alias: [
        { find: /^@spike\/core\/(.*)$/, replacement: `${here.replace(/\\/g, '/')}/core/$1/index.ts` },
        { find: /^@mintplayer\/(ui-core|ng-bootstrap|web-components)\/(.*)$/, replacement: `${repo}/libs/mintplayer-$1/$2/index.ts` },
      ],
    },
    build: { outDir: `dist/${front}`, emptyOutDir: true, target: 'es2022' },
  });
  process.exit(0);
} catch (error) {
  console.error(`${front}: ${String(error?.message ?? error).slice(0, 900)}`);
  process.exit(1);
}

// The #512 spike harness: the real Lit priority nav and dock, from source.
//   [PROMOTE=1 PORT=4812] npx vite --config docs/prd/spikes/issue-512/vite.config.mts
// PROMOTE patches a candidate into the overlay stack as it is served: an overlay opened while a popover is open joins
// the top layer itself, above it. The sources stay as they are. Then http://127.0.0.1:4811/?place=<place>&how=<how>
// (both listed in harness.ts). Needs the generated fronts and styles:
// nx run-many -t compile-components codegen -p mintplayer-ui-core.
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';

const RESET = "{ margin: '0', padding: '0', border: '0', overflow: 'visible', background: 'none', color: 'inherit', width: 'auto', height: 'auto' }";
const patches = [
  ["host.style.setProperty('z-index', String(zIndex));", `host.style.setProperty('z-index', String(zIndex));
  if (doc.querySelector(':popover-open')) {
    Object.assign(host.style, ${RESET});
    host.setAttribute('popover', 'manual');
    host.showPopover();
  }`],
  ["dismissStack.release(token);", "dismissStack.release(token);\n      host.removeAttribute('popover');"],
] as const;
const promote: Plugin = {
  name: 'spike-512-promote',
  enforce: 'pre',
  transform(code, id) {
    if (!process.env['PROMOTE'] || !/overlay-stack\.ts$/.test(id.split('?')[0])) return undefined;
    return patches.reduce((text, [from, to]) => {
      if (!text.includes(from)) throw new Error('#512 spike: the patched line is gone from overlay-stack.ts');
      return text.replace(from, () => to);
    }, code);
  },
};

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: `../../../../node_modules/.vite/spikes-issue-512${process.env['PROMOTE'] ? '-promote' : ''}`,
  server: { port: Number(process.env['PORT'] ?? 4811), host: '127.0.0.1', strictPort: true, fs: { allow: ['../../../..'] } },
  plugins: [promote, vue()],
  resolve: { tsconfigPaths: true },
});

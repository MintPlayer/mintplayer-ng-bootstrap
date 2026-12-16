// The #498 spike harness: the real dock, from source, in the Lit, React and Vue fronts.
//   npx vite --config docs/prd/spikes/issue-498/vite.config.mts
// Then http://127.0.0.1:4798/?front=lit|react|vue&scene=<name> (scenes in harness.ts). Needs the generated fronts
// and styles: nx run-many -t compile-components codegen -p mintplayer-ui-core.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../../../node_modules/.vite/spikes-issue-498',
  server: { port: 4798, host: '127.0.0.1', strictPort: true },
  plugins: [react(), vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('mp-') } } })],
  resolve: { tsconfigPaths: true },
});

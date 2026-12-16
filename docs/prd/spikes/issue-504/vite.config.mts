// The #504 S3 harness: the real dock, from source, in the Lit, React and Vue fronts (the #498 fronts).
//   npx vite --config docs/prd/spikes/issue-504/vite.config.mts
// Then http://127.0.0.1:4799/?front=lit|react|vue[&echo=1]. Needs the generated fronts and styles:
// nx run-many -t compile-components codegen -p mintplayer-ui-core.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: '../../../../node_modules/.vite/spikes-issue-504',
  server: { port: 4799, host: '127.0.0.1', strictPort: true, fs: { allow: ['../../../..'] } },
  plugins: [react(), vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('mp-') } } })],
  resolve: { tsconfigPaths: true },
});

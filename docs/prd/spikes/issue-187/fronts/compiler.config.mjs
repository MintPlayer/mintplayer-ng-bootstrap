import { defineConfig } from '../../../../../libs/mintplayer-component-compiler/src/index.mjs';

const here = 'docs/prd/spikes/issue-187/fronts';
const out = (front) => (entry) => `${here}/gen/${front}/${entry}/src/generated`;
export default defineConfig({
  root: `${here}/core`,
  package: '@spike/core',
  fronts: {
    angular: { outDir: out('angular'), runtime: '@mintplayer/ng-bootstrap/machine' },
    react: { outDir: out('react'), runtime: { file: 'libs/mintplayer-react-bootstrap/machine/src/index' } },
    vue: { outDir: out('vue'), runtime: { file: 'libs/mintplayer-vue-bootstrap/machine/src/index' } },
    lit: { outDir: out('lit'), runtime: '@mintplayer/web-components/machine' },
  },
});

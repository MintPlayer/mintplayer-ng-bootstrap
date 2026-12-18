// The #511 spike harness: the real dock, from source, in the Lit, React and Vue fronts (the #498 fronts).
//   FIX=none|retry|strip|release|order|push npx vite --config docs/prd/spikes/issue-511/vite.config.mts
// Then http://127.0.0.1:4801/?front=lit|react|vue&scene=<name>[&echo=1] (scenes in harness.ts). `FIX` patches a
// candidate fix into the cores as they are served, so the sources stay as they are. Needs the generated fronts and
// styles: nx run-many -t compile-components codegen -p mintplayer-ui-core.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';

type Patch = { file: RegExp; from: string; to: string };
const FIXES: Record<string, Patch[]> = {
  none: [],
  // The issue's fix 1: a sized pane with an inline size is not rendered yet; measure it a frame later.
  retry: [
    {
      file: /dock\.core\.ts$/,
      from: "const unrendered = sized.some((s, i) => s && !paneEls[i]?.hasAttribute('data-size'));",
      to: "const unrendered = sized.some((s, i) => s && (!paneEls[i]?.hasAttribute('data-size') || !!paneEls[i]?.style.flex || !!paneEls[i]?.style.width || !!paneEls[i]?.style.height));",
    },
  ],
  // The issue's fix 2: the dock takes the inline size off before it measures.
  strip: [
    {
      file: /dock\.core\.ts$/,
      from: 'const extent = splitter.getBoundingClientRect()[axis]',
      to: "if (!unrendered) paneEls.forEach((el, i) => sized[i] && ['flex', 'width', 'height'].forEach((name) => el?.style.removeProperty(name)));\n      const extent = splitter.getBoundingClientRect()[axis]",
    },
  ],
  // A third: the splitter, which wrote the size, takes it off as soon as it sees the pane is locked (its
  // MutationObserver runs before the next frame, and before paint).
  release: [
    {
      file: /splitter\.core\.ts$/,
      from: 'if (mine.length > initial.length) schedule();',
      to: "if (mine.length > initial.length) {\n              panes().filter((pane) => pane.hasAttribute('data-size')).forEach((pane) => ['flex', 'width', 'height'].forEach((name) => pane.style.removeProperty(name)));\n              schedule();\n            }",
    },
  ],
};

// `release`, and a split waits for its fit while a split around it is still being fitted: the outer fit gives the width
// the inner one is measured in.
FIXES['order'] = [
  ...FIXES['release'],
  {
    file: /dock\.core\.ts$/,
    from: 'if (fresh.length === 0) return;',
    to: `if (fresh.length === 0) return;
      const outerFitting = (el: HTMLElement | null | undefined): boolean => {
        const outer = el?.parentElement?.closest<HTMLElement>('.dock-split');
        if (!outer) return false;
        const at = parsePath(outer.dataset['path']);
        const around = at ? resolveSplitNode(at, work.root, work.floating) : null;
        return !!around?.children.some((child) => child.kind === 'stack' && child.panes.some((pane) => fitting.includes(pane))) || outerFitting(outer);
      };
      if (outerFitting(split)) return;`,
  },
];

// `release`, and both halves read the DOM too. Weights are pushed only into a split that no longer shows a locked panel:
// until then the splitter would skip that panel, and the dock would count the weights as pushed. And a split waits for
// its fit until every split around it has been given its weights, which says more than `order`: the outer fit is done AND on screen.
FIXES['push'] = [
  ...FIXES['release'],
  {
    file: /dock\.core\.ts$/,
    from: 'panelsOf(splitter).length !== node.children.length) {',
    to: `panelsOf(splitter).length !== node.children.length || panelsOf(splitter).some((panel) => panel.querySelector(':scope > .splitter-pane')?.hasAttribute('data-size'))) {`,
  },
  {
    file: /dock\.core\.ts$/,
    from: 'if (fresh.length === 0) return;',
    to: `if (fresh.length === 0) return;
      const settled = (el: HTMLElement): boolean => {
        const outer = el.parentElement?.closest<HTMLElement>('.dock-split');
        if (!outer || !root.contains(outer)) return true;
        const at = parsePath(outer.dataset['path']);
        const around = at ? resolveSplitNode(at, work.root, work.floating) : null;
        const its = splitterOf(outer);
        return !!around && !!its && pushed.get(its) === pushKey(around) && settled(outer);
      };
      if (!settled(split)) return;`,
  },
];

const patches = FIXES[process.env['FIX'] ?? 'none'];
const fix: Plugin = {
  name: 'spike-511-fix',
  enforce: 'pre',
  transform(code, id) {
    const mine = patches.filter((patch) => patch.file.test(id.split('?')[0]));
    if (mine.length === 0) return undefined;
    return mine.reduce((text, { from, to }) => {
      if (!text.includes(from)) throw new Error(`#511 spike: the patched line is gone from ${id}`);
      return text.replace(from, () => to);
    }, code);
  },
};

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: `../../../../node_modules/.vite/spikes-issue-511-${process.env['FIX'] ?? 'none'}`,
  server: { port: Number(process.env['PORT'] ?? 4801), host: '127.0.0.1', strictPort: true, fs: { allow: ['../../../..'] } },
  plugins: [fix, react(), vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('mp-') } } })],
  resolve: { tsconfigPaths: true },
});

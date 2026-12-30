// S1: the compiler fix, tried on the generated files. In the compiler it belongs in emit-lit.mjs (a partial used inside
// an <svg> starts with `svg: true`) and emit-angular.mjs (its root elements get Angular's `svg:` prefix).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const edit = (file, change) => {
  const path = join(import.meta.dirname, 'gen', file);
  writeFileSync(path, change(readFileSync(path, 'utf8')));
};
edit('lit/flow-svg/src/generated/flow-line.view.generated.ts', (text) => text.replaceAll('html`', 'svg`').replace('import { html,', 'import { svg,'));
edit('angular/flow-svg/src/generated/flow-svg.view.generated.html', (text) => text.replace('<g ', '<svg:g ').replace('</g>', '</svg:g>'));

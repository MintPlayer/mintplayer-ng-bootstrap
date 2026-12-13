// Which markup for a close button on a tab does axe accept? Pure ARIA rules, so jsdom is enough.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const tab = (n, sel, inner = '') =>
  `<button type="button" role="tab" id="t${n}" aria-selected="${sel}" aria-controls="p" tabindex="${sel ? 0 : -1}">Doc ${n}${inner}</button>`;
const x = (n, sel) => `<button type="button" aria-label="Close Doc ${n}" tabindex="${sel ? 0 : -1}">×</button>`;
const panel = `<div role="tabpanel" id="p" aria-labelledby="t1">content</div>`;

const variants = {
  'today: no close button': `<div role="tablist" aria-label="Documents">${tab(1, true)}${tab(2, false)}</div>${panel}`,
  'A: sibling button in the tablist': `<div role="tablist" aria-label="Documents">${tab(1, true)}${x(1, true)}${tab(2, false)}${x(2, false)}</div>${panel}`,
  'B: presentational wrapper per tab': `<div role="tablist" aria-label="Documents"><div role="presentation">${tab(1, true)}${x(1, true)}</div><div role="presentation">${tab(2, false)}${x(2, false)}</div></div>${panel}`,
  'C: aria-owns, the strip has no role': `<div class="strip"><div role="tablist" aria-label="Documents" aria-owns="t1 t2"></div>${tab(1, true)}${x(1, true)}${tab(2, false)}${x(2, false)}</div>${panel}`,
  'C2: as C, each tab and its × in a wrapper': `<div class="strip"><div role="tablist" aria-label="Documents" aria-owns="t1 t2"></div><div class="item">${tab(1, true)}${x(1, true)}</div><div class="item">${tab(2, false)}${x(2, false)}</div></div>${panel}`,
  'D: aria-hidden span inside the tab': `<div role="tablist" aria-label="Documents">${tab(1, true, '<span aria-hidden="true">×</span>')}${tab(2, false, '<span aria-hidden="true">×</span>')}</div>${panel}`,
  'E: div role=tab with a button inside': `<div role="tablist" aria-label="Documents"><div role="tab" id="t1" tabindex="0" aria-selected="true" aria-controls="p">Doc 1${x(1, true)}</div><div role="tab" id="t2" tabindex="-1" aria-selected="false" aria-controls="p">Doc 2${x(2, false)}</div></div>${panel}`,
  'F: aria-hidden sibling button, tabindex -1': `<div role="tablist" aria-label="Documents">${tab(1, true)}<button type="button" aria-hidden="true" tabindex="-1">×</button>${tab(2, false)}<button type="button" aria-hidden="true" tabindex="-1">×</button></div>${panel}`,
};

(async () => {
  for (const [name, html] of Object.entries(variants)) {
    const dom = new JSDOM(`<!doctype html><html lang="en"><head><title>t</title></head><body><main>${html}</main></body></html>`, {
      runScripts: 'outside-only',
      pretendToBeVisual: true,
    });
    dom.window.eval(axeSource);
    const result = await dom.window.axe.run(dom.window.document, { rules: { 'color-contrast': { enabled: false } } });
    const show = (list) => list.map((v) => `${v.id} (${v.impact}): ${v.nodes[0].any.concat(v.nodes[0].all, v.nodes[0].none).map((c) => c.message).join('; ')}`);
    console.log(`\n${name}`);
    console.log('  violations:', result.violations.length ? show(result.violations).join('\n              ') : 'none');
    if (result.incomplete.length) console.log('  incomplete:', show(result.incomplete).join('\n              '));
  }
})();

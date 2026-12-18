// Runs every front × scene of the #511 harness in Chromium, Firefox and WebKit.
//   (the harness running: FIX=<fix> npx vite --config docs/prd/spikes/issue-511/vite.config.mts)
//   node docs/prd/spikes/issue-511/probe.mjs [runs=3] [scenes=all] [engines=chromium,firefox,webkit] [port=4801] [fronts=lit,react,vue]
// A row: how many runs ended at the size the content asks for, then each distinct run. Within 2%: the control lands 1.2%
// over, since the dock does not count the 3px the panes slide under each side of a divider, and the splitter does.
// `166*{120px}` is a content-sized pane (`data-size`) of 166px that still carries the splitter's inline 120px.
// Last, the weights the dock stored, and what is shown when that differs.
import { chromium, firefox, webkit } from 'playwright';

const runs = Number(process.argv[2] ?? 3);
const all = 'control,narrower,wider,vertical,turned,fixed,last,count,nested,nested-control';
const scenes = (!process.argv[3] || process.argv[3] === 'all' ? all : process.argv[3]).split(',');
const engines = (process.argv[4] ?? 'chromium,firefox,webkit').split(',');
const port = process.argv[5] ?? '4801';
const fronts = (process.argv[6] ?? 'lit,react,vue').split(',');
const types = { chromium, firefox, webkit };

for (const name of engines) {
  const browser = await types[name].launch();
  for (const scene of scenes) {
    for (const front of fronts) {
      const results = [];
      for (let i = 0; i < runs; i += 1) {
        const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${port}/?front=${front}&scene=${scene}`);
        await page.waitForFunction(() => window.probe?.done, null, { timeout: 20000 }).catch(() => errors.push('timeout'));
        const probe = await page.evaluate(() => window.probe);
        results.push({ ok: Math.abs((probe?.final ?? 0) - (probe?.natural ?? -9)) <= Math.max(1, 0.02 * (probe?.natural ?? 0)), text: `${probe?.final} for ${probe?.natural} | ${probe?.frames?.join(' > ')} | stored ${probe?.reported}${probe?.reported === probe?.screen ? '' : ` SHOWN ${probe?.screen}`}${errors.length ? ` | ERR ${errors.join('; ')}` : ''}` });
        await page.close();
      }
      const shapes = [...new Set(results.map((r) => r.text))];
      console.log(`${name.padEnd(8)} ${scene.padEnd(14)} ${front.padEnd(5)} ${results.filter((r) => r.ok).length}/${runs}  ${shapes.join('\n' + ' '.repeat(30))}`);
    }
  }
  await browser.close();
}

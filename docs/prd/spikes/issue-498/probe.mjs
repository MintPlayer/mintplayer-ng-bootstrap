// Runs every front × scene of the #498 harness in Chromium, Firefox and WebKit, several times each.
//   (the harness running: npx vite --config docs/prd/spikes/issue-498/vite.config.mts)
//   node docs/prd/spikes/issue-498/probe.mjs [runs=5] [fronts=lit,react,vue] [scenes=initial,late,...]
import { chromium, firefox, webkit } from 'playwright';

const runs = Number(process.argv[2] ?? 5);
const fronts = (process.argv[3] ?? 'lit,react,vue').split(',');
const scenes = (process.argv[4] ?? 'initial,late,late-frame,late-echo,helper,weights').split(',');

for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  const browser = await type.launch();
  for (const front of fronts) {
    for (const scene of scenes) {
      const results = [];
      for (let i = 0; i < runs; i += 1) {
        const page = await browser.newPage({ viewport: { width: 420, height: 700 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:4798/?front=${front}&scene=${scene}`);
        await page.waitForFunction(() => window.probe?.done, null, { timeout: 8000 }).catch(() => errors.push('timeout'));
        const probe = await page.evaluate(() => window.probe);
        results.push({ sized: probe?.sized, heights: probe?.heights?.join('/'), reported: JSON.stringify(probe?.reported?.at(-1)), errors: errors.join('; ') });
        await page.close();
      }
      const fitted = results.filter((r) => r.sized).length;
      const shapes = [...new Set(results.map((r) => `${r.heights} last-reported ${r.reported}${r.errors ? ` ERR ${r.errors}` : ''}`))];
      console.log(`${name.padEnd(8)} ${front.padEnd(5)} ${scene.padEnd(10)} fitted ${fitted}/${runs}  ${shapes.join(' | ')}`);
    }
  }
  await browser.close();
}

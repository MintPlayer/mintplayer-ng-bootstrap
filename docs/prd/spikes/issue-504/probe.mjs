// Runs the #504 S3 harness in every front, with and without an echo, in Chromium, Firefox and WebKit.
//   (the harness running: npx vite --config docs/prd/spikes/issue-504/vite.config.mts)
//   node docs/prd/spikes/issue-504/probe.mjs [runs=3] [scene=nest|flat]
import { chromium, firefox, webkit } from 'playwright';

const runs = Number(process.argv[2] ?? 3);
const scene = process.argv[3] ?? 'nest';
for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  const browser = await type.launch();
  for (const front of ['lit', 'react', 'vue']) {
    for (const echo of ['0', '1']) {
      const results = new Set();
      for (let i = 0; i < runs; i += 1) {
        const page = await browser.newPage({ viewport: { width: 420, height: 700 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:4799/?front=${front}&echo=${echo}&scene=${scene}`);
        await page.waitForFunction(() => window.probe?.done, null, { timeout: 15000 }).catch(() => errors.push('timeout'));
        const probe = await page.evaluate(() => window.probe);
        results.add(
          `heights ${probe?.frames?.join(' > ')} | splits ${probe?.splits?.join(' > ')} | reseated ${probe?.reseated?.length ?? '?'} | last reported ${probe?.reported?.at(-1)}${errors.length ? ` | ERR ${errors.join('; ')}` : ''}`,
        );
        await page.close();
      }
      console.log(`${name.padEnd(8)} ${front.padEnd(5)} echo=${echo}  ${[...results].join('\n' + ' '.repeat(23))}`);
    }
  }
  await browser.close();
}

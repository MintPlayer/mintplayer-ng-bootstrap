// #512 S6 (moved.ts), and what a press in a dropdown does to the filter panel it was opened from (S7).
//   node docs/prd/spikes/issue-512/probe-moved.mjs [engines=chromium,firefox,webkit]
import { chromium, firefox, webkit } from 'playwright';

const types = { chromium, firefox, webkit };
for (const name of (process.argv[2] ?? 'chromium,firefox,webkit').split(',')) {
  const browser = await types[name].launch();
  const visit = async (url, work) => {
    const page = await browser.newPage({ viewport: { width: 900, height: 620 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let result;
    try {
      await page.goto(url);
      await page.waitForFunction(() => window.loaded, null, { timeout: 30000 });
      result = JSON.stringify(await work(page));
    } catch (error) {
      result = `FAILED ${error.message.split('\n')[0]}`;
    }
    console.log(`${name.padEnd(8)} ${url.split('/').pop().padEnd(28)} ${result}${errors.length ? `  ERR ${errors.join('; ').slice(0, 160)}` : ''}`);
    await page.close();
  };
  for (const front of ['lit', 'react', 'vue'])
    for (const step of ['moved', 'elsewhere'])
      await visit(`http://127.0.0.1:4811/moved.html?front=${front}`, async (page) => ({ step, ...(await page.evaluate((s) => window.run(s), step)) }));
  await visit('http://127.0.0.1:4812/popups.html?scene=filter', async (page) => {
    await page.evaluate(() => window.spike.run());
    await page.locator('[data-mp-overlay] .dropdown-item button').first().click();
    return { filterPanelOpenAfterPick: await page.evaluate(() => !!document.querySelector('[data-dt-filter-panel]:popover-open')) };
  });
  await browser.close();
}

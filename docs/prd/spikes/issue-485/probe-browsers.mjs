// Runs a probe in the three engines the demos' e2e suites use, headless, with the workspace's own Playwright.
//   node docs/prd/spikes/issue-485/harness.mjs            (in another shell)
//   node docs/prd/spikes/issue-485/probe-browsers.mjs probe-titles.js [chromium firefox webkit]
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as playwright from '@playwright/test';

const [file, ...names] = process.argv.slice(2);
const source = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), file), 'utf8');
const probe = (0, eval)(`(${source}\n)`);
for (const name of names.length ? names : ['chromium', 'firefox', 'webkit']) {
  const browser = await playwright[name].launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    page.setDefaultTimeout(10_000);
    console.log(`== ${name}\n${await probe(page)}`);
  } catch (error) {
    console.log(`== ${name}\nFAILED: ${error.message}`);
  } finally {
    await browser.close();
  }
}

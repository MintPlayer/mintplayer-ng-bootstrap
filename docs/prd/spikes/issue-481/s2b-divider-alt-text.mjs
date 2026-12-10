// Spike S2b (#481): can the breadcrumb's "›" divider be kept from assistive technology with CSS alternative
// text (`content: "›" / ""`)? Run with the S2 prototype compiled into the ng demo (port 4200).
//   node docs/prd/spikes/issue-481/s2b-divider-alt-text.mjs
import { chromium, firefox, webkit } from 'playwright';

const results = {};
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('http://localhost:4200/enterprise/file-manager');
  const fm = page.getByRole('region', { name: 'Drawing library' });
  await fm.and(page.locator('[data-mp-hydrated]')).waitFor();
  await fm.locator('tr[data-row-key="projects"]').getByRole('gridcell').last().dblclick();
  await fm.locator('tr[data-row-key="gent"]').waitFor();
  const nav = fm.getByRole('navigation', { name: 'Breadcrumb' });
  const read = async () => ({
    content: await fm.locator('.breadcrumb-item').nth(1).evaluate((li) => getComputedStyle(li, '::before').content),
    snapshot: (await nav.ariaSnapshot()).replace(/\n/g, ' | '),
  });
  const out = { plain: await read() };
  // The alternative text has to be set where the file manager sets the divider: on the bar itself.
  await fm.locator('.breadcrumb-bar').evaluate((bar) => bar.style.setProperty('--bs-breadcrumb-divider', '"›" / ""'));
  out.altText = await read();
  if (name === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const texts = async () =>
      (await cdp.send('Accessibility.getFullAXTree')).nodes.filter((n) => n.role?.value === 'StaticText' && n.name?.value === '›').length;
    out.altText.chromiumAxDividers = await texts();
    await fm.locator('.breadcrumb-bar').evaluate((bar) => bar.style.removeProperty('--bs-breadcrumb-divider'));
    out.plain.chromiumAxDividers = await texts();
  }
  results[name] = out;
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));

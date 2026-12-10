// Spike S2 (#481): the file manager's breadcrumb, measured in the three demos and three engines.
// Throwaway. Run it once against master (the "/ ›" reproduction) and once with the S2 prototype (the file
// manager composing mp-breadcrumb, --bs-breadcrumb-divider: '›') compiled into the running dev servers.
//   node docs/prd/spikes/issue-481/s2-breadcrumb.mjs [engine]
import { chromium, firefox, webkit } from 'playwright';

const DEMOS = { ng: 'http://localhost:4200', react: 'http://localhost:4000', vue: 'http://localhost:4100' };
const ENGINES = { chromium, firefox, webkit };
const only = process.argv[2];
const SHOTS = process.env.S2_SHOTS;

async function open(page, base, width = 1280) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${base}/enterprise/file-manager`);
  const fm = page.getByRole('region', { name: 'Drawing library' });
  await fm.scrollIntoViewIfNeeded();
  await fm.and(page.locator('[data-mp-hydrated]')).waitFor({ timeout: 30_000 });
  return fm;
}

const crumbsOf = (fm) =>
  fm.evaluate((host) => {
    const items = [...host.querySelectorAll('.breadcrumb-item')];
    return items.map((li) => {
      const before = getComputedStyle(li, '::before');
      return {
        text: li.textContent.replace(/\s+/g, ' ').trim(),
        before: before.content,
        separatorSpans: li.querySelectorAll('.breadcrumb-separator').length,
        ariaCurrentOn: [li, ...li.querySelectorAll('*')].filter((e) => e.hasAttribute('aria-current')).map((e) => e.tagName.toLowerCase()),
      };
    });
  });

async function measure(page, base, engineName, demo) {
  const out = {};
  let fm = await open(page, base);
  out.composed = (await fm.locator('ol.breadcrumb').count()) > 0;
  // Two levels deep: Projects, then Gent.
  await fm.locator('tr[data-row-key="projects"]').getByRole('gridcell').last().dblclick();
  await fm.locator('tr[data-row-key="gent"]').getByRole('gridcell').last().dblclick();
  await fm.locator('tr[data-row-key="gent-centrum"]').waitFor();
  out.crumbs = await crumbsOf(fm);
  out.navName = await fm.getByRole('navigation').first().getAttribute('aria-label');
  out.foldersButtonInsideNav = await fm.locator('nav [data-fm-folders]').count();
  out.navTree = (await fm.getByRole('navigation').first().ariaSnapshot()).split('\n').slice(0, 8).join(' | ');
  if (engineName === 'chromium') {
    // What Chromium exposes to assistive technology inside the nav: the text nodes of its accessibility tree.
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    out.axTextsWithSeparator = nodes
      .filter((n) => ['StaticText', 'text'].includes(n.role?.value) && /[›/]/.test(n.name?.value ?? ''))
      .map((n) => JSON.stringify(n.name.value));
    // The alternative-text form: is it valid here, and does it silence the divider?
    await fm.evaluate((host) => host.style.setProperty('--bs-breadcrumb-divider', '"›" / ""'));
    const { nodes: after } = await cdp.send('Accessibility.getFullAXTree');
    out.axTextsWithAltText = after
      .filter((n) => ['StaticText', 'text'].includes(n.role?.value) && /[›/]/.test(n.name?.value ?? ''))
      .map((n) => JSON.stringify(n.name.value));
    await fm.evaluate((host) => host.style.removeProperty('--bs-breadcrumb-divider'));
  }
  await fm.evaluate((host) => host.style.setProperty('--bs-breadcrumb-divider', '"›" / ""'));
  out.altTextContent = await fm.locator('.breadcrumb-item').nth(1).evaluate((li) => getComputedStyle(li, '::before').content);
  out.altTextAriaSnapshot = (await fm.getByRole('navigation').first().ariaSnapshot()).split('\n').slice(0, 6).join(' | ');
  await fm.evaluate((host) => host.style.removeProperty('--bs-breadcrumb-divider'));

  // A crumb click keeps focus (the crumb stays rendered).
  await fm.getByRole('button', { name: 'Projects', exact: true }).click();
  await fm.locator('tr[data-row-key="gent"]').waitFor();
  out.focusAfterCrumbClick = await page.evaluate(() => {
    const a = document.activeElement;
    return a === document.body ? 'BODY' : `${a.tagName.toLowerCase()}.${a.className.split(' ')[0]} "${a.textContent.trim()}"`;
  });

  // RTL: the divider's direction, by screenshot.
  if (SHOTS) {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await fm.locator('.breadcrumb-bar').screenshot({ path: `${SHOTS}/s2-rtl-${engineName}-${demo}.png` });
    await page.evaluate(() => (document.documentElement.dir = 'ltr'));
    await fm.locator('.breadcrumb-bar').screenshot({ path: `${SHOTS}/s2-ltr-${engineName}-${demo}.png` });
  }

  // Narrow: the Folders button still opens the drawer, and choosing a folder closes it.
  fm = await open(page, base, 390);
  const folders = fm.locator('[data-fm-folders]');
  out.narrowFoldersVisible = await folders.isVisible();
  if (out.narrowFoldersVisible) {
    await folders.click();
    await page.waitForTimeout(200);
    out.narrowDrawerOpen = await fm.locator('.tree-pane').evaluate((p) => p.matches(':popover-open'));
    await fm.getByRole('treeitem', { name: 'Imports' }).click();
    await page.waitForTimeout(300);
    out.narrowAfterChoose = {
      drawerOpen: await fm.locator('.tree-pane').evaluate((p) => p.matches(':popover-open')),
      current: (await crumbsOf(fm)).map((c) => c.text).join(' / '),
    };
  }
  return out;
}

const results = {};
for (const [engineName, engine] of Object.entries(ENGINES)) {
  if (only && only !== engineName) continue;
  const browser = await engine.launch();
  for (const [demo, base] of Object.entries(DEMOS)) {
    const page = await browser.newPage();
    try {
      results[`${engineName}/${demo}`] = await measure(page, base, engineName, demo);
    } catch (e) {
      results[`${engineName}/${demo}`] = { error: String(e.message).split('\n')[0] };
    }
    await page.close();
  }
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));

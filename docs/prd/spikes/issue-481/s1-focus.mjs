// Spike S1 (#481): focus after opening a folder, in the three demos and three engines.
// Throwaway measurement script. Needs the demos running (ng 4200, React 4000, Vue 4100).
//   node docs/prd/spikes/issue-481/s1-focus.mjs > s1.json
// It reads the Drawing library section of /enterprise/file-manager. "fix" scenarios emulate PRD D1 inside the
// page (focus the new folder's first entry, or the content pane when it is empty), without changing the core.
import { chromium, firefox, webkit } from 'playwright';

const DEMOS = { ng: 'http://localhost:4200', react: 'http://localhost:4000', vue: 'http://localhost:4100' };
const ENGINES = { chromium, firefox, webkit };
const only = process.argv[2];

async function open(page, base) {
  await page.goto(`${base}/enterprise/file-manager`);
  const fm = page.getByRole('region', { name: 'Drawing library' });
  await fm.scrollIntoViewIfNeeded();
  await fm.and(page.locator('[data-mp-hydrated]')).waitFor({ timeout: 30_000 });
  return fm;
}

const active = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return 'BODY';
    const key = a.getAttribute('data-row-key') ?? a.getAttribute('data-node-id') ?? a.getAttribute('data-fm-navigate');
    return `${a.tagName.toLowerCase()}.${(a.getAttribute('class') ?? '').split(' ')[0]}${key !== null ? `[${key}]` : ''}`;
  });

/** Records, from the opening event on, when the new folder's entries exist and the old ones are gone. */
const record = (page, eventName, selector, oldKey, newKey) =>
  page.evaluate(
    ({ eventName, selector, oldKey, newKey }) => {
      const host = [...document.querySelectorAll('[aria-label="Drawing library"]')].pop();
      window.__rec = [];
      const snap = (label) => {
        const keys = [...host.querySelectorAll(selector)].map((e) => e.getAttribute('data-row-key') ?? e.getAttribute('data-node-id'));
        window.__rec.push({ label, old: keys.includes(oldKey), neu: keys.includes(newKey) });
      };
      window.addEventListener(
        eventName,
        () => {
          snap('sync');
          queueMicrotask(() => snap('microtask'));
          setTimeout(() => snap('task'), 0);
          let f = 0;
          const tick = () => {
            f++;
            snap(`frame ${f}`);
            if (f < 10) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
        { once: true },
      );
    },
    { eventName, selector, oldKey, newKey },
  );

/** The first record where the new entries are there and the old ones gone. */
const firstReady = (rec) => rec.find((r) => r.neu && !r.old)?.label ?? 'never';
const oldAtSync = (rec) => rec.find((r) => r.label === 'microtask')?.old;

/** Emulates D1: after an open from the content, focus the first entry once the old entries are gone, or the pane. */
const emulateFix = (page, folderName) =>
  page.evaluate((folderName) => {
    const host = [...document.querySelectorAll('[aria-label="Drawing library"]')].pop();
    const entries = () => [...host.querySelectorAll('tr[data-row-key], .icon-card[data-node-id]')];
    const open = (ev) => {
      if (ev.type === 'keydown' && ev.key !== 'Enter') return;
      if (!host.querySelector('[data-fm-content]').contains(ev.target)) return;
      const before = new Set(entries().map((e) => e.getAttribute('data-row-key') ?? e.getAttribute('data-node-id')));
      let frames = 0;
      const look = () => {
        frames++;
        const now = entries();
        if (now.some((e) => before.has(e.getAttribute('data-row-key') ?? e.getAttribute('data-node-id')))) {
          if (frames < 30) requestAnimationFrame(look);
          return;
        }
        if (now.length) now[0].focus();
        else {
          const pane = host.querySelector('[data-fm-content]');
          pane.setAttribute('tabindex', '-1');
          pane.setAttribute('role', 'region');
          pane.setAttribute('aria-label', folderName);
          pane.focus();
        }
        window.__fx = frames;
      };
      requestAnimationFrame(look);
    };
    window.addEventListener('keydown', open, true);
    window.addEventListener('dblclick', open, true);
  }, folderName);

async function scenarios(page, base) {
  const out = {};
  const row = (fm, id) => fm.locator(`tr[data-row-key="${id}"]`);
  const nameOf = (fm, id) => row(fm, id).locator('.row-name');

  // A. list, Enter on a folder.
  let fm = await open(page, base);
  await nameOf(fm, 'projects').click();
  out.listEnterBefore = await active(page);
  await record(page, 'keydown', 'tr[data-row-key]', 'antwerpen', 'gent');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  let rec = await page.evaluate(() => window.__rec);
  out.listEnter = { after: await active(page), newRowsAt: firstReady(rec), oldRowsAtMicrotask: oldAtSync(rec) };
  out.crumbsBefore = await fm.locator('.breadcrumb-item').evaluateAll((items) =>
    items.map((c) => ({ text: c.textContent.trim(), before: getComputedStyle(c, '::before').content })),
  );

  // B. list, double click on a folder.
  fm = await open(page, base);
  await record(page, 'dblclick', 'tr[data-row-key]', 'antwerpen', 'gent');
  await row(fm, 'projects').getByRole('gridcell').last().dblclick();
  await page.waitForTimeout(400);
  rec = await page.evaluate(() => window.__rec);
  out.listDblclick = { after: await active(page), newRowsAt: firstReady(rec) };

  // C. icons, Enter on a folder card; D. icons, double click.
  for (const how of ['Enter', 'dblclick']) {
    fm = await open(page, base);
    await fm.getByRole('button', { name: 'Icons view' }).click();
    const card = fm.locator('.icon-card[data-node-id="projects"]');
    await card.waitFor();
    await record(page, how === 'Enter' ? 'keydown' : 'dblclick', '.icon-card[data-node-id]', 'antwerpen', 'gent');
    if (how === 'Enter') {
      await card.focus();
      await page.keyboard.press('Enter');
    } else await card.dblclick();
    await page.waitForTimeout(400);
    rec = await page.evaluate(() => window.__rec);
    out[`icons${how === 'Enter' ? 'Enter' : 'Dblclick'}`] = { after: await active(page), newCardsAt: firstReady(rec) };
  }

  // E. paths the issue did not check: a crumb, the tree.
  fm = await open(page, base);
  await nameOf(fm, 'projects').click();
  await page.keyboard.press('Enter');
  await row(fm, 'gent').waitFor();
  await fm.locator('[data-fm-navigate=""]').click();
  await row(fm, 'antwerpen').waitFor();
  out.crumbHome = await active(page);
  await fm.getByRole('treeitem', { name: 'Imports' }).click();
  await page.waitForTimeout(300);
  out.treeImports = await active(page);

  // F. the issue's scenario, today and with D1 emulated: cut a drawing, Enter on the empty Imports, Ctrl+V.
  for (const fix of [false, true]) {
    fm = await open(page, base);
    if (fix) await emulateFix(page, 'Imports');
    await nameOf(fm, 'antwerpen').click();
    await page.keyboard.press('Control+x');
    await nameOf(fm, 'imports').click();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const focused = await active(page);
    const paneTree = fix ? await fm.locator('[data-fm-content]').ariaSnapshot().catch((e) => `ERR ${e.message}`) : null;
    await page.keyboard.press('Control+v');
    await page.waitForTimeout(400);
    const rows = await fm.locator('tr[data-row-key]').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-row-key')));
    await page.keyboard.press('Tab');
    out[fix ? 'pasteIntoEmptyWithFix' : 'pasteIntoEmptyToday'] = {
      focused,
      pastedRows: rows,
      tabGoesTo: await active(page),
      fixFrames: fix ? await page.evaluate(() => window.__fx ?? null) : undefined,
      paneTree: paneTree?.split('\n').slice(0, 3).join(' | '),
    };
  }

  // G. a non-empty folder with D1 emulated: Enter on Projects, then F2 renames the focused first row.
  fm = await open(page, base);
  await emulateFix(page, 'Projects');
  await nameOf(fm, 'projects').click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const focusedRow = await active(page);
  // F2 needs exactly one selected node: Space selects the focused row.
  await page.keyboard.press('Space');
  await page.keyboard.press('F2');
  await page.waitForTimeout(200);
  out.openWithFix = {
    focused: focusedRow,
    fixFrames: await page.evaluate(() => window.__fx ?? null),
    renameEditorAfterF2: await fm.locator('.rename-input').count(),
  };
  return out;
}

const results = {};
for (const [engineName, engine] of Object.entries(ENGINES)) {
  if (only && only !== engineName) continue;
  const browser = await engine.launch();
  for (const [demo, base] of Object.entries(DEMOS)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      results[`${engineName}/${demo}`] = await scenarios(page, base);
    } catch (e) {
      results[`${engineName}/${demo}`] = { error: String(e.message).split('\n')[0] };
    }
    await page.close();
  }
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));

import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #483 on the dock demo's CAD shell: the Standard toolbar is a button bar (D10), the "Show" buttons
 * call `showDockPane` (D8) and "Restore a stale layout" runs `reconcileDockLayout` (D9). The same file
 * runs in the ng, React and Vue demos; every assertion reads committed DOM.
 */

const cad = (page: Page) => page.getByRole('region', { name: 'Drawing workspace' });
const thumb = (page: Page, title: string) => cad(page).getByRole('button', { name: `Move toolbar: ${title}`, exact: true });
const show = (page: Page, title: string) => page.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: `Show ${title}`, exact: true });
const zIndex = (window: Locator) => window.evaluate((el) => Number(getComputedStyle(el).zIndex));

test.describe('dock: the button bar toolbar, showDockPane and reconcileDockLayout (#483)', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/enterprise/dock');
    // The thumbs render disabled on the server and enable once the core is live.
    await expect(thumb(page, 'Standard')).toBeEnabled({ timeout: 15_000 });
    await cad(page).scrollIntoViewIfNeeded();
  });

  test("a shrunk toolbar's More menu opens outside the toolbar, unclipped, and runs its commands", async ({ page }) => {
    const dock = cad(page);
    await dock.evaluate((el: HTMLElement) => {
      el.style.width = '320px';
    });
    const more = dock.getByRole('toolbar', { name: 'Standard commands' }).getByRole('button', { name: 'More', exact: true });
    await more.click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    // The menu sits in the body overlay: past the toolbar's bottom edge, and nothing covers it.
    const toolbar = (await dock.locator('.dock-toolbar[data-pane="standard"]').boundingBox())!;
    const box = (await menu.boundingBox())!;
    expect(box.y + box.height).toBeGreaterThan(toolbar.y + toolbar.height);
    const uncovered = await menu.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 40));
      return !!hit && el.contains(hit);
    });
    expect(uncovered).toBe(true);

    await menu.getByRole('menuitem', { name: 'Zoom to fit', exact: true }).click();
    await expect(page.getByTestId('last-command')).toHaveText('Last command: Zoom to fit');
    await expect(menu).toHaveCount(0);
  });

  test('Show reopens a closed palette, and raises a floating window above the others', async ({ page }) => {
    const dock = cad(page);
    await page.getByRole('group', { name: 'Windows' }).getByRole('button', { name: 'Draw', exact: true }).click();
    await expect(dock.getByRole('region', { name: 'Draw', exact: true })).toHaveCount(0);
    await show(page, 'Draw').click();
    await expect(dock.getByRole('region', { name: 'Draw', exact: true })).toBeVisible();

    // Float the status bar: the newest window is on top of Modify.
    await thumb(page, 'Status bar').focus();
    await page.keyboard.press('m');
    await page.keyboard.press('f');
    const toolbarWindow = dock.locator('.dock-floating[data-kind="toolbar"]');
    const modify = dock.getByRole('dialog', { name: 'Modify' });
    await expect(toolbarWindow).toHaveCount(1);
    expect(await zIndex(toolbarWindow)).toBeGreaterThan(await zIndex(modify));

    await show(page, 'Modify').click();
    await expect.poll(async () => (await zIndex(modify)) - (await zIndex(toolbarWindow))).toBeGreaterThan(0);
  });

  test('restoring a stale layout drops the panes the app no longer has and places the new one', async ({ page }) => {
    const dock = cad(page);
    await page.getByRole('button', { name: 'Restore a stale layout', exact: true }).click();
    const report = page.getByTestId('reconcile-report');
    await expect(report).toContainText('Dropped: layers');
    await expect(report).toContainText('Added: modify');
    // The stale layout had no Modify palette: the app's place() floats it.
    await expect(dock.getByRole('dialog', { name: 'Modify' })).toBeVisible();
    await expect(dock.getByRole('region', { name: 'Draw', exact: true })).toBeVisible();
  });
});

import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #507: maximise and restore, through the demo's two docks. The first dock gives Panel 3's stack a maximise button at
 * the end of its tabs; the CAD section gives Draw one in its caption, keeps Modify in a floating window and Properties
 * on the right strip.
 *
 * Every assertion reads committed DOM (boxes, `data-maximized`, `inert`, names, focus, the live region): Angular
 * outputs cannot be observed from an e2e.
 */

const basic = (page: Page) => page.locator('bs-dock-manager').first();
const cad = (page: Page) => page.getByRole('region', { name: 'Drawing workspace' });
const drawStack = (page: Page) => cad(page).locator('.dock-stack[data-active-pane="draw"]');
const modifyWindow = (page: Page) => cad(page).locator('.dock-floating').filter({ has: page.locator('[data-pane="modify"]') });
const canvas = (page: Page) => cad(page).getByRole('img', { name: 'Drawing canvas' });
type Recording = HTMLElement & { announced?: string[] };

/** Keep every text the dock's live region shows: it clears itself once spoken, so reading it later races it. */
async function recordAnnouncements(dock: Locator): Promise<void> {
  await dock.evaluate((host: Recording) => {
    const region = host.querySelector('[role="status"]')!;
    const announced: string[] = [];
    host.announced = announced;
    new MutationObserver(() => announced.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true });
  });
}
const announcement = (dock: Locator) => dock.evaluate((host: Recording) => (host.announced ?? []).join('\n'));

type Box = { left: number; top: number; width: number; height: number };
const boxOf = (locator: Locator): Promise<Box> =>
  locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
  });
/** The docked area's tree cell: the docked area less its strips, which a maximised stack fills (S1). */
const treeOf = (dock: Locator) => boxOf(dock.locator('.dock-docked > .dock-split'));

test.describe('bs-dock-manager — maximise and restore (#507)', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/enterprise/dock');
    await expect(cad(page).getByRole('button', { name: 'Maximize Draw' })).toBeEnabled({ timeout: 15_000 });
  });

  test("Draw's button maximises its stack over the drawing, and restores it", async ({ page }) => {
    await cad(page).scrollIntoViewIfNeeded();
    await recordAnnouncements(cad(page));
    const tree = await treeOf(cad(page));
    await cad(page).getByRole('button', { name: 'Maximize Draw' }).click();
    await expect(drawStack(page)).toHaveAttribute('data-maximized', 'true');
    expect(await boxOf(drawStack(page))).toEqual(tree);
    await expect(canvas(page)).toBeHidden();
    const restore = cad(page).getByRole('button', { name: 'Restore Draw' });
    await expect(restore).toBeFocused();
    await expect.poll(() => announcement(cad(page))).toContain('Draw maximized.');

    await restore.click();
    await expect(drawStack(page)).not.toHaveAttribute('data-maximized', /./);
    await expect(canvas(page)).toBeVisible();
    await expect.poll(() => announcement(cad(page))).toContain('Draw restored.');
  });

  test('the slide-out opens over a maximised palette, which stays maximised', async ({ page }) => {
    await cad(page).scrollIntoViewIfNeeded();
    await cad(page).getByRole('button', { name: 'Maximize Draw' }).click();
    await expect(drawStack(page)).toHaveAttribute('data-maximized', 'true');
    await cad(page).getByRole('toolbar', { name: 'Auto-hidden panes, right' }).getByRole('button', { name: 'Properties', exact: true }).click();
    await expect(cad(page).locator('.dock-slideout')).toBeVisible();
    await expect(drawStack(page)).toHaveAttribute('data-maximized', 'true');
  });

  test("a double-click on Modify's caption fills the docked area inside the trays, and a resize keeps it there", async ({ page }) => {
    await cad(page).scrollIntoViewIfNeeded();
    await modifyWindow(page).locator('.dock-floating__chrome').dblclick();
    await expect(modifyWindow(page)).toHaveAttribute('data-maximized', 'true');
    const docked = cad(page).locator('.dock-docked');
    expect(await boxOf(modifyWindow(page))).toEqual(await boxOf(docked));
    // It covers the drawing and the strips, which are inert; the toolbar trays stay outside it, and live.
    await expect(docked).toHaveAttribute('inert', '');
    const tray = cad(page).locator('.dock-tray').first();
    expect(await tray.evaluate((el) => !!el.closest('[inert]'))).toBe(false);
    expect((await boxOf(tray)).top + (await boxOf(tray)).height).toBeLessThanOrEqual((await boxOf(modifyWindow(page))).top);

    await page.setViewportSize({ width: 1000, height: 900 });
    await expect.poll(async () => JSON.stringify(await boxOf(modifyWindow(page)))).toBe(JSON.stringify(await boxOf(docked)));

    await modifyWindow(page).locator('.dock-floating__chrome').dblclick();
    await expect(modifyWindow(page)).not.toHaveAttribute('data-maximized', /./);
    await expect(docked).not.toHaveAttribute('inert', /.*/);
  });

  test("dragging a maximised window's caption restores it under the pointer", async ({ page }) => {
    await cad(page).scrollIntoViewIfNeeded();
    const chrome = modifyWindow(page).locator('.dock-floating__chrome');
    await chrome.dblclick();
    await expect(modifyWindow(page)).toHaveAttribute('data-maximized', 'true');
    const docked = await boxOf(cad(page).locator('.dock-docked'));
    const start = await boxOf(modifyWindow(page));
    const caption = (await chrome.boundingBox())!;
    const x = caption.x + caption.width * 0.25;
    const y = caption.y + caption.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 60, { steps: 6 });
    await page.mouse.up();
    await expect(modifyWindow(page)).not.toHaveAttribute('data-maximized', /./);
    const after = await boxOf(modifyWindow(page));
    expect(after.width).toBeLessThan(docked.width);
    // Under the pointer, at the same place across it and down it as the press held it.
    const across = (x - start.left) / start.width;
    expect(Math.abs((x + 40 - after.left) / after.width - across)).toBeLessThan(0.05);
    expect(Math.abs(y + 60 - after.top - (y - start.top))).toBeLessThanOrEqual(2);
  });

  test('showing a docked palette restores the window that covers it (Q9)', async ({ page }) => {
    await cad(page).scrollIntoViewIfNeeded();
    await modifyWindow(page).locator('.dock-floating__chrome').dblclick();
    await expect(cad(page).locator('.dock-docked')).toHaveAttribute('inert', '');
    await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Show Draw' }).click();
    await expect(modifyWindow(page)).not.toHaveAttribute('data-maximized', /./);
    await expect(cad(page).locator('.dock-docked')).not.toHaveAttribute('inert', /.*/);
  });

  test('Shift+Alt+Enter maximises where the focus is, and the pane menu restores it', async ({ page }) => {
    await cad(page).scrollIntoViewIfNeeded();
    const title = drawStack(page).locator('.dock-caption__title');
    await title.focus();
    await page.keyboard.press('Shift+Alt+Enter');
    await expect(drawStack(page)).toHaveAttribute('data-maximized', 'true');
    await expect(title).toBeFocused();

    await page.keyboard.press('Shift+F10');
    const menu = cad(page).getByRole('menu', { name: 'Draw' });
    await expect(menu).toBeVisible();
    const restore = menu.getByRole('menuitem', { name: 'Restore' });
    await expect(restore).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(drawStack(page)).not.toHaveAttribute('data-maximized', /./);
    await expect(title).toBeFocused();
  });

  test("Panel 3's stack has a button at the end of its tabs, and a double-click on a tab does the same", async ({ page }) => {
    await basic(page).scrollIntoViewIfNeeded();
    const button = basic(page).getByRole('button', { name: 'Maximize Panel 3' });
    await expect(button).toBeEnabled();
    expect(await button.evaluate((el) => !!el.closest('[role="tablist"]'))).toBe(false);
    const tree = await treeOf(basic(page));
    await button.click();
    const stack = basic(page).locator('.dock-stack[data-maximized="true"]');
    expect(await boxOf(stack)).toEqual(tree);
    await expect(basic(page).getByRole('button', { name: 'Restore Panel 3' })).toBeVisible();
    await basic(page).getByRole('button', { name: 'Restore Panel 3' }).click();
    await expect(stack).toHaveCount(0);

    await basic(page).locator('.dock-tab[data-pane="panel-1"]').dblclick();
    await expect(basic(page).locator('.dock-stack[data-maximized="true"] .dock-tab[data-pane="panel-1"]')).toHaveCount(1);
  });

  test('a right-click on a tab opens the pane menu; Escape closes it and gives the focus back', async ({ page }) => {
    await basic(page).scrollIntoViewIfNeeded();
    const tab = basic(page).locator('.dock-tab[data-pane="panel-2"]');
    await tab.click();
    await tab.click({ button: 'right' });
    const menu = basic(page).getByRole('menu', { name: 'Panel 2' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveText(['Maximize', 'Move', 'Float', 'Close']);
    await expect(menu.getByRole('menuitem', { name: 'Maximize' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(tab).toBeFocused();
  });
});

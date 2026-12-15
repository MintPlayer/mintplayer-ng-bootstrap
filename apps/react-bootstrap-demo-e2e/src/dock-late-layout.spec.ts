import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #498: a layout that arrives once the dock is on screen, as Mercator's phone layout does. The demo's
 * "A layout that arrives late" section gives the drawing alone, then, in an effect after that render, the
 * palettes as one stack below it through `showDockPane`, in a split without `sizes`. The dock fits that
 * stack to its content: before #498 the helper handed the split back weighted (an even 50/50, never
 * fitted), and React renders an effect's update in a later task, so the dock's frame, which ran first,
 * dropped the fit (spike S2: 0 of 4 in WebKit).
 */

const phone = (page: Page) => page.getByRole('region', { name: 'Phone workspace' });

/** The heights of the split's two panels, the drawing's first. */
async function panelHeights(dock: Locator): Promise<[number, number]> {
  const panels = dock.locator('.dock-split .splitter-pane');
  await expect(panels).toHaveCount(2);
  const [drawing, palettes] = [(await panels.nth(0).boundingBox())!, (await panels.nth(1).boundingBox())!];
  return [drawing.height, palettes.height];
}

/** The palettes' content: the caption and the tool row, as the stack measures it when it is content-sized. */
const paletteContent = (dock: Locator) =>
  dock.locator('.dock-split .splitter-pane').nth(1).evaluate((panel) => {
    const content = panel.querySelector('.cad-palette') as HTMLElement;
    const stack = panel.firstElementChild as HTMLElement;
    return stack.getBoundingClientRect().height - content.getBoundingClientRect().height + content.scrollHeight;
  });

test.describe('bs-dock-manager — a layout that arrives late (#498)', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/enterprise/dock');
    await expect(phone(page).locator('.dock-split')).toHaveCount(1, { timeout: 15_000 });
    await phone(page).scrollIntoViewIfNeeded();
  });

  test('fits the palettes below the drawing to their content, and keeps the fit as a weight', async ({ page }) => {
    const dock = phone(page);
    await expect(dock.locator('.splitter-pane[data-size]')).toHaveCount(0);
    // Draw and Modify share the stack: Draw is the front tab.
    await expect(dock.getByRole('tab', { name: 'Draw', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(dock.getByRole('group', { name: 'Draw tools' })).toBeVisible();
    const [drawing, palettes] = await panelHeights(dock);
    // Even weights would give each half; the fit gives the palettes what they hold and the drawing the rest.
    expect(palettes).toBeLessThan((drawing + palettes) * 0.4);
    expect(Math.abs(palettes - (await paletteContent(dock)))).toBeLessThan(4);
    // The fitted panel is a weight now: its divider moves.
    const divider = dock.locator('.dock-split .splitter-divider[tabindex="0"]');
    await divider.focus();
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await panelHeights(dock))[1]).toBeGreaterThan(palettes + 1);
  });

  test('fits them again when the layout arrives late once more', async ({ page }) => {
    const dock = phone(page);
    await expect(dock.locator('.splitter-pane[data-size]')).toHaveCount(0);
    const [, fitted] = await panelHeights(dock);
    await page.getByRole('group', { name: 'Phone layout' }).getByRole('button', { name: 'Arrange again' }).click();
    await expect(dock.locator('.dock-split')).toHaveCount(1);
    await expect(dock.locator('.splitter-pane[data-size]')).toHaveCount(0);
    await expect.poll(async () => Math.round((await panelHeights(dock))[1])).toBe(Math.round(fitted));
  });
});

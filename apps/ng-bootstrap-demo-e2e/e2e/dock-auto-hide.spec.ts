import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #494: auto-hidden tool windows, driven through the demo's CAD section. Draw is docked on the left with a pin
 * button in its caption; Properties starts auto-hidden on the right strip (share 0.22).
 *
 * Every assertion reads committed DOM (strips, `aria-expanded`, the slide-out, focus, the live region) rather than
 * Angular outputs, which an e2e cannot observe.
 */

const cad = (page: Page) => page.getByRole('region', { name: 'Drawing workspace' });
const strip = (page: Page, side: string) => cad(page).getByRole('toolbar', { name: `Auto-hidden panes, ${side}` });
const stripTab = (page: Page, side: string, title: string) => strip(page, side).getByRole('button', { name: title, exact: true });
const slideOut = (page: Page) => cad(page).locator('.dock-slideout');
/** A tool stack docked in the tree (not the slide-out, which is a region with the same name). */
const docked = (page: Page, title: string) => cad(page).locator('.dock-docked .dock-split').getByRole('region', { name: title, exact: true });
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

/** The slide-out, the docked area's tree cell (the docked area less its strips) and the strip beside it, measured. */
async function slideOutRects(page: Page, side: 'left' | 'right') {
  return await cad(page).evaluate((host, side) => {
    const rect = (selector: string) => host.querySelector<HTMLElement>(selector)!.getBoundingClientRect();
    const dockedArea = rect('.dock-docked');
    const stripRect = rect(`.dock-strip--${side}`);
    const slide = rect('.dock-slideout');
    const tree = side === 'right' ? { left: dockedArea.left, right: stripRect.left } : { left: stripRect.right, right: dockedArea.right };
    return { slideLeft: slide.left, slideRight: slide.right, slideWidth: slide.width, treeLeft: tree.left, treeRight: tree.right, treeWidth: tree.right - tree.left };
  }, side);
}

test.describe('bs-dock-manager — auto-hide (#494)', () => {
  test.describe.configure({ timeout: 60_000 });

  /* The strip tabs render disabled on the server and enable once the core is live. */
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/enterprise/dock');
    await expect(stripTab(page, 'right', 'Properties')).toBeEnabled({ timeout: 15_000 });
    await cad(page).scrollIntoViewIfNeeded();
    await recordAnnouncements(cad(page));
  });

  test('Properties slides out from its strip over the drawing, against its side, and back on Escape', async ({ page }) => {
    const tab = stripTab(page, 'right', 'Properties');
    await expect(tab).toHaveAttribute('aria-expanded', 'false');
    await expect(tab).not.toHaveAttribute('aria-controls', /./);
    await expect(slideOut(page)).toHaveCount(0);

    await tab.click();
    await expect(slideOut(page)).toBeVisible();
    await expect(slideOut(page)).toHaveAttribute('role', 'region');
    await expect(slideOut(page)).toBeFocused();
    await expect(tab).toHaveAttribute('aria-expanded', 'true');
    const id = await slideOut(page).getAttribute('id');
    await expect(tab).toHaveAttribute('aria-controls', id!);
    await expect(slideOut(page).getByText('Line weight')).toBeVisible();

    // Against the right strip, 22% of the tree cell wide (the layout's share).
    const rects = await slideOutRects(page, 'right');
    expect(Math.abs(rects.slideRight - rects.treeRight)).toBeLessThanOrEqual(1);
    expect(Math.abs(rects.slideWidth - rects.treeWidth * 0.22)).toBeLessThanOrEqual(2);
    // Above the drawing: the point at its middle is the slide-out's.
    const covered = await cad(page).evaluate((host) => {
      const slide = host.querySelector('.dock-slideout')!.getBoundingClientRect();
      return host.querySelector('.dock-slideout')!.contains(document.elementFromPoint(slide.left + slide.width / 2, slide.top + slide.height / 2));
    });
    expect(covered).toBe(true);

    await page.keyboard.press('Escape');
    await expect(slideOut(page)).toHaveCount(0);
    await expect(tab).toBeFocused();
    await expect(tab).toHaveAttribute('aria-expanded', 'false');
    // Still auto-hidden: the strip keeps its tab.
    await expect(tab).toBeVisible();
  });

  test('a press in the drawing slides it back, and the press still reaches the drawing', async ({ page }) => {
    await cad(page).locator('.cad-drawing').evaluate((drawing) => {
      const w = window as unknown as { pressed: string[] };
      w.pressed = [];
      for (const type of ['pointerdown', 'click']) drawing.addEventListener(type, () => w.pressed.push(type));
    });
    await stripTab(page, 'right', 'Properties').click();
    await expect(slideOut(page)).toBeVisible();

    const box = (await cad(page).locator('.cad-drawing').boundingBox())!;
    await page.mouse.click(box.x + box.width / 3, box.y + box.height / 2);
    await expect(slideOut(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { pressed: string[] }).pressed)).toEqual(['pointerdown', 'click']);
  });

  test('focus leaving slides it back; focus in an overlay opened from it does not, until it moves on', async ({ page }) => {
    await stripTab(page, 'right', 'Properties').click();
    await expect(slideOut(page)).toBeFocused();

    // A stand-in for a dropdown its content opened: a body host, as ui-core/overlay renders one.
    await page.evaluate(() => {
      const host = document.body.appendChild(document.createElement('div'));
      host.setAttribute('data-mp-overlay', 'stand-in');
      host.style.cssText = 'position: fixed; left: 8px; top: 8px; z-index: 2000';
      host.innerHTML = '<button type="button" id="overlay-item">Item</button>';
    });
    await page.locator('#overlay-item').click();
    await expect(page.locator('#overlay-item')).toBeFocused();
    await expect(slideOut(page)).toBeVisible();

    // From the overlay to the page: outside the dock already, and still it slides back.
    await page.getByRole('button', { name: 'Restore a stale layout' }).focus();
    await expect(slideOut(page)).toHaveCount(0);
    await page.evaluate(() => document.querySelector('[data-mp-overlay="stand-in"]')?.remove());

    // From the slide-out itself.
    await stripTab(page, 'right', 'Properties').click();
    await expect(slideOut(page)).toBeFocused();
    await page.getByRole('button', { name: 'Restore a stale layout' }).focus();
    await expect(slideOut(page)).toHaveCount(0);
  });

  test('Draw hides to the left strip by its pin button and pins back from the slide-out, by pointer', async ({ page }) => {
    const before = (await docked(page, 'Draw').boundingBox())!;
    await cad(page).getByRole('button', { name: 'Auto-hide Draw', exact: true }).click();
    await expect(docked(page, 'Draw')).toHaveCount(0);
    await expect(stripTab(page, 'left', 'Draw')).toBeVisible();
    // The drawing takes the room Draw had.
    const drawing = (await cad(page).locator('.cad-drawing').boundingBox())!;
    expect(drawing.x).toBeLessThan(before.x + before.width);

    await stripTab(page, 'left', 'Draw').click();
    await expect(slideOut(page)).toHaveAttribute('data-pane', 'draw');
    const rects = await slideOutRects(page, 'left');
    expect(Math.abs(rects.slideLeft - rects.treeLeft)).toBeLessThanOrEqual(1);
    // A palette in the slide-out lays out in a column, as beside the drawing.
    await expect(slideOut(page).locator('.cad-palette')).toHaveClass(/cad-palette--vertical/);

    await slideOut(page).getByRole('button', { name: 'Pin Draw', exact: true }).click();
    await expect(slideOut(page)).toHaveCount(0);
    await expect(docked(page, 'Draw')).toBeVisible();
    await expect(strip(page, 'left')).toHaveCount(0);
    const after = (await docked(page, 'Draw').boundingBox())!;
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    await expect.poll(() => announcement(cad(page))).toContain('Draw auto-hidden, left.');
    await expect.poll(() => announcement(cad(page))).toContain('Draw pinned.');
  });

  test('the same by keyboard: pin button, strip tab, slide-out, pin', async ({ page }) => {
    await cad(page).getByRole('button', { name: 'Auto-hide Draw', exact: true }).focus();
    await page.keyboard.press('Enter');
    const tab = stripTab(page, 'left', 'Draw');
    await expect(tab).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(slideOut(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(slideOut(page).getByRole('button', { name: 'Pin Draw', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(docked(page, 'Draw')).toBeVisible();
    await expect(cad(page).locator('.dock-docked .dock-caption__title', { hasText: 'Draw' })).toBeFocused();
  });

  test('Auto-hide palettes hides every palette beside the drawing, and only those', async ({ page }) => {
    // A floating palette has no pin button: it is docked first.
    await expect(cad(page).getByRole('button', { name: 'Auto-hide Modify', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Auto-hide palettes' }).click();
    await expect(stripTab(page, 'left', 'Draw')).toBeVisible();
    await expect(stripTab(page, 'right', 'Properties')).toBeVisible();
    await expect(cad(page).locator('.dock-strip__tab')).toHaveCount(2);
    // Modify floats on, and the drawing, a document, never hides.
    await expect(cad(page).getByRole('dialog', { name: 'Modify' })).toBeVisible();
    await expect(cad(page).locator('.cad-drawing')).toBeVisible();
    await expect(cad(page).locator('.dock-caption__pin')).toHaveCount(0);
  });

  test('Show Properties slides it out and leaves it on its strip', async ({ page }) => {
    await page.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: 'Show Properties', exact: true }).click();
    await expect(slideOut(page)).toHaveAttribute('data-pane', 'properties');
    await expect(slideOut(page)).toBeFocused();
    await expect(stripTab(page, 'right', 'Properties')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('group', { name: 'Windows' }).getByRole('button', { name: 'Properties', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('the slide-out resizes from its inner edge, by pointer and by keyboard, and keeps its size', async ({ page }) => {
    await stripTab(page, 'right', 'Properties').click();
    const resizer = slideOut(page).getByRole('separator', { name: 'Resize Properties' });
    await expect(resizer).toHaveAttribute('aria-valuenow', '22');
    const start = await slideOutRects(page, 'right');

    const grip = (await resizer.boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2 - 50, grip.y + grip.height / 2, { steps: 5 });
    await page.mouse.move(grip.x + grip.width / 2 - 100, grip.y + grip.height / 2, { steps: 5 });
    await page.mouse.up();
    const dragged = await slideOutRects(page, 'right');
    expect(Math.abs(dragged.slideWidth - (start.slideWidth + 100))).toBeLessThanOrEqual(3);
    await expect(slideOut(page)).toBeVisible();

    await resizer.focus();
    await page.keyboard.press('ArrowRight');
    // A zoneless app renders the key in a later task: wait for the render, never read it once.
    await expect.poll(async () => (await slideOutRects(page, 'right')).slideWidth).toBeLessThan(dragged.slideWidth);
    const narrower = await slideOutRects(page, 'right');

    // Closed and opened again, it keeps the size the layout now holds.
    await page.keyboard.press('Escape');
    await expect(slideOut(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(slideOut(page)).toBeVisible();
    const reopened = await slideOutRects(page, 'right');
    expect(Math.abs(reopened.slideWidth - narrower.slideWidth)).toBeLessThanOrEqual(1);
  });
});

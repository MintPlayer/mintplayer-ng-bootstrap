import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #485, #486 and #487 in the demos: the × on document tabs, Back and Forward, an auto-sized window that a
 * layout puts outside the dock, and a button dragged from one tab's bar into another's. The same file runs in
 * the ng, React and Vue demos; every assertion reads committed DOM.
 */

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const group = (scope: Locator, name: string) => scope.getByRole('group', { name, exact: true });
/** Press on `item` and start to drag it. `hover` waits until it holds still: the page may still be settling. */
const pickUp = async (page: Page, item: Locator) => {
  await item.hover();
  const box = (await item.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2 + 4, { steps: 3 });
  return box;
};
/** Just inside the far edge: past the middle, so a drop lands behind it. */
const behind = async (item: Locator) => {
  const box = (await item.boundingBox())!;
  return { position: { x: box.width - 3, y: box.height / 2 } };
};

test.describe('dock: closing tabs, Back and Forward (#487)', () => {
  test.describe.configure({ timeout: 60_000 });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/enterprise/dock');
    // A toolbar's thumb renders disabled on the server and enables once the docks are live.
    await expect(button(page, 'Move toolbar: Standard')).toBeEnabled({ timeout: 15_000 });
    await tab(page, 'Panel 1').scrollIntoViewIfNeeded();
  });

  test('each tab that may close has a ×; Panel 1 has none, and no key or middle click closes it', async ({ page }) => {
    await expect(button(page, 'Close Panel 2')).toBeVisible();
    await expect(button(page, 'Close Panel 1')).toHaveCount(0);

    await tab(page, 'Panel 1').focus();
    await page.keyboard.press('Delete');
    await tab(page, 'Panel 1').click({ button: 'middle' });
    await expect(tab(page, 'Panel 1')).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'Panel 2')).toBeFocused();
    await page.keyboard.press('Delete');
    await expect(tab(page, 'Panel 2')).toHaveCount(0);
    await expect(tab(page, 'Panel 1')).toBeFocused();
    await expect(tab(page, 'Panel 1')).toHaveAttribute('aria-selected', 'true');
  });

  test('the × and a middle click close the pane of that tab, also in the background', async ({ page }) => {
    await button(page, 'Close Panel 2').click();
    await expect(tab(page, 'Panel 2')).toHaveCount(0);
    await expect(tab(page, 'Panel 1')).toHaveAttribute('aria-selected', 'true');

    await button(page, 'Reset the layout').click();
    await tab(page, 'Panel 2').click({ button: 'middle' });
    await expect(tab(page, 'Panel 2')).toHaveCount(0);
  });

  test('Back and Forward walk through the panes, and keep the focus on their button', async ({ page }) => {
    const back = button(page, 'Back');
    const forward = button(page, 'Forward');
    await expect(back).toHaveAttribute('aria-disabled', 'true');
    await tab(page, 'Panel 2').click();
    await expect(back).toHaveAttribute('aria-disabled', 'false');

    await back.focus();
    await page.keyboard.press('Enter');
    await expect(tab(page, 'Panel 1')).toHaveAttribute('aria-selected', 'true');
    await expect(back).toHaveAttribute('aria-disabled', 'true');
    await expect(back).toBeFocused();

    await forward.click();
    await expect(tab(page, 'Panel 2')).toHaveAttribute('aria-selected', 'true');
    await expect(forward).toHaveAttribute('aria-disabled', 'true');
  });

  test('a tab dragged along its strip lands where it is dropped', async ({ page }) => {
    const names = () => page.getByRole('tab', { name: /^Panel [12]$/ }).allTextContents();
    expect((await names()).map((name) => name.trim())).toEqual(['Panel 1', 'Panel 2']);
    await pickUp(page, tab(page, 'Panel 1'));
    await button(page, 'Close Panel 2').hover();
    await page.mouse.up();
    await expect.poll(async () => (await names()).map((name) => name.trim())).toEqual(['Panel 2', 'Panel 1']);
    await expect(button(page, 'Close Panel 2')).toBeVisible();
  });

  test('an auto-sized window placed past the edge is never painted outside the dock', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 900 });
    const dock = page.getByRole('region', { name: 'Drawing workspace' });
    const windows = page.getByRole('group', { name: 'Windows', exact: true });
    await button(windows, 'Modify').click();
    await expect(dock.getByRole('dialog', { name: 'Modify' })).toHaveCount(0);
    // An IntersectionObserver reads its rectangle in the frame that is painted, after every ResizeObserver: a place
    // that a frame callback sees may be corrected before anyone does.
    await dock.evaluate((host) => {
      const painted: number[] = [];
      (window as unknown as { painted: number[] }).painted = painted;
      const observer = new IntersectionObserver((entries) => entries.forEach((entry) => painted.push(Math.round(host.getBoundingClientRect().right - entry.boundingClientRect.right))));
      const tick = () => {
        observer.disconnect();
        const floating = host.querySelector('.dock-floating');
        if (floating) observer.observe(floating);
        requestAnimationFrame(tick);
      };
      tick();
    });
    // The app places Modify at 420, which this dock does not reach.
    await button(page, 'Restore a stale layout').click();
    await expect(dock.getByRole('dialog', { name: 'Modify' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as unknown as { painted: number[] }).painted.length)).toBeGreaterThan(5);
    const painted = await page.evaluate(() => (window as unknown as { painted: number[] }).painted);
    expect(Math.min(...painted)).toBeGreaterThanOrEqual(-1);
  });
});

test.describe('button bars in the tabs of a dock (#485)', () => {
  test.describe.configure({ timeout: 60_000 });

  const bar = (page: Page, name: string) => page.getByRole('toolbar', { name: `${name} bar`, exact: true });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/advanced/button-bar');
    await expect(bar(page, 'Draw')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('customize-docked').click();
    await expect(bar(page, 'Draw')).toHaveAttribute('data-mode', 'customize');
    await page.getByRole('region', { name: 'Bars in tabs' }).scrollIntoViewIfNeeded();
  });

  /** Press on `item`, and rest on the Change tab until its pane is in front. */
  const holdOnChange = async (page: Page, item: Locator) => {
    await pickUp(page, item);
    await tab(page, 'Change').hover();
    await expect(tab(page, 'Change')).toHaveAttribute('aria-selected', 'true');
  };
  const dropAfterMirror = async (page: Page) => {
    const mirror = button(group(bar(page, 'Change'), 'Edits'), 'Mirror');
    await mirror.hover(await behind(mirror));
    await page.mouse.up();
  };

  test('a button held over the tab behind brings its pane forward, and is dropped in its bar', async ({ page }) => {
    await holdOnChange(page, button(bar(page, 'Draw'), 'Line'));
    await dropAfterMirror(page);
    const edits = group(bar(page, 'Change'), 'Edits');
    await expect(button(edits, 'Line')).toBeFocused();
    await expect(edits.locator('[data-sortable-item]')).toHaveCount(4);
    await tab(page, 'Draw').click();
    await expect(button(bar(page, 'Draw'), 'Line')).toHaveCount(0);
    await expect(button(bar(page, 'Draw'), 'Circle')).toBeVisible();
  });

  test('the same from a window beside it, and Escape leaves everything where it was', async ({ page }) => {
    await holdOnChange(page, button(bar(page, 'View'), 'Zoom in'));
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(button(bar(page, 'View'), 'Zoom in')).toBeVisible();

    await tab(page, 'Draw').click();
    await holdOnChange(page, button(bar(page, 'View'), 'Zoom in'));
    await dropAfterMirror(page);
    await expect(button(group(bar(page, 'Change'), 'Edits'), 'Zoom in')).toBeVisible();
    await expect(button(bar(page, 'View'), 'Zoom in')).toHaveCount(0);
  });

  test('passing over the tab behind changes nothing', async ({ page }) => {
    const from = await pickUp(page, button(bar(page, 'Draw'), 'Line'));
    const over = (await tab(page, 'Change').boundingBox())!;
    await page.mouse.move(over.x + over.width / 2, over.y + over.height / 2);
    await page.mouse.move(from.x + 5, from.y + 5);
    await page.waitForTimeout(700);
    await expect(tab(page, 'Draw')).toHaveAttribute('aria-selected', 'true');
    await page.mouse.up();
  });

  test('the ghost is the button: its icon, in a box of its size', async ({ page }) => {
    const from = await pickUp(page, button(bar(page, 'Draw'), 'Line'));
    const ghost = page.locator('.sortable-ghost');
    await expect(ghost.locator('.button-bar-demo__icon')).toBeVisible();
    const [box, icon] = await Promise.all([ghost.boundingBox(), ghost.locator('.button-bar-demo__icon').boundingBox()]);
    expect(Math.abs(box!.width - from.width)).toBeLessThan(1.5);
    expect(Math.abs(box!.height - from.height)).toBeLessThan(1.5);
    expect(icon!.x).toBeGreaterThanOrEqual(box!.x);
    expect(icon!.x + icon!.width).toBeLessThanOrEqual(box!.x + box!.width + 0.5);
    await page.mouse.up();
    await expect(ghost).toHaveCount(0);
  });

  test('Delete removes a button, and the note in the catalog follows', async ({ page }) => {
    const draw = bar(page, 'Draw');
    const add = button(draw, 'Add a command to Shapes');
    const options = page.getByRole('option');
    await add.click();
    await expect(options.filter({ hasText: 'Line' }).first()).toHaveAccessibleName('Line In Shapes');
    await expect(options.filter({ hasText: 'Arc' })).toHaveAccessibleName('Arc');
    await page.keyboard.press('Escape');

    await button(draw, 'Line').focus();
    await page.keyboard.press('Delete');
    await expect(button(draw, 'Line')).toHaveCount(0);
    await expect(button(draw, 'Rectangle')).toBeFocused();
    await add.click();
    await expect(options.filter({ hasText: 'Line' }).first()).toHaveAccessibleName('Line');
    await page.keyboard.press('Escape');

    // The group's name: it still has buttons, so it asks first.
    await button(draw, 'Shapes').focus();
    await page.keyboard.press('Backspace');
    const question = group(draw, 'Remove group');
    await expect(question).toContainText('Remove Shapes and its 2 buttons?');
    await expect(button(question, 'Cancel')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button(draw, 'Shapes')).toBeFocused();
  });
});

test.describe('button bars in tabs, by touch (#485)', () => {
  test.use({ hasTouch: true });

  test('a finger holds a button over the tab behind and drops it in its bar', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'a real touch sequence needs the DevTools protocol');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/advanced/button-bar');
    const bar = (name: string) => page.getByRole('toolbar', { name: `${name} bar`, exact: true });
    await expect(bar('Draw')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('customize-docked').click();
    await page.getByRole('region', { name: 'Bars in tabs' }).scrollIntoViewIfNeeded();

    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const line = button(bar('Draw'), 'Line');
    const middle = async (target: Locator) => {
      const box = (await target.boundingBox())!;
      return [box.x + box.width / 2, box.y + box.height / 2] as const;
    };
    // Waits until the button holds still, and presses nothing.
    await line.click({ trial: true });
    await touch('touchStart', ...(await middle(line)));
    // The press becomes a drag after 600 ms.
    await expect(page.locator('[data-sortable-dragging]')).toHaveCount(1);
    await touch('touchMove', ...(await middle(tab(page, 'Change'))));
    await expect(tab(page, 'Change')).toHaveAttribute('aria-selected', 'true');
    const edits = group(bar('Change'), 'Edits');
    const mirror = (await button(edits, 'Mirror').boundingBox())!;
    await touch('touchMove', mirror.x + mirror.width - 3, mirror.y + mirror.height / 2);
    await touch('touchEnd');
    await expect(button(edits, 'Line')).toBeVisible();
    await cdp.detach();
  });
});

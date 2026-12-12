import { test, expect, Page, Locator } from '@playwright/test';

/**
 * #483: the Sortable demo page. The lists re-render from the page's own state once it applies a
 * move, so every assertion reads the committed DOM: the order of the items, the page's "Last move"
 * line, and the page announcer. The same file runs in the ng, React and Vue demos.
 */

const list = (page: Page, name: string) => page.getByRole('list', { name, exact: true });
/** Two lists are named "Done": the connected pair's (by its test id) and the Done lane's cards. */
const doneTasks = (page: Page) => page.getByTestId('done');
const lane = (page: Page, name: string) => page.getByTestId('lanes').getByRole('list', { name, exact: true });
const order = async (of: Locator) => (await of.getByRole('listitem').allInnerTexts()).map((text) => text.trim());
const handle = (page: Page, item: string) => page.getByRole('button', { name: `Move ${item}`, exact: true });
const announced = (page: Page, text: string) => page.locator('[data-mp-page-announcer]', { hasText: text });
const lastMove = (page: Page) => page.getByTestId('last-move');
const laneOrder = (page: Page) =>
  page
    .getByTestId('lanes')
    .getByRole('button', { name: /^Move lane / })
    .evaluateAll((buttons) => buttons.map((button) => (button.getAttribute('aria-label') ?? '').replace('Move lane ', '')));

/** Puts `of` in the middle of the window: a drag near its edge scrolls the page under the pointer. */
async function centred(of: Locator): Promise<void> {
  await of.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  let last = '';
  await expect
    .poll(async () => {
      const box = JSON.stringify(await of.boundingBox());
      const still = box === last;
      last = box;
      return still;
    })
    .toBe(true);
}

/** Presses on `from`'s middle and releases on `to`'s upper or lower quarter: a mouse drags after 4px. */
async function drag(page: Page, from: Locator, to: Locator, where: 'before' | 'after'): Promise<void> {
  await centred(to);
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 8, { steps: 2 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * (where === 'before' ? 0.25 : 0.75), { steps: 12 });
  await page.mouse.up();
}

test.describe('sortable (#483)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/advanced/sortable');
    // The handles render only once the list is live.
    await expect(handle(page, 'Apple')).toBeVisible({ timeout: 15_000 });
  });

  test('Alt+ArrowDown moves an item one place, announces it and keeps its focus', async ({ page }) => {
    await handle(page, 'Apple').focus();
    await page.keyboard.press('Alt+ArrowDown');
    await expect.poll(() => order(list(page, 'Fruit'))).toEqual(['Banana', 'Apple', 'Cherry', 'Date', 'Elderberry']);
    await expect(lastMove(page)).toHaveText('Last move: Apple: 1 → 2');
    await expect(announced(page, 'Apple moved to position 2 of 5')).toHaveCount(1);
    await expect(handle(page, 'Apple')).toBeFocused();
  });

  test('a chord with nowhere to go stays with the list and says where the item is', async ({ page }) => {
    await handle(page, 'Apple').focus();
    await page.keyboard.press('Alt+ArrowUp');
    await expect(announced(page, 'Apple, position 1 of 5')).toHaveCount(1);
    // Alt+Home is the browser's home page: the list keeps it, so the page is still here.
    await page.keyboard.press('Alt+Home');
    await expect(handle(page, 'Apple')).toBeFocused();
    await expect(lastMove(page)).toHaveText('Last move: none');
  });

  test('the keys show below the list while keyboard focus is inside, and Escape hides them', async ({ page }) => {
    // Every list has its own instructions; only the open one is visible.
    const hint = page.getByText('To move this item, press Alt').filter({ visible: true });
    await handle(page, 'Apple').click();
    await expect(hint).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(handle(page, 'Banana')).toBeFocused();
    await expect(hint).toHaveCount(1);
    await expect(handle(page, 'Banana')).toHaveAccessibleDescription(/^To move this item, press Alt/);
    await page.keyboard.press('Tab');
    await expect(hint).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(hint).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(hint).toHaveCount(0);
    await expect(handle(page, 'Date')).toBeFocused();

    // The directives share one node at the end of the page.
    await handle(page, 'lane Doing').focus();
    await expect(hint).toHaveCount(1);
  });

  test('Space picks an item up, the arrows show where, Enter drops it; Escape puts it back', async ({ page }) => {
    await handle(page, 'Cherry').focus();
    await page.keyboard.press('Space');
    await expect(announced(page, 'Cherry, picked up')).toHaveCount(1);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    // Nothing moved yet: only the drop reports a move.
    expect(await order(list(page, 'Fruit'))).toEqual(['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry']);
    await page.keyboard.press('Enter');
    await expect.poll(() => order(list(page, 'Fruit'))).toEqual(['Cherry', 'Apple', 'Banana', 'Date', 'Elderberry']);
    await expect(handle(page, 'Cherry')).toBeFocused();

    await handle(page, 'Date').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    await expect(announced(page, 'Date: move cancelled')).toHaveCount(1);
    expect(await order(list(page, 'Fruit'))).toEqual(['Cherry', 'Apple', 'Banana', 'Date', 'Elderberry']);
    await expect(lastMove(page)).toHaveText('Last move: Cherry: 3 → 1');
  });

  test('a mouse drag moves an item within its list', async ({ page }) => {
    const fruit = list(page, 'Fruit');
    await drag(page, fruit.getByRole('listitem').filter({ hasText: 'Elderberry' }), fruit.getByRole('listitem').filter({ hasText: 'Apple' }), 'before');
    await expect.poll(() => order(fruit)).toEqual(['Elderberry', 'Apple', 'Banana', 'Cherry', 'Date']);
    await expect(lastMove(page)).toHaveText('Last move: Elderberry: 5 → 1');
  });

  test.describe('with a finger', () => {
    test.use({ hasTouch: true });

    test('an item drags after the 600 ms hold, and a quick swipe moves nothing', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'touch input goes through CDP');
      const fruit = list(page, 'Fruit');
      const item = (name: string) => fruit.getByRole('listitem').filter({ hasText: name });
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      const centre = async (name: string, at = 0.5) => {
        const box = (await item(name).boundingBox())!;
        return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height * at) };
      };

      await centred(fruit);
      const swipe = await centre('Apple');
      await touch('touchStart', swipe.x, swipe.y);
      for (const step of [10, 20, 30]) await touch('touchMove', swipe.x, swipe.y + step);
      // Resting before it lifts, so the page does not scroll on.
      await page.waitForTimeout(100);
      await touch('touchEnd');
      await expect(lastMove(page)).toHaveText('Last move: none');

      await centred(fruit);
      const from = await centre('Apple');
      const to = await centre('Cherry', 0.75);
      await touch('touchStart', from.x, from.y);
      await page.waitForTimeout(700);
      for (const step of [0.25, 0.5, 0.75, 1]) {
        await touch('touchMove', from.x, Math.round(from.y + (to.y - from.y) * step));
        await page.waitForTimeout(32);
      }
      await touch('touchEnd');
      await expect.poll(() => order(fruit)).toEqual(['Banana', 'Cherry', 'Apple', 'Date', 'Elderberry']);
    });
  });

  test('connected lists: Alt+PageDown and a mouse drag move an item into the other list', async ({ page }) => {
    await handle(page, 'Write the spec').focus();
    await page.keyboard.press('Alt+PageDown');
    await expect.poll(() => order(doneTasks(page))).toEqual(['Write the spec', 'Pick a name']);
    await expect.poll(() => order(list(page, 'To do'))).toEqual(['Review the PRD', 'Book the room']);
    await expect(lastMove(page)).toHaveText('Last move: Write the spec: 1 → 1, to another list');

    const done = doneTasks(page);
    await drag(page, list(page, 'To do').getByRole('listitem').filter({ hasText: 'Book the room' }), done.getByRole('listitem').filter({ hasText: 'Pick a name' }), 'after');
    await expect.poll(() => order(done)).toEqual(['Write the spec', 'Pick a name', 'Book the room']);
    await expect.poll(() => order(list(page, 'To do'))).toEqual(['Review the PRD']);
  });

  test('two levels on the directives: a lane moves by its handle, a card between lanes, neither moves the other', async ({ page }) => {
    expect(await laneOrder(page)).toEqual(['Backlog', 'Doing', 'Done']);
    await page.getByRole('button', { name: 'Move lane Backlog' }).focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(() => laneOrder(page)).toEqual(['Doing', 'Backlog', 'Done']);

    // The card lists are connected in document order: from Backlog (now second) the next is Done.
    await handle(page, 'Dark mode').focus();
    await page.keyboard.press('Alt+PageDown');
    await expect.poll(() => order(lane(page, 'Done'))).toEqual(['Dark mode', 'Dock helpers', 'Overflow core']);
    await expect.poll(() => order(lane(page, 'Backlog'))).toEqual(['Export to CSV']);
    // The card's move did not reach the lanes.
    expect(await laneOrder(page)).toEqual(['Doing', 'Backlog', 'Done']);
  });
});

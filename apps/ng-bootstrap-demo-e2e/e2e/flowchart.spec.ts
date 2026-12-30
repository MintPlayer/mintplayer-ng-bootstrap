import { expect, Locator, Page, test } from '@playwright/test';

/** #187: the Flowchart demo page. The same file runs in the ng, React and Vue demos. */

const area = (page: Page, id: string) => page.getByTestId(id);
const block = (page: Page, name: RegExp) => area(page, 'editor').locator('.flow-surface').getByRole('group', { name });
const outline = (page: Page) => area(page, 'editor').getByRole('region', { name: 'Outline' });
const names = (page: Page) => outline(page).locator('[data-flow-go] > span:first-child').allInnerTexts();

const middle = async (of: Locator) => {
  const b = (await of.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const still = async (of: Locator) => {
  let last = '';
  await expect.poll(async () => { const now = JSON.stringify(await of.boundingBox()); const same = now === last; last = now; return same; }).toBe(true);
};

test.describe('flowchart (#187)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.goto('/advanced/flowchart');
    await expect(area(page, 'editor').locator('.flowchart[data-mp-hydrated]')).toBeVisible({ timeout: 15_000 });
    await area(page, 'editor').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await still(block(page, /^Process, Fan on/));
  });

  test('a drag moves a block with its lines, and undo puts it back', async ({ page }) => {
    const of = block(page, /^Process, Fan off/);
    const from = await middle(of);
    const lines = () => area(page, 'editor').locator('.flow-line path').first().evaluate((p) => p.closest('svg')!.innerHTML);
    const before = await lines();
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y - 40, { steps: 6 });
    await expect.poll(async () => (await middle(of)).x).toBeGreaterThan(from.x + 40);
    await page.mouse.up();
    const to = await middle(of);
    expect(to.x).toBeGreaterThan(from.x + 40);
    expect(await lines()).not.toBe(before);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => Math.round((await middle(of)).x)).toBe(Math.round(from.x));
  });

  test('Reflow stays there while a block is selected, puts it back in line, and is one undo step', async ({ page }) => {
    const reflow = area(page, 'editor').getByRole('button', { name: 'Reflow', exact: true });
    await reflow.click();
    const of = block(page, /^Process, Fan off/);
    const inLine = Math.round((await middle(of)).x);
    await of.focus();
    await page.keyboard.press('Alt+ArrowRight');
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(async () => Math.round((await middle(of)).x)).toBeGreaterThan(inLine);
    const moved = Math.round((await middle(of)).x);
    await reflow.click();
    await expect.poll(async () => Math.round((await middle(of)).x)).toBe(inLine);
    await reflow.click();
    await expect(area(page, 'editor').getByText('Everything is in its place already.').first()).toBeVisible();
    await area(page, 'editor').getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => Math.round((await middle(of)).x)).toBe(moved);
  });

  test('Escape during a drag leaves everything where it was', async ({ page }) => {
    const of = block(page, /^Process, Fan off/);
    const from = await middle(of);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 90, from.y, { steps: 5 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect.poll(async () => Math.round((await middle(of)).x)).toBe(Math.round(from.x));
  });

  test('by keyboard: add a connected block, type its text, go on to the next', async ({ page }) => {
    await block(page, /^Process, Fan on/).focus();
    await page.keyboard.press('+');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    // The exit was taken: the new block stands after it all the same.
    await expect.poll(async () => (await names(page)).length).toBe(7);
    await page.keyboard.press('Escape');
    await page.keyboard.press('F2');
    const field = page.getByRole('textbox', { name: 'Edit the text' });
    await expect(field).toBeFocused();
    await field.fill('Blow');
    await page.keyboard.press('Enter');
    await expect(block(page, /^Process, Blow/)).toBeFocused();
    expect(await names(page)).toContain('Blow');
  });

  test('by taps: a kind, then a place', async ({ page }) => {
    await area(page, 'editor').getByRole('toolbar', { name: 'Blocks to add' }).getByRole('button', { name: 'Document', exact: true }).click();
    const surface = (await area(page, 'editor').locator('.flow-surface').boundingBox())!;
    await page.mouse.click(surface.x + 90, surface.y + surface.height - 90);
    await expect(block(page, /^Document/)).toBeVisible();
  });

  test('the outline renames, connects and deletes without the drawing', async ({ page }) => {
    const item = outline(page).locator('[data-flow-go]', { hasText: 'Fan off' });
    await item.focus();
    await page.keyboard.press('F2');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Fan idle');
    await page.keyboard.press('Enter');
    await expect(outline(page).locator('[data-flow-go]', { hasText: 'Fan idle' })).toBeFocused();
    await page.keyboard.press('Delete');
    await expect.poll(async () => (await names(page)).includes('Fan idle')).toBe(false);
    await expect(block(page, /Fan idle/)).toHaveCount(0);
  });

  test('Mermaid is written and read', async ({ page }) => {
    await page.getByRole('button', { name: 'Write the chart above' }).click();
    const text = area(page, 'mermaid');
    await expect(text).toHaveValue(/warm\{"Above 25 °C\?"\}/);
    await text.fill('flowchart TB\n  a([Go]) --> b{Ready?}\n  b -->|yes| c[Fly]\n  style a fill:#f00');
    await page.getByRole('button', { name: 'Read into the chart above' }).click();
    await expect.poll(() => names(page)).toEqual(['Go', 'Ready?', 'Fly']);
    await expect(area(page, 'notes').getByRole('listitem')).toHaveCount(1);
  });

  test('a running program marks its block and refuses changes', async ({ page }) => {
    const program = area(page, 'program');
    await expect(program.locator('.flow-block', { hasText: '1000 ms' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(program.locator('.flow-block[data-active]')).toHaveCount(1);
    await program.getByRole('group', { name: /^Set a pin, LED on/ }).focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect(program.getByText('Stop the program first.').first()).toBeAttached();
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(program.locator('.flow-block[data-active]')).toHaveCount(0);
  });

  test('view only shows no commands that change; the model brings a change back', async ({ page }) => {
    const chart = area(page, 'view-only');
    await expect(chart.getByRole('button', { name: 'Undo' })).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'View only' }).uncheck();
    await expect(chart.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await chart.getByRole('group', { name: /^Process, Fan on/ }).focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect(chart.getByRole('button', { name: 'Undo' })).toBeEnabled();
  });
});

test.describe('flowchart without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the server renders the whole chart, readable', async ({ page }) => {
    await page.goto('/advanced/flowchart');
    await expect(area(page, 'editor').locator('.flow-surface').getByRole('group')).toHaveCount(6);
    await expect(area(page, 'editor').locator('.flow-block', { hasText: 'Above 25 °C?' })).toBeVisible();
  });
});

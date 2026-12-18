import { test, expect, type Page } from '@playwright/test';
import { reachable } from '../../../tools/e2e-shared/dock-task-suites';

/**
 * What opens by itself also escapes the boxes around it without JavaScript (#512): More is a native popover that its
 * button opens, and a wide navbar's dropdown is a <details> whose panel is fixed to the screen. (Not in a dock: that
 * renders its panes' content in the browser only.)
 */
test.use({ javaScriptEnabled: false });

/** Adds CSS to the server's HTML: `page.addStyleTag` waits for a load event that never comes without JavaScript. */
async function gotoWithStyle(page: Page, path: string, css: string): Promise<void> {
  await page.route((url) => url.pathname === path, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('</head>', () => `<style>${css}</style></head>`) });
  });
  await page.goto(path);
}

test('each priority nav on a page opens its own panel, at its own place', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  // Each nav in a box that cuts off what hangs out of it.
  await gotoWithStyle(page, '/advanced/priority-nav', 'bs-priority-nav { overflow: hidden; } .demo-box { overflow: hidden; }');
  const navs = page.locator('bs-priority-nav').filter({ has: page.locator('button.priority-nav-more-toggle:visible') });
  expect(await navs.count()).toBeGreaterThan(1);
  for (const index of [0, 1]) {
    const nav = navs.nth(index);
    const [button, panel] = [nav.locator('button.priority-nav-more-toggle'), nav.locator('.priority-nav-overflow')];
    await button.scrollIntoViewIfNeeded();
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(panel).toBeVisible();
    await expect.poll(() => reachable(panel)).toBe(1);
    const [from, to] = [(await nav.boundingBox())!, (await panel.boundingBox())!];
    const gap = Math.min(Math.abs(to.y - (from.y + from.height)), Math.abs(to.y + to.height - from.y));
    expect(gap).toBeLessThan(3);
  }
});

test('a dropdown of a wide navbar is not cut off by the bar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await gotoWithStyle(page, '/', 'bs-navbar { overflow: hidden; }');
  const basic = page.locator('bs-navbar details.dropdown', { has: page.locator(':scope > summary', { hasText: 'Basic' }) }).first();
  await basic.locator(':scope > summary').focus();
  await page.keyboard.press('Enter');
  await expect(basic).toHaveAttribute('open', '');
  await expect.poll(() => reachable(basic.locator(':scope > .dropdown-menu'))).toBe(1);
});

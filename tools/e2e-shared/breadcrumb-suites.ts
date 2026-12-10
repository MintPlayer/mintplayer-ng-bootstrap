import type { test as testBase, expect as expectBase } from '@playwright/test';

type Test = typeof testBase;
type Expect = typeof expectBase;

export interface BreadcrumbSuiteOptions {
  /** The breadcrumb demo page. */
  path: string;
}

/**
 * #481 Q9 (docs/prd/file-manager-gaps-481.md D2): the breadcrumb's divider is decoration. Its own rule
 * gives it empty CSS alternative text, so a screen reader reads the crumbs without "/" (or a
 * consumer's glyph) between them, while the divider stays drawn. Written before the code (plan M1).
 */
export function breadcrumbSuite(test: Test, expect: Expect, options: BreadcrumbSuiteOptions): void {
  test.describe('breadcrumb: the divider (#481 Q9)', () => {
    test('draws "/" between the crumbs, and a screen reader reads none', async ({ page }) => {
      await page.goto(options.path);
      const nav = page.getByRole('navigation').filter({ has: page.locator('.breadcrumb-item') }).first();
      const items = nav.locator('.breadcrumb-item');
      await expect(items.nth(1)).toBeVisible();
      const second = await items.nth(1).evaluate((item) => getComputedStyle(item, '::before').content);
      expect(second, 'the divider is still drawn').toMatch(/^"\/"/);
      // The links' own /url lines are not read: only the names and the text are.
      const spoken = (await nav.ariaSnapshot()).replace(/^\s*- \/url: .*$/gm, '');
      expect(spoken, 'nothing of the divider is read').not.toContain('/');
    });
  });
}

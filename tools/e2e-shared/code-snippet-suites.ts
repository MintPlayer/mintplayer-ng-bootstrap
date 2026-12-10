import type { test as testBase, expect as expectBase } from '@playwright/test';

type Test = typeof testBase;
type Expect = typeof expectBase;

export interface CodeSnippetSuiteOptions {
  /** A page that renders a code snippet and a Bootstrap toast: the toast installs Bootstrap's toasts part at load. */
  toastPath: string;
}

/**
 * #481 D3 (spike S3): the code snippet's "Copied!" notice was a `.toast`. Wherever another component
 * installed Bootstrap's toasts part, `.toast:not(.show) { display: none }` hid it: 0 × 0 px after
 * Copy. The notice gets a class of its own. Written before the code (plan M1).
 */
export function codeSnippetSuite(test: Test, expect: Expect, options: CodeSnippetSuiteOptions): void {
  test.describe('code snippet: the copy notice beside a toast (#481 D3)', () => {
    test('shows "Copied!" after Copy on a page that also renders a toast', async ({ page }) => {
      // Every engine, without a clipboard permission: the copy itself always succeeds.
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => undefined } });
      });
      await page.goto(options.toastPath);
      const copy = page.getByRole('button', { name: /^Copy .* code to clipboard$/ }).first();
      await copy.scrollIntoViewIfNeeded();
      await expect(copy).toBeEnabled();
      await copy.click();
      await expect(page.getByText('Copied!', { exact: true }).first()).toBeVisible();
    });
  });
}

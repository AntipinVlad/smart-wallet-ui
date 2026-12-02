import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticated } from './fixtures/session';

const THEME_STORAGE_KEY = 'sw.theme';

async function bodyLuminance(page: Page): Promise<number> {
  const background = await page
    .locator('body')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  const [r, g, b] = (background.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

test.beforeEach(({ page }) => mockAuthenticated(page));

test.describe('theme', () => {
  test('uses the dark surface when the OS is dark and no mode is stored', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });

    await page.goto('/');

    expect(await bodyLuminance(page)).toBeLessThan(0.2);
  });

  test('uses the light surface when light is stored even if the OS is dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript((key) => localStorage.setItem(key, 'light'), THEME_STORAGE_KEY);

    await page.goto('/');

    expect(await bodyLuminance(page)).toBeGreaterThan(0.8);
  });
});

test.describe('semantic money tokens', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`defines income, expense and transfer colours in ${scheme} scheme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });

      await page.goto('/');

      const tokens = await page.locator('html').evaluate((el) => {
        const style = getComputedStyle(el);
        return ['--app-income', '--app-expense', '--app-transfer'].map((name) =>
          style.getPropertyValue(name).trim(),
        );
      });
      for (const value of tokens) {
        expect(value).not.toBe('');
      }
    });
  }
});

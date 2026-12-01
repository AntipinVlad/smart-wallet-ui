import { expect, test } from '@playwright/test';

test.describe('application shell', () => {
  test('boots without console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });

    await page.goto('/');

    await expect(page).toHaveTitle('SmartWalletUi');
    await expect(page.locator('app-root')).not.toBeEmpty();
    expect(consoleErrors).toEqual([]);
  });

  test('serves translation files', async ({ request }) => {
    for (const lang of ['en', 'uk']) {
      const response = await request.get(`/i18n/${lang}.json`);
      expect(response.ok()).toBe(true);
      expect(response.headers()['content-type']).toContain('application/json');
    }
  });
});

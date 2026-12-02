import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockAuthenticated } from './fixtures/session';

const NAV_LABELS = ['Dashboard', 'Wallets', 'Operations', 'Analytics', 'Settings'];
const MIN_TOUCH_TARGET = 48;

function navigation(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Main navigation' });
}

async function expectTouchTargets(nav: Locator): Promise<void> {
  const links = nav.getByRole('link');
  await expect(links).toHaveCount(NAV_LABELS.length);
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(box?.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  }
}

test.describe('application shell', () => {
  test.beforeEach(({ page }) => mockAuthenticated(page));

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

  test.describe('mobile viewport', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('shows the bottom navigation', async ({ page }) => {
      await page.goto('/');

      await expect(navigation(page)).toHaveAttribute('data-nav-mode', 'bottom');
      await expect(page.getByRole('navigation')).toHaveCount(1);
    });

    test('gives nav items touch targets of at least 48px', async ({ page }) => {
      await page.goto('/');

      await expectTouchTargets(navigation(page));
    });

    test('navigates and updates the heading when a nav item is clicked', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard');

      await navigation(page).getByRole('link', { name: 'Wallets' }).click();

      await expect(page).toHaveURL(/\/wallets$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wallets');
      await expect(navigation(page).getByRole('link', { name: 'Wallets' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });
  });

  test.describe('tablet viewport', () => {
    test.use({ viewport: { width: 900, height: 800 } });

    test('shows the navigation rail with icon-only items', async ({ page }) => {
      await page.goto('/');

      const nav = navigation(page);
      await expect(nav).toHaveAttribute('data-nav-mode', 'rail');
      await expect(page.getByRole('navigation')).toHaveCount(1);
      for (const label of NAV_LABELS) {
        await expect(nav.getByRole('link', { name: label })).toBeVisible();
        await expect(nav.getByText(label, { exact: true })).toHaveCount(0);
      }
    });

    test('gives nav items touch targets of at least 48px', async ({ page }) => {
      await page.goto('/');

      await expectTouchTargets(navigation(page));
    });

    test('navigates and updates the heading when a nav item is clicked', async ({ page }) => {
      await page.goto('/');

      await navigation(page).getByRole('link', { name: 'Analytics' }).click();

      await expect(page).toHaveURL(/\/analytics$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Analytics');
    });
  });

  test.describe('desktop viewport', () => {
    test.use({ viewport: { width: 1400, height: 900 } });

    test('shows the extended rail with visible labels', async ({ page }) => {
      await page.goto('/');

      const nav = navigation(page);
      await expect(nav).toHaveAttribute('data-nav-mode', 'extended');
      for (const label of NAV_LABELS) {
        await expect(nav.getByText(label, { exact: true })).toBeVisible();
      }
    });

    test('gives nav items touch targets of at least 48px', async ({ page }) => {
      await page.goto('/');

      await expectTouchTargets(navigation(page));
    });
  });

  test('redirects unknown urls to the dashboard', async ({ page }) => {
    await page.goto('/no-such-page');

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard');
  });
});

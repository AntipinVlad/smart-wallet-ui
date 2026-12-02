import { expect, test, type Page } from '@playwright/test';
import { TEST_USER, errorBody, json, mockAnonymous, mockAuthenticated } from './fixtures/session';

const MIN_TOUCH_TARGET = 48;
const NO_CONTENT = { status: 204, body: '' };

/** Turns the anonymous session into an authenticated one once `/auth/login` succeeded. */
async function mockLoginSucceeds(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/login', async (route) => {
    await mockAuthenticated(page);
    await route.fulfill(NO_CONTENT);
  });
}

async function mockLogoutSucceeds(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/logout', (route) => route.fulfill(NO_CONTENT));
}

async function signIn(page: Page): Promise<void> {
  await page.getByRole('textbox', { name: 'Login' }).fill(TEST_USER.login);
  await page.getByLabel('Password', { exact: true }).fill('secret-pass');
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('auth', () => {
  test('redirects an anonymous visit of / to the login page', async ({ page }) => {
    await mockAnonymous(page);

    await page.goto('/');

    await expect(page).toHaveURL(/\/login\?returnUrl=%2F$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });

  test('signs in and lands on the dashboard', async ({ page }) => {
    await mockAnonymous(page);
    await mockLoginSucceeds(page);
    await page.goto('/login');

    await signIn(page);

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard');
  });

  test('returns to the originally requested page after signing in', async ({ page }) => {
    await mockAnonymous(page);
    await mockLoginSucceeds(page);
    await page.goto('/wallets');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fwallets$/);

    await signIn(page);

    await expect(page).toHaveURL(/\/wallets$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wallets');
  });

  test('shows an error and stays on the login page for wrong credentials', async ({ page }) => {
    await mockAnonymous(page);
    await page.route('**/api/v1/auth/login', (route) =>
      json(route, 401, errorBody('INVALID_CREDENTIALS', 'Invalid credentials')),
    );
    await page.goto('/login');

    await signIn(page);

    await expect(page.getByText('Invalid login or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('shows client validation errors for an empty form without calling the API', async ({
    page,
  }) => {
    await mockAnonymous(page);
    let loginCalls = 0;
    await page.route('**/api/v1/auth/login', (route) => {
      loginCalls += 1;
      return route.fulfill(NO_CONTENT);
    });
    await page.goto('/login');

    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('textbox', { name: 'Login' })).toBeFocused();
    expect(loginCalls).toBe(0);
  });

  test('signs out from the settings page and returns to the login page', async ({ page }) => {
    await mockAuthenticated(page);
    await mockLogoutSucceeds(page);
    await page.goto('/settings');

    await page.getByRole('button', { name: 'Log out' }).click();

    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
  });

  test('stays on the settings page and shows an error when logout fails', async ({ page }) => {
    await mockAuthenticated(page);
    await page.route('**/api/v1/auth/logout', (route) =>
      json(route, 500, errorBody('INTERNAL_ERROR', 'boom')),
    );
    await page.goto('/settings');

    await page.getByRole('button', { name: 'Log out' }).click();

    await expect(page.getByText('Internal server error.')).toBeVisible();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeEnabled();
  });

  test('registers a new user and lands on the dashboard', async ({ page }) => {
    await mockAnonymous(page);
    await mockLoginSucceeds(page);
    let registerBody: unknown;
    await page.route('**/api/v1/users', (route) => {
      registerBody = route.request().postDataJSON();
      return json(route, 201, TEST_USER);
    });
    await page.goto('/register');

    await page.getByRole('textbox', { name: 'Login' }).fill(TEST_USER.login);
    await page.getByLabel('Password', { exact: true }).fill('secret-pass');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard');
    expect(registerBody).toMatchObject({
      login: TEST_USER.login,
      password: 'secret-pass',
      language: 'en',
    });
  });

  test('shows the duplicate-login error on the register page', async ({ page }) => {
    await mockAnonymous(page);
    await page.route('**/api/v1/users', (route) =>
      json(route, 409, errorBody('USER_ALREADY_EXISTS', 'exists')),
    );
    await page.goto('/register');

    await page.getByRole('textbox', { name: 'Login' }).fill(TEST_USER.login);
    await page.getByLabel('Password', { exact: true }).fill('secret-pass');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByText('A user with this login already exists.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('links between the login and register pages', async ({ page }) => {
    await mockAnonymous(page);
    await page.goto('/login');

    await page.getByRole('link', { name: 'No account? Register' }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create account');

    await page.getByRole('link', { name: 'Already have an account? Sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('redirects an authenticated visit of /login to the dashboard', async ({ page }) => {
    await mockAuthenticated(page);

    await page.goto('/login');

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard');
  });

  test.describe('mobile viewport', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('gives the login controls touch targets of at least 48px', async ({ page }) => {
      await mockAnonymous(page);
      await page.goto('/login');

      const controls = [
        page.getByRole('button', { name: 'Sign in' }),
        page.getByRole('button', { name: 'Show password' }),
        page.getByRole('link', { name: 'No account? Register' }),
      ];
      for (const control of controls) {
        const box = await control.boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
        expect(box?.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      }
    });
  });
});

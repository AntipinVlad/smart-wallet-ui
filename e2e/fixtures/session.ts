import type { Page, Route } from '@playwright/test';

export const TEST_USER = {
  id: 7,
  login: 'alice',
  timezone: 'Europe/Kyiv',
  language: 'en',
} as const;

const API = '**/api/v1';

export function errorBody(
  code: string,
  message: string,
): { error: { code: string; message: string } } {
  return { error: { code, message } };
}

export function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

/** `/users/me` answers with the test user: the visitor is signed in. */
export async function mockAuthenticated(page: Page): Promise<void> {
  await page.route(`${API}/users/me`, (route) => json(route, 200, TEST_USER));
}

/** `/users/me` and `/auth/refresh` both answer 401: the visitor is signed out. */
export async function mockAnonymous(page: Page): Promise<void> {
  const unauthenticated = errorBody('NOT_AUTHENTICATED', 'Not authenticated');
  await page.route(`${API}/users/me`, (route) => json(route, 401, unauthenticated));
  await page.route(`${API}/auth/refresh`, (route) => json(route, 401, unauthenticated));
}

import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../api/api-error';
import { errorInterceptor } from '../http/error.interceptor';
import { authInterceptor } from './auth.interceptor';
import { SessionStore } from './session.store';

@Component({ template: '' })
class StubPage {}

const REFRESH_URL = '/api/v1/auth/refresh';
const WALLETS_URL = '/api/v1/wallets';
const user = { id: 7, login: 'alice', timezone: 'Europe/Kyiv', language: 'uk' };
const unauthorized = { status: 401, statusText: 'Unauthorized' };
const noContent = { status: 204, statusText: 'No Content' };
const notAuthenticated = { error: { code: 'NOT_AUTHENTICATED', message: 'Not authenticated' } };
const invalidRefresh = { error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh' } };

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let router: Router;
  let session: InstanceType<typeof SessionStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor, authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    router = TestBed.inject(Router);
    router.resetConfig([
      { path: 'login', component: StubPage },
      { path: 'register', component: StubPage },
      { path: 'settings', component: StubPage },
    ]);
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    httpTesting.verify();
  });

  function next(url: string): Promise<TestRequest> {
    return vi.waitFor(() => httpTesting.expectOne(url));
  }

  function outcome(promise: Promise<unknown>): Promise<unknown> {
    return promise.then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
  }

  async function authenticate(): Promise<void> {
    session.login({ credentials: { login: 'alice', password: 'secret-pass' }, returnUrl: '/' });
    (await next('/api/v1/auth/login')).flush(null, noContent);
    (await next('/api/v1/users/me')).flush(user);
    await vi.waitFor(() => expect(session.status()).toBe('authenticated'));
  }

  describe('refresh and retry', () => {
    it('refreshes once on a 401 and returns the retry result to the caller', async () => {
      const result = firstValueFrom(http.get(WALLETS_URL));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(null, noContent);
      (await next(WALLETS_URL)).flush({ items: [1] });

      expect(await result).toEqual({ items: [1] });
    });

    it('sends the refresh as POST', async () => {
      const result = firstValueFrom(http.get(WALLETS_URL));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);
      const refresh = await next(REFRESH_URL);
      expect(refresh.request.method).toBe('POST');
      refresh.flush(null, noContent);
      (await next(WALLETS_URL)).flush({});
      await result;
    });

    it('retries the original request with the same method and body', async () => {
      const result = firstValueFrom(http.post(WALLETS_URL, { name: 'Cash' }));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(null, noContent);
      const retry = await next(WALLETS_URL);

      expect(retry.request.method).toBe('POST');
      expect(retry.request.body).toEqual({ name: 'Cash' });
      retry.flush({ id: 1 });
      expect(await result).toEqual({ id: 1 });
    });
  });

  describe('single-flight refresh', () => {
    it('triggers one refresh for parallel 401s and retries each request once', async () => {
      const urls = [`${WALLETS_URL}/1`, `${WALLETS_URL}/2`, `${WALLETS_URL}/3`];
      const results = urls.map((url) => firstValueFrom(http.get(url)));

      for (const url of urls) {
        httpTesting.expectOne(url).flush(notAuthenticated, unauthorized);
      }
      (await next(REFRESH_URL)).flush(null, noContent);
      for (const [index, url] of urls.entries()) {
        (await next(url)).flush({ index });
      }

      expect(await Promise.all(results)).toEqual([{ index: 0 }, { index: 1 }, { index: 2 }]);
    });

    it('fails every waiting request when the shared refresh fails', async () => {
      await authenticate();
      const urls = [`${WALLETS_URL}/1`, `${WALLETS_URL}/2`, `${WALLETS_URL}/3`];
      const results = urls.map((url) => outcome(firstValueFrom(http.get(url))));

      for (const url of urls) {
        httpTesting.expectOne(url).flush(notAuthenticated, unauthorized);
      }
      (await next(REFRESH_URL)).flush(invalidRefresh, unauthorized);

      for (const settled of await Promise.all(results)) {
        expect(settled).toEqual({ error: expect.any(ApiError) });
      }
    });

    it('starts a new refresh for a later 401 after a failed refresh', async () => {
      const first = outcome(firstValueFrom(http.get(`${WALLETS_URL}/1`)));
      httpTesting.expectOne(`${WALLETS_URL}/1`).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(invalidRefresh, unauthorized);
      await first;

      const second = firstValueFrom(http.get(`${WALLETS_URL}/2`));
      httpTesting.expectOne(`${WALLETS_URL}/2`).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(null, noContent);
      (await next(`${WALLETS_URL}/2`)).flush({ ok: true });

      expect(await second).toEqual({ ok: true });
    });

    it('starts a new refresh for a later 401 after a successful refresh', async () => {
      const first = firstValueFrom(http.get(`${WALLETS_URL}/1`));
      httpTesting.expectOne(`${WALLETS_URL}/1`).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(null, noContent);
      (await next(`${WALLETS_URL}/1`)).flush({});
      await first;

      const second = firstValueFrom(http.get(`${WALLETS_URL}/2`));
      httpTesting.expectOne(`${WALLETS_URL}/2`).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(null, noContent);
      (await next(`${WALLETS_URL}/2`)).flush({ ok: true });

      expect(await second).toEqual({ ok: true });
    });
  });

  describe('no refresh loop and pass-through', () => {
    it('propagates a 401 from the retry as ApiError without a second refresh', async () => {
      const result = outcome(firstValueFrom(http.get(WALLETS_URL)));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(null, noContent);
      (await next(WALLETS_URL)).flush(notAuthenticated, unauthorized);

      expect(await result).toEqual({ error: expect.any(ApiError) });
      httpTesting.expectNone(REFRESH_URL);
    });

    it.each(['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/logout'])(
      'does not refresh when %s answers 401',
      async (url) => {
        const result = outcome(firstValueFrom(http.post(url, null)));

        httpTesting.expectOne(url).flush(notAuthenticated, unauthorized);

        expect(await result).toEqual({ error: expect.any(ApiError) });
        httpTesting.expectNone(REFRESH_URL);
      },
    );

    it.each([400, 403, 404, 500])('does not refresh on a %i response', async (status) => {
      const result = outcome(firstValueFrom(http.get(WALLETS_URL)));

      httpTesting.expectOne(WALLETS_URL).flush({}, { status, statusText: 'Error' });

      expect(await result).toEqual({ error: expect.any(ApiError) });
      httpTesting.expectNone(REFRESH_URL);
    });

    it('does not refresh for a non-API URL answering 401', async () => {
      const result = outcome(firstValueFrom(http.get('/assets/data.json')));

      httpTesting.expectOne('/assets/data.json').flush('x', unauthorized);

      const settled = await result;
      expect(settled).toEqual({ error: expect.anything() });
      expect(settled).not.toEqual({ error: expect.any(ApiError) });
      httpTesting.expectNone(REFRESH_URL);
    });

    it('does not refresh a 401 while the session is anonymous', async () => {
      session.reset();
      const result = outcome(firstValueFrom(http.get(WALLETS_URL)));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);

      expect(await result).toEqual({ error: expect.any(ApiError) });
      httpTesting.expectNone(REFRESH_URL);
    });
  });

  describe('failed refresh', () => {
    it('resets the session, fails with the ApiError and navigates to login with returnUrl', async () => {
      await authenticate();
      await router.navigateByUrl('/settings?tab=1');
      const result = outcome(firstValueFrom(http.get(WALLETS_URL)));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(invalidRefresh, unauthorized);

      const settled = await result;
      expect(settled).toEqual({ error: expect.any(ApiError) });
      expect(settled).toMatchObject({ error: { status: 401, code: 'NOT_AUTHENTICATED' } });
      expect(session.status()).toBe('anonymous');
      expect(session.user()).toBeNull();
      await vi.waitFor(() => expect(router.url).toMatch(/^\/login\?/));
      expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/settings?tab=1');
    });

    it('navigates to plain /login without returnUrl when already on /login', async () => {
      await authenticate();
      await router.navigateByUrl('/login');
      const result = outcome(firstValueFrom(http.get(WALLETS_URL)));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(invalidRefresh, unauthorized);
      await result;

      await vi.waitFor(() => expect(session.status()).toBe('anonymous'));
      expect(router.url).toBe('/login');
    });

    it('does not navigate while the session status is unknown', async () => {
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl');
      const navigate = vi.spyOn(router, 'navigate');
      const result = outcome(firstValueFrom(http.get(WALLETS_URL)));

      httpTesting.expectOne(WALLETS_URL).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(invalidRefresh, unauthorized);

      expect(await result).toEqual({ error: expect.any(ApiError) });
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});

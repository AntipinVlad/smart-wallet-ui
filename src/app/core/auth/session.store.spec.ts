import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  type TestRequest,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { isObservable } from 'rxjs';
import { ApiError } from '../api/api-error';
import type { UserResponse } from '../api/models/user/user.interfaces';
import { errorInterceptor } from '../http/error.interceptor';
import { SessionStore } from './session.store';

@Component({ template: '' })
class StubPage {}

const user: UserResponse = { id: 7, login: 'alice', timezone: 'Europe/Kyiv', language: 'uk' };
const credentials = { login: 'alice', password: 'secret-pass' };
const noContent = { status: 204, statusText: 'No Content' };
const unauthorizedBody = { error: { code: 'NOT_AUTHENTICATED', message: 'Not authenticated' } };
const unauthorized = { status: 401, statusText: 'Unauthorized' };
const invalidCredentialsBody = {
  error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' },
};
const serverErrorBody = { error: { code: 'INTERNAL_ERROR', message: 'boom' } };
const serverError = { status: 500, statusText: 'Server Error' };

function nextRequest(http: HttpTestingController, url: string): Promise<TestRequest> {
  return vi.waitFor(() => http.expectOne(url));
}

describe('SessionStore', () => {
  let store: InstanceType<typeof SessionStore>;
  let httpTesting: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    router = TestBed.inject(Router);
    router.resetConfig([
      { path: 'login', component: StubPage },
      { path: 'settings', component: StubPage },
      { path: 'wallets', component: StubPage },
      { path: '', component: StubPage },
    ]);
    store = TestBed.inject(SessionStore);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    httpTesting.verify();
  });

  async function authenticate(): Promise<void> {
    store.restore().subscribe();
    (await nextRequest(httpTesting, '/api/v1/users/me')).flush(user);
    await vi.waitFor(() => expect(store.status()).toBe('authenticated'));
  }

  async function failLogin(): Promise<void> {
    store.login({ credentials, returnUrl: '/' });
    (await nextRequest(httpTesting, '/api/v1/auth/login')).flush(
      invalidCredentialsBody,
      unauthorized,
    );
    await vi.waitFor(() => expect(store.requestStatus()).toBe('error'));
  }

  it('starts unknown, idle, without a user or error and not authenticated', () => {
    expect(store.status()).toBe('unknown');
    expect(store.user()).toBeNull();
    expect(store.requestStatus()).toBe('idle');
    expect(store.error()).toBeNull();
    expect(store.isAuthenticated()).toBe(false);
    expect(store.isLoading()).toBe(false);
  });

  describe('restore', () => {
    it('returns an Observable', () => {
      const result = store.restore();

      expect(isObservable(result)).toBe(true);
      result.subscribe();
      httpTesting.expectOne('/api/v1/users/me').flush(user);
    });

    it('authenticates with the user returned by GET /users/me and completes', async () => {
      let completed = false;
      store.restore().subscribe({ complete: () => (completed = true) });

      const req = await nextRequest(httpTesting, '/api/v1/users/me');
      expect(req.request.method).toBe('GET');
      expect(store.status()).toBe('unknown');
      req.flush(user);

      await vi.waitFor(() => expect(completed).toBe(true));
      expect(store.status()).toBe('authenticated');
      expect(store.user()).toEqual(user);
      expect(store.isAuthenticated()).toBe(true);
    });

    it('does not send a request until the Observable is subscribed', () => {
      store.restore();

      httpTesting.expectNone('/api/v1/users/me');
    });

    it('becomes anonymous and completes without erroring when the API answers 401', async () => {
      const errors: unknown[] = [];
      let completed = false;
      store.restore().subscribe({
        error: (e: unknown) => errors.push(e),
        complete: () => (completed = true),
      });
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(unauthorizedBody, unauthorized);

      await vi.waitFor(() => expect(completed).toBe(true));
      expect(errors).toEqual([]);
      expect(store.status()).toBe('anonymous');
      expect(store.user()).toBeNull();
      expect(store.isAuthenticated()).toBe(false);
    });

    it('becomes anonymous and completes without erroring on a network error', async () => {
      const errors: unknown[] = [];
      let completed = false;
      store.restore().subscribe({
        error: (e: unknown) => errors.push(e),
        complete: () => (completed = true),
      });
      (await nextRequest(httpTesting, '/api/v1/users/me')).error(new ProgressEvent('error'));

      await vi.waitFor(() => expect(completed).toBe(true));
      expect(errors).toEqual([]);
      expect(store.status()).toBe('anonymous');
      expect(store.user()).toBeNull();
    });
  });

  describe('login', () => {
    it('POSTs credentials then loads /users/me and authenticates', async () => {
      store.login({ credentials, returnUrl: '/' });

      const login = await nextRequest(httpTesting, '/api/v1/auth/login');
      expect(login.request.method).toBe('POST');
      expect(login.request.body).toEqual(credentials);
      httpTesting.expectNone('/api/v1/users/me');
      login.flush(null, noContent);
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(user);

      await vi.waitFor(() => expect(store.requestStatus()).toBe('success'));
      expect(store.status()).toBe('authenticated');
      expect(store.user()).toEqual(user);
      expect(store.error()).toBeNull();
    });

    it('is loading while the requests are in flight', async () => {
      store.login({ credentials, returnUrl: '/' });

      const login = await nextRequest(httpTesting, '/api/v1/auth/login');
      expect(store.requestStatus()).toBe('loading');
      expect(store.isLoading()).toBe(true);
      expect(store.error()).toBeNull();
      login.flush(null, noContent);
      const me = await nextRequest(httpTesting, '/api/v1/users/me');
      expect(store.isLoading()).toBe(true);
      me.flush(user);

      await vi.waitFor(() => expect(store.isLoading()).toBe(false));
    });

    it('navigates to the given returnUrl after success', async () => {
      store.login({ credentials, returnUrl: '/wallets' });
      (await nextRequest(httpTesting, '/api/v1/auth/login')).flush(null, noContent);
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(user);

      await vi.waitFor(() => expect(router.url).toBe('/wallets'));
    });

    it('navigates only after the user is loaded', async () => {
      await router.navigateByUrl('/login');
      store.login({ credentials, returnUrl: '/wallets' });
      (await nextRequest(httpTesting, '/api/v1/auth/login')).flush(null, noContent);
      const me = await nextRequest(httpTesting, '/api/v1/users/me');

      expect(router.url).toBe('/login');
      me.flush(user);
      await vi.waitFor(() => expect(router.url).toBe('/wallets'));
    });

    it('stores the ApiError of a failed login and leaves the session and url unchanged', async () => {
      await router.navigateByUrl('/login');

      await failLogin();

      const error = store.error();
      expect(error).toBeInstanceOf(ApiError);
      expect(error?.code).toBe('INVALID_CREDENTIALS');
      expect(store.isLoading()).toBe(false);
      expect(store.status()).toBe('unknown');
      expect(store.user()).toBeNull();
      expect(router.url).toBe('/login');
    });

    it('stores a failed /users/me after login and stays unauthenticated without navigating', async () => {
      await router.navigateByUrl('/login');
      store.login({ credentials, returnUrl: '/wallets' });
      (await nextRequest(httpTesting, '/api/v1/auth/login')).flush(null, noContent);
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(unauthorizedBody, unauthorized);

      await vi.waitFor(() => expect(store.requestStatus()).toBe('error'));
      expect(store.error()).toBeInstanceOf(ApiError);
      expect(store.isAuthenticated()).toBe(false);
      expect(store.user()).toBeNull();
      expect(router.url).toBe('/login');
    });

    it('stays usable after a failure and clears the error when the next call starts', async () => {
      await failLogin();

      store.login({ credentials, returnUrl: '/' });

      const login = await nextRequest(httpTesting, '/api/v1/auth/login');
      expect(store.error()).toBeNull();
      expect(store.requestStatus()).toBe('loading');
      login.flush(null, noContent);
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(user);
      await vi.waitFor(() => expect(store.requestStatus()).toBe('success'));
      expect(store.isAuthenticated()).toBe(true);
    });

    it('sends only one request when called again while loading (exhaustMap)', async () => {
      store.login({ credentials, returnUrl: '/' });
      store.login({ credentials: { login: 'bob', password: 'other-pass' }, returnUrl: '/wallets' });

      const login = await nextRequest(httpTesting, '/api/v1/auth/login');
      expect(login.request.body).toEqual(credentials);
      login.flush(null, noContent);
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(user);
      await vi.waitFor(() => expect(store.requestStatus()).toBe('success'));
      httpTesting.expectNone('/api/v1/auth/login');
    });

    it('accepts a new call after the previous one completed', async () => {
      await failLogin();

      await failLogin();

      expect(store.error()).toBeInstanceOf(ApiError);
    });
  });

  describe('register', () => {
    const body = { ...credentials, timezone: 'Europe/Kyiv', language: 'uk' } as const;

    it('creates the user, logs in with the same credentials, loads /users/me and navigates home', async () => {
      await router.navigateByUrl('/login');
      store.register(body);

      const create = await nextRequest(httpTesting, '/api/v1/users');
      expect(create.request.method).toBe('POST');
      expect(create.request.body).toEqual(body);
      expect(store.isLoading()).toBe(true);
      create.flush(user);

      const login = await nextRequest(httpTesting, '/api/v1/auth/login');
      expect(login.request.body).toEqual(credentials);
      login.flush(null, noContent);
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(user);

      await vi.waitFor(() => expect(router.url).toBe('/'));
      expect(store.requestStatus()).toBe('success');
      expect(store.status()).toBe('authenticated');
      expect(store.user()).toEqual(user);
    });

    it('stores a registration error and does not attempt to log in', async () => {
      store.register(body);
      (await nextRequest(httpTesting, '/api/v1/users')).flush(
        { error: { code: 'USER_ALREADY_EXISTS', message: 'Taken' } },
        { status: 409, statusText: 'Conflict' },
      );

      await vi.waitFor(() => expect(store.requestStatus()).toBe('error'));
      expect(store.error()?.code).toBe('USER_ALREADY_EXISTS');
      httpTesting.expectNone('/api/v1/auth/login');
      expect(store.status()).toBe('unknown');
    });

    it('stores the login error that follows a successful registration without navigating', async () => {
      await router.navigateByUrl('/login');
      store.register(body);
      (await nextRequest(httpTesting, '/api/v1/users')).flush(user);
      (await nextRequest(httpTesting, '/api/v1/auth/login')).flush(unauthorizedBody, unauthorized);

      await vi.waitFor(() => expect(store.requestStatus()).toBe('error'));
      expect(store.error()).toBeInstanceOf(ApiError);
      expect(store.isAuthenticated()).toBe(false);
      expect(router.url).toBe('/login');
    });

    it('sends only one registration when called again while loading', async () => {
      store.register(body);
      store.register({ ...body, login: 'bob' });

      const create = await nextRequest(httpTesting, '/api/v1/users');
      expect(create.request.body).toEqual(body);
      create.flush(user);
      (await nextRequest(httpTesting, '/api/v1/auth/login')).flush(null, noContent);
      (await nextRequest(httpTesting, '/api/v1/users/me')).flush(user);
      await vi.waitFor(() => expect(store.requestStatus()).toBe('success'));
    });
  });

  describe('logout', () => {
    it('POSTs /auth/logout, resets the session and navigates to /login', async () => {
      await authenticate();
      await router.navigateByUrl('/settings');

      store.logout();
      const req = await nextRequest(httpTesting, '/api/v1/auth/logout');
      expect(req.request.method).toBe('POST');
      expect(store.isLoading()).toBe(true);
      req.flush(null, noContent);

      await vi.waitFor(() => expect(router.url).toBe('/login'));
      expect(store.status()).toBe('anonymous');
      expect(store.user()).toBeNull();
      expect(store.requestStatus()).toBe('idle');
      expect(store.error()).toBeNull();
    });

    it('keeps the session, stays on the page and stores the ApiError when logout fails', async () => {
      await authenticate();
      await router.navigateByUrl('/settings');

      store.logout();
      (await nextRequest(httpTesting, '/api/v1/auth/logout')).flush(serverErrorBody, serverError);

      await vi.waitFor(() => expect(store.requestStatus()).toBe('error'));
      expect(store.error()).toBeInstanceOf(ApiError);
      expect(store.error()?.code).toBe('INTERNAL_ERROR');
      expect(store.status()).toBe('authenticated');
      expect(store.user()).toEqual(user);
      expect(router.url).toBe('/settings');
    });

    it('allows retrying after a failure and clears the error when it starts', async () => {
      await authenticate();
      await router.navigateByUrl('/settings');
      store.logout();
      (await nextRequest(httpTesting, '/api/v1/auth/logout')).flush(serverErrorBody, serverError);
      await vi.waitFor(() => expect(store.requestStatus()).toBe('error'));

      store.logout();

      const retry = await nextRequest(httpTesting, '/api/v1/auth/logout');
      expect(store.error()).toBeNull();
      retry.flush(null, noContent);
      await vi.waitFor(() => expect(router.url).toBe('/login'));
    });

    it('sends only one request when called again while loading', async () => {
      await authenticate();

      store.logout();
      store.logout();

      (await nextRequest(httpTesting, '/api/v1/auth/logout')).flush(null, noContent);
      await vi.waitFor(() => expect(store.status()).toBe('anonymous'));
    });
  });

  describe('reset', () => {
    it('clears the user, marks the session anonymous and clears the request state', async () => {
      await authenticate();
      await failLogin();

      store.reset();

      expect(store.user()).toBeNull();
      expect(store.status()).toBe('anonymous');
      expect(store.isAuthenticated()).toBe(false);
      expect(store.requestStatus()).toBe('idle');
      expect(store.error()).toBeNull();
    });
  });

  describe('clearRequest', () => {
    it('clears the error and returns to idle without touching the session', async () => {
      await authenticate();
      store.logout();
      (await nextRequest(httpTesting, '/api/v1/auth/logout')).flush(serverErrorBody, serverError);
      await vi.waitFor(() => expect(store.requestStatus()).toBe('error'));

      store.clearRequest();

      expect(store.requestStatus()).toBe('idle');
      expect(store.error()).toBeNull();
      expect(store.status()).toBe('authenticated');
      expect(store.user()).toEqual(user);
    });
  });

  it('never writes to the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    store.restore().subscribe();
    (await nextRequest(httpTesting, '/api/v1/users/me')).flush(unauthorizedBody, unauthorized);
    await vi.waitFor(() => expect(store.status()).toBe('anonymous'));
    await failLogin();

    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});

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
import { authInterceptor } from '../auth/auth.interceptor';
import { SessionStore } from '../auth/session.store';
import { errorInterceptor } from './error.interceptor';
import { API_INTERCEPTORS } from './http.config';

@Component({ template: '' })
class StubPage {}

const REFRESH_URL = '/api/v1/auth/refresh';
const ME_URL = '/api/v1/users/me';
const user = { id: 7, login: 'alice', timezone: 'Europe/Kyiv', language: 'uk' };
const unauthorized = { status: 401, statusText: 'Unauthorized' };
const noContent = { status: 204, statusText: 'No Content' };
const notAuthenticated = { error: { code: 'NOT_AUTHENTICATED', message: 'Not authenticated' } };
const invalidRefresh = { error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh' } };

describe('API_INTERCEPTORS chain', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let router: Router;
  let session: InstanceType<typeof SessionStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(API_INTERCEPTORS)),
        provideHttpClientTesting(),
      ],
    });
    router = TestBed.inject(Router);
    router.resetConfig([{ path: 'login', component: StubPage }]);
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

  it('lists errorInterceptor first (outermost) and authInterceptor second', () => {
    expect(API_INTERCEPTORS).toEqual([errorInterceptor, authInterceptor]);
  });

  it('returns data for a 401 -> refresh 204 -> retry 200 sequence', async () => {
    const result = firstValueFrom(http.get('/api/v1/wallets'));

    httpTesting.expectOne('/api/v1/wallets').flush(notAuthenticated, unauthorized);
    (await next(REFRESH_URL)).flush(null, noContent);
    (await next('/api/v1/wallets')).flush({ items: [] });

    expect(await result).toEqual({ items: [] });
  });

  it('surfaces an ApiError with the body code for a 401 -> refresh 401 sequence', async () => {
    const result = firstValueFrom(http.get('/api/v1/wallets')).then(
      () => undefined,
      (e: unknown) => e,
    );

    httpTesting.expectOne('/api/v1/wallets').flush(notAuthenticated, unauthorized);
    (await next(REFRESH_URL)).flush(invalidRefresh, unauthorized);

    const error = await result;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: 'NOT_AUTHENTICATED' });
  });

  describe('SessionStore.restore()', () => {
    it('ends anonymous without navigation when /users/me 401 and refresh 401', async () => {
      const navigateByUrl = vi.spyOn(router, 'navigateByUrl');
      const navigate = vi.spyOn(router, 'navigate');
      session.restore().subscribe();

      (await next(ME_URL)).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(invalidRefresh, unauthorized);
      await vi.waitFor(() => expect(session.status()).toBe('anonymous'));

      expect(session.status()).toBe('anonymous');
      expect(navigateByUrl).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it('authenticates when /users/me 401, refresh 204 and the retry answers 200', async () => {
      session.restore().subscribe();

      (await next(ME_URL)).flush(notAuthenticated, unauthorized);
      (await next(REFRESH_URL)).flush(null, noContent);
      (await next(ME_URL)).flush(user);
      await vi.waitFor(() => expect(session.status()).toBe('authenticated'));

      expect(session.status()).toBe('authenticated');
      expect(session.user()).toEqual(user);
    });
  });
});

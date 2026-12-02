import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom } from 'rxjs';
import { AuthApi } from './auth.api';

describe('AuthApi', () => {
  let api: AuthApi;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AuthApi);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('login POSTs the credentials to /api/v1/auth/login and completes with void', async () => {
    const body = { login: 'alice', password: 'secret-pass' };
    const result = firstValueFrom(api.login(body));

    const req = httpTesting.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(await result).toBeNull();
  });

  it('refresh POSTs an empty body to /api/v1/auth/refresh', async () => {
    const result = firstValueFrom(api.refresh());

    const req = httpTesting.expectOne('/api/v1/auth/refresh');
    expect(req.request.method).toBe('POST');
    expect(req.request.body ?? null).toBeNull();
    req.flush(null, { status: 204, statusText: 'No Content' });

    await result;
  });

  it('logout POSTs an empty body to /api/v1/auth/logout', async () => {
    const result = firstValueFrom(api.logout());

    const req = httpTesting.expectOne('/api/v1/auth/logout');
    expect(req.request.method).toBe('POST');
    expect(req.request.body ?? null).toBeNull();
    req.flush(null, { status: 204, statusText: 'No Content' });

    await result;
  });

  it('declares Observable<void> for all methods', () => {
    expectTypeOf(api.login).returns.toEqualTypeOf<Observable<void>>();
    expectTypeOf(api.refresh).returns.toEqualTypeOf<Observable<void>>();
    expectTypeOf(api.logout).returns.toEqualTypeOf<Observable<void>>();
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom } from 'rxjs';
import type { UserCreateRequest, UserResponse } from './models/user/user.interfaces';
import { UsersApi } from './users.api';

describe('UsersApi', () => {
  const user: UserResponse = { id: 1, login: 'alice', timezone: 'Europe/Kyiv', language: 'uk' };
  let api: UsersApi;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(UsersApi);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('create POSTs the body to /api/v1/users and returns the UserResponse', async () => {
    const body: UserCreateRequest = {
      login: 'alice',
      password: 'secret-pass',
      timezone: 'Europe/Kyiv',
    };
    const result = firstValueFrom(api.create(body));

    const req = httpTesting.expectOne('/api/v1/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(user);

    expect(await result).toEqual(user);
  });

  it('returns Observable<UserResponse> from create and me', () => {
    expectTypeOf(api.create).returns.toEqualTypeOf<Observable<UserResponse>>();
    expectTypeOf(api.me).returns.toEqualTypeOf<Observable<UserResponse>>();
  });

  it('me GETs /api/v1/users/me and returns the UserResponse', async () => {
    const result = firstValueFrom(api.me());

    const req = httpTesting.expectOne('/api/v1/users/me');
    expect(req.request.method).toBe('GET');
    req.flush(user);

    expect(await result).toEqual(user);
  });
});

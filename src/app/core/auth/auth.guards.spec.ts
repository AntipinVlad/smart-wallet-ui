import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  Router,
  UrlTree,
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  type GuardResult,
  type RouterStateSnapshot,
} from '@angular/router';
import { firstValueFrom, isObservable } from 'rxjs';
import type { UserResponse } from '../api/models/user/user.interfaces';
import { authGuard, guestGuard } from './auth.guards';
import { SessionStore } from './session.store';

const user: UserResponse = { id: 7, login: 'alice', timezone: 'Europe/Kyiv', language: 'uk' };

describe('auth guards', () => {
  let store: InstanceType<typeof SessionStore>;
  let httpTesting: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(SessionStore);
    httpTesting = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const route = {} as ActivatedRouteSnapshot;
  const stateFor = (url: string): RouterStateSnapshot => ({ url, root: route });

  function run(guard: CanActivateFn, url = '/wallets'): Promise<GuardResult> {
    const out = runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
      guard(route, stateFor(url)),
    );
    return isObservable(out) ? firstValueFrom(out) : Promise.resolve(out);
  }

  async function authenticate(): Promise<void> {
    store.restore().subscribe();
    (await vi.waitFor(() => httpTesting.expectOne('/api/v1/users/me'))).flush(user);
    await vi.waitFor(() => expect(store.status()).toBe('authenticated'));
  }

  function expectUrlTree(result: GuardResult): UrlTree {
    if (!(result instanceof UrlTree)) {
      throw new Error('expected the guard to return a UrlTree');
    }
    return result;
  }

  it('exports both guards as CanActivateFn', () => {
    expectTypeOf(authGuard).toEqualTypeOf<CanActivateFn>();
    expectTypeOf(guestGuard).toEqualTypeOf<CanActivateFn>();
  });

  describe('while the session status is unknown', () => {
    it.each([
      ['authGuard', authGuard],
      ['guestGuard', guestGuard],
    ])('%s does not decide until status leaves unknown', async (_name, guard) => {
      let settled = false;
      const pending = run(guard).then((r) => {
        settled = true;
        return r;
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(settled).toBe(false);

      store.reset();
      await vi.waitFor(() => expect(settled).toBe(true));
      await pending;
    });

    it('authGuard resolves true once the session becomes authenticated', async () => {
      const pending = run(authGuard);
      await authenticate();
      expect(await pending).toBe(true);
    });

    it('guestGuard resolves true once the session becomes anonymous', async () => {
      const pending = run(guestGuard);
      store.reset();
      expect(await pending).toBe(true);
    });
  });

  describe('authGuard', () => {
    it('allows an authenticated user', async () => {
      await authenticate();
      expect(await run(authGuard)).toBe(true);
    });

    it('redirects an anonymous user to /login with the attempted url as returnUrl', async () => {
      store.reset();
      const tree = expectUrlTree(await run(authGuard, '/wallets?x=1'));
      expect(router.serializeUrl(tree)).toBe('/login?returnUrl=%2Fwallets%3Fx%3D1');
    });

    it('sanitises the returnUrl (unsafe attempted url becomes /)', async () => {
      store.reset();
      const tree = expectUrlTree(await run(authGuard, '//evil.test'));
      expect(tree.queryParams['returnUrl']).toBe('/');
      expect(router.serializeUrl(tree).startsWith('/login')).toBe(true);
    });
  });

  describe('guestGuard', () => {
    it('allows an anonymous user', async () => {
      store.reset();
      expect(await run(guestGuard)).toBe(true);
    });

    it('redirects an authenticated user to /', async () => {
      await authenticate();
      const tree = expectUrlTree(await run(guestGuard, '/login'));
      expect(router.serializeUrl(tree)).toBe('/');
    });
  });
});

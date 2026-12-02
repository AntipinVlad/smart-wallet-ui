import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { SessionStore, type SessionStatus } from './core/auth/session.store';
import { ShellComponent } from './core/layout/shell/shell.component';

const FEATURES = {
  dashboard: () => import('./features/dashboard/dashboard.routes'),
  wallets: () => import('./features/wallets/wallets.routes'),
  operations: () => import('./features/operations/operations.routes'),
  analytics: () => import('./features/analytics/analytics.routes'),
  settings: () => import('./features/settings/settings.routes'),
};

describe('routes', () => {
  const shellRoute = routes.find((route) => route.component === ShellComponent);
  const authRoute = routes.find((route) => route.canActivate?.includes(guestGuard));
  const children: Route[] = shellRoute?.children ?? [];

  function navigatorFor(status: SessionStatus): Router {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: SessionStore, useValue: { status: signal<SessionStatus>(status) } },
      ],
    });
    return TestBed.inject(Router);
  }

  describe('shell', () => {
    it('renders ShellComponent at the root path', () => {
      expect(shellRoute?.path).toBe('');
    });

    it('is protected by authGuard', () => {
      expect(shellRoute?.canActivate).toEqual([authGuard]);
    });

    it('declares one lazy child per feature in navigation order', () => {
      expect(children.map((route) => route.path)).toEqual([
        '',
        'wallets',
        'operations',
        'analytics',
        'settings',
      ]);
      for (const child of children) {
        expect(child.loadChildren).toBeTypeOf('function');
      }
    });

    it.each(Object.entries(FEATURES))(
      '%s routes file default-exports a non-empty Routes array',
      async (_name, load) => {
        const module = await load();

        expect(module.default.length).toBeGreaterThan(0);
      },
    );
  });

  describe('auth pages', () => {
    it('are grouped under a parent guarded by guestGuard only', () => {
      expect(authRoute?.canActivate).toEqual([guestGuard]);
    });

    it('are loaded lazily from features/auth/auth.routes without the shell', async () => {
      expect(authRoute?.component).toBeUndefined();
      expect(authRoute?.loadChildren).toBeTypeOf('function');
      const loaded = await import('./features/auth/auth.routes');

      expect(loaded.default.map((route) => route.path)).toEqual(['login', 'register']);
      for (const route of loaded.default) {
        expect(route.component ?? route.loadComponent).toBeDefined();
      }
    });

    it('does not nest login or register under the shell', () => {
      expect(children.map((route) => route.path)).not.toContain('login');
      expect(children.map((route) => route.path)).not.toContain('register');
    });
  });

  describe('navigation for an anonymous visitor', () => {
    it('redirects the root to /login with the root as returnUrl', async () => {
      const router = navigatorFor('anonymous');

      await router.navigateByUrl('/');

      expect(router.url).toBe('/login?returnUrl=%2F');
    });

    it('redirects a protected feature to /login keeping its url as returnUrl', async () => {
      const router = navigatorFor('anonymous');

      await router.navigateByUrl('/wallets');

      expect(router.url).toBe('/login?returnUrl=%2Fwallets');
    });

    it.each(['/login', '/register'])('allows %s', async (url) => {
      const router = navigatorFor('anonymous');

      await router.navigateByUrl(url);

      expect(router.url).toBe(url);
    });

    it('ends an unknown url at /login?returnUrl=%2F', async () => {
      const router = navigatorFor('anonymous');

      await router.navigateByUrl('/definitely/not/a/page');

      expect(router.url).toBe('/login?returnUrl=%2F');
    });
  });

  describe('navigation for an authenticated user', () => {
    it('allows a protected feature', async () => {
      const router = navigatorFor('authenticated');

      await router.navigateByUrl('/wallets');

      expect(router.url).toBe('/wallets');
    });

    it.each(['/login', '/register'])('redirects %s to the root', async (url) => {
      const router = navigatorFor('authenticated');

      await router.navigateByUrl(url);

      expect(router.url).toBe('/');
    });

    it('redirects unknown urls to the root', async () => {
      const router = navigatorFor('authenticated');

      await router.navigateByUrl('/definitely/not/a/page');

      expect(router.url).toBe('/');
    });
  });
});

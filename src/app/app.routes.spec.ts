import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { ShellComponent } from './core/layout/shell/shell.component';

const FEATURES = {
  dashboard: () => import('./features/dashboard/dashboard.routes'),
  wallets: () => import('./features/wallets/wallets.routes'),
  operations: () => import('./features/operations/operations.routes'),
  analytics: () => import('./features/analytics/analytics.routes'),
  settings: () => import('./features/settings/settings.routes'),
};

describe('routes', () => {
  const shellRoute = routes.find((route) => route.path === '');
  const children: Route[] = shellRoute?.children ?? [];

  it('renders ShellComponent at the root path', () => {
    expect(shellRoute?.component).toBe(ShellComponent);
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

  it('redirects unknown urls to the root', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/definitely/not/a/page');

    expect(router.url).toBe('/');
  });
});

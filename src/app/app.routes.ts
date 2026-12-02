import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { ShellComponent } from './core/layout/shell/shell.component';

/**
 * The shell route comes first: it only matches the app URLs (an empty remaining URL or a
 * known child). An auth parent listed before it would swallow `/` (a parent with children
 * matches an empty URL), so `/login` and `/register` fall through to it instead.
 */
export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', loadChildren: () => import('./features/dashboard/dashboard.routes') },
      { path: 'wallets', loadChildren: () => import('./features/wallets/wallets.routes') },
      { path: 'operations', loadChildren: () => import('./features/operations/operations.routes') },
      { path: 'analytics', loadChildren: () => import('./features/analytics/analytics.routes') },
      { path: 'settings', loadChildren: () => import('./features/settings/settings.routes') },
    ],
  },
  {
    path: '',
    canActivate: [guestGuard],
    loadChildren: () => import('./features/auth/auth.routes'),
  },
  { path: '**', redirectTo: '' },
];

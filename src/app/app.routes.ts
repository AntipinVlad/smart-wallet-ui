import { Routes } from '@angular/router';
import { ShellComponent } from './core/layout/shell/shell.component';

export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      { path: '', loadChildren: () => import('./features/dashboard/dashboard.routes') },
      { path: 'wallets', loadChildren: () => import('./features/wallets/wallets.routes') },
      { path: 'operations', loadChildren: () => import('./features/operations/operations.routes') },
      { path: 'analytics', loadChildren: () => import('./features/analytics/analytics.routes') },
      { path: 'settings', loadChildren: () => import('./features/settings/settings.routes') },
    ],
  },
  { path: '**', redirectTo: '' },
];

import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIcon } from '@angular/material/icon';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { map } from 'rxjs';

export const NAV_COMPACT_QUERY = '(max-width: 599.98px)';
export const NAV_MEDIUM_QUERY = '(min-width: 600px) and (max-width: 1239.98px)';
export const NAV_EXPANDED_QUERY = '(min-width: 1240px)';

export type NavMode = 'bottom' | 'rail' | 'extended';

interface NavItem {
  readonly labelKey: string;
  readonly url: string;
  readonly icon: string;
  readonly exact: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { labelKey: 'nav.dashboard', url: '/', icon: 'dashboard', exact: true },
  { labelKey: 'nav.wallets', url: '/wallets', icon: 'account_balance_wallet', exact: false },
  { labelKey: 'nav.operations', url: '/operations', icon: 'receipt_long', exact: false },
  { labelKey: 'nav.analytics', url: '/analytics', icon: 'bar_chart', exact: false },
  { labelKey: 'nav.settings', url: '/settings', icon: 'settings', exact: false },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIcon, RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  selector: 'app-shell',
  styleUrl: './shell.component.css',
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  private readonly breakpoints = inject(BreakpointObserver);

  protected readonly items = NAV_ITEMS;
  protected readonly navMode = toSignal(
    this.breakpoints.observe([NAV_COMPACT_QUERY, NAV_MEDIUM_QUERY, NAV_EXPANDED_QUERY]).pipe(
      map(({ breakpoints }): NavMode => {
        if (breakpoints[NAV_EXPANDED_QUERY]) return 'extended';
        if (breakpoints[NAV_MEDIUM_QUERY]) return 'rail';
        return 'bottom';
      }),
    ),
    { initialValue: 'bottom' satisfies NavMode },
  );
  protected readonly showLabels = computed(() => this.navMode() !== 'rail');
  protected readonly showAppName = computed(() => this.navMode() === 'extended');
}

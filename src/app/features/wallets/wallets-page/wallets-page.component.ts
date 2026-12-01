import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  selector: 'app-wallets-page',
  template: '<h1>{{ "nav.wallets" | transloco }}</h1>',
})
export class WalletsPageComponent {}

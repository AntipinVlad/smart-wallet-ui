import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  selector: 'app-dashboard-page',
  template: '<h1>{{ "nav.dashboard" | transloco }}</h1>',
})
export class DashboardPageComponent {}

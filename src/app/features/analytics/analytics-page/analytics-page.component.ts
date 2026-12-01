import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  selector: 'app-analytics-page',
  template: '<h1>{{ "nav.analytics" | transloco }}</h1>',
})
export class AnalyticsPageComponent {}

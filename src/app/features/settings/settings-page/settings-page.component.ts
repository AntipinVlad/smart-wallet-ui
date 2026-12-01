import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  selector: 'app-settings-page',
  template: '<h1>{{ "nav.settings" | transloco }}</h1>',
})
export class SettingsPageComponent {}

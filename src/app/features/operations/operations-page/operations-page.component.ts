import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  selector: 'app-operations-page',
  template: '<h1>{{ "nav.operations" | transloco }}</h1>',
})
export class OperationsPageComponent {}

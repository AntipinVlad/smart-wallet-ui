import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { SessionStore } from '../../../core/auth/session.store';
import { FormErrorComponent } from '../../../core/forms/form-error.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormErrorComponent, MatButton, TranslocoPipe],
  selector: 'app-settings-page',
  template: `<h1>{{ 'nav.settings' | transloco }}</h1>
    <app-form-error [error]="session.error()" />
    <button
      mat-flat-button
      type="button"
      [disabled]="session.isLoading()"
      (click)="session.logout()"
    >
      {{ 'auth.logout' | transloco }}
    </button>`,
})
export class SettingsPageComponent {
  protected readonly session = inject(SessionStore);

  constructor() {
    this.session.clearRequest();
  }
}

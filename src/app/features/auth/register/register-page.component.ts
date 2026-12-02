import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  form,
  FormField,
  minLength,
  required,
  validate,
  validateTree,
} from '@angular/forms/signals';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatError, MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { ApiError } from '../../../core/api/api-error';
import { Language } from '../../../core/api/models/common/common.enums';
import { SessionStore } from '../../../core/auth/session.store';
import { createServerFieldErrors, mapApiError } from '../../../core/forms/api-error-form';
import { FormErrorComponent } from '../../../core/forms/form-error.component';
import { SERVER_ERROR_KIND } from '../../../core/forms/forms.constants';
import { createRetryCountdown } from '../../../core/forms/retry-countdown';
import {
  FALLBACK_ZONE,
  LOGIN_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../auth-form.constants';
import { supportedZones, toLanguage } from './register-page.helpers';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormErrorComponent,
    FormField,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatButton,
    MatError,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    MatSuffix,
    RouterLink,
    TranslocoPipe,
  ],
  selector: 'app-register-page',
  styleUrl: '../auth-page.css',
  templateUrl: './register-page.component.html',
})
export class RegisterPageComponent {
  protected readonly session = inject(SessionStore);

  protected readonly serverErrorKind = SERVER_ERROR_KIND;
  protected readonly languages: readonly Language[] = [Language.Uk, Language.En];
  protected readonly retry = createRetryCountdown();
  protected readonly formError = signal<ApiError | null>(null);
  protected readonly passwordVisible = signal(false);
  private readonly serverErrors = createServerFieldErrors();

  private readonly zones = supportedZones();
  private readonly model = signal({
    login: '',
    password: '',
    timezone: this.defaultZone(),
    language: toLanguage(inject(TranslocoService).getActiveLang()),
  });
  protected readonly account = form(this.model, (path) => {
    validateTree(path, () => this.serverErrors.active());
    required(path.login, { message: 'auth.errors.loginRequired' });
    validate(path.login, ({ value }) =>
      value().length > LOGIN_MAX_LENGTH
        ? { kind: 'loginMaxLength', message: 'auth.errors.loginMaxLength' }
        : undefined,
    );
    required(path.password, { message: 'auth.errors.passwordRequired' });
    minLength(path.password, PASSWORD_MIN_LENGTH, { message: 'auth.errors.passwordMinLength' });
    validate(path.password, ({ value }) =>
      value().length > PASSWORD_MAX_LENGTH
        ? { kind: 'passwordMaxLength', message: 'auth.errors.passwordMaxLength' }
        : undefined,
    );
    required(path.timezone, { message: 'auth.errors.timezoneRequired' });
    validate(path.timezone, ({ value }) =>
      value() === '' || this.zones.includes(value())
        ? undefined
        : { kind: 'timezoneInvalid', message: 'auth.errors.timezoneInvalid' },
    );
  });

  protected readonly filteredZones = computed(() => {
    const needle = this.model().timezone.toLowerCase();
    return this.zones.filter((zone) => zone.toLowerCase().includes(needle));
  });

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  constructor() {
    this.session.clearRequest();
    effect(() => {
      const error = this.session.error();
      if (error) {
        this.showError(error);
      }
    });
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (this.retry.active()) {
      return;
    }
    this.formError.set(null);
    this.serverErrors.clear();
    if (this.account().invalid()) {
      this.account().markAsTouched();
      this.account().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    const { login, password, timezone, language } = this.model();
    this.session.register({ login, password, timezone, language });
  }

  private showError(error: ApiError): void {
    const { fieldErrors, formError } = mapApiError(error, this.account);
    this.formError.set(formError);
    if (error.retryAfter !== null) {
      this.retry.start(error.retryAfter);
    }
    this.serverErrors.set(fieldErrors);
  }

  private defaultZone(): string {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return this.zones.includes(resolved) ? resolved : FALLBACK_ZONE;
  }
}

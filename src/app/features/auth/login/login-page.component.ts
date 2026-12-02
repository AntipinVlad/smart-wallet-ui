import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  effect,
  inject,
  input,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { form, FormField, required, validate, validateTree } from '@angular/forms/signals';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatError, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import type { ApiError } from '../../../core/api/api-error';
import { sanitizeReturnUrl } from '../../../core/auth/return-url';
import { SessionStore } from '../../../core/auth/session.store';
import { createServerFieldErrors, mapApiError } from '../../../core/forms/api-error-form';
import { FormErrorComponent } from '../../../core/forms/form-error.component';
import { SERVER_ERROR_KIND } from '../../../core/forms/forms.constants';
import { createRetryCountdown } from '../../../core/forms/retry-countdown';
import { LOGIN_MAX_LENGTH } from '../auth-form.constants';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormErrorComponent,
    FormField,
    MatButton,
    MatError,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatInput,
    MatLabel,
    MatSuffix,
    RouterLink,
    TranslocoPipe,
  ],
  selector: 'app-login-page',
  styleUrl: '../auth-page.css',
  templateUrl: './login-page.component.html',
})
export class LoginPageComponent {
  protected readonly session = inject(SessionStore);

  /** Bound from the `returnUrl` query parameter. */
  readonly returnUrl = input<string | undefined>();

  protected readonly serverErrorKind = SERVER_ERROR_KIND;
  protected readonly retry = createRetryCountdown();
  protected readonly formError = signal<ApiError | null>(null);
  protected readonly passwordVisible = signal(false);
  private readonly serverErrors = createServerFieldErrors();

  private readonly model = signal({ login: '', password: '' });
  protected readonly credentials = form(this.model, (path) => {
    validateTree(path, () => this.serverErrors.active());
    required(path.login, { message: 'auth.errors.loginRequired' });
    validate(path.login, ({ value }) =>
      value().length > LOGIN_MAX_LENGTH
        ? { kind: 'loginMaxLength', message: 'auth.errors.loginMaxLength' }
        : undefined,
    );
    required(path.password, { message: 'auth.errors.passwordRequired' });
  });

  private readonly injector = inject(Injector);

  constructor() {
    this.session.clearRequest();
    effect(() => {
      const error = this.session.error();
      if (error) {
        this.showError(error);
      }
    });
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (this.retry.active()) {
      return;
    }
    this.formError.set(null);
    this.serverErrors.clear();
    if (this.credentials().invalid()) {
      this.credentials().markAsTouched();
      this.credentials().errorSummary()[0]?.fieldTree().focusBoundControl();
      return;
    }
    const { login, password } = this.model();
    this.session.login({
      credentials: { login, password },
      returnUrl: runInInjectionContext(this.injector, () => sanitizeReturnUrl(this.returnUrl())),
    });
  }

  private showError(error: ApiError): void {
    const { fieldErrors, formError } = mapApiError(error, this.credentials);
    this.formError.set(formError);
    if (error.retryAfter !== null) {
      this.retry.start(error.retryAfter);
    }
    this.serverErrors.set(fieldErrors);
  }
}

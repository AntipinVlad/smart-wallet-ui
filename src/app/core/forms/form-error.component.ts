import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { ApiError } from '../api/api-error';
import { ErrorCode } from '../api/models/error/error.enums';
import { describeApiError } from './api-error-form';

/** Polite live region for a form-level `ApiError`; always rendered, empty without an error. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-live': 'polite' },
  imports: [TranslocoPipe],
  selector: 'app-form-error',
  template: `@let d = description();
    @if (d) {
      @if (retrySeconds() > 0) {
        {{ 'auth.rateLimited' | transloco: { seconds: retrySeconds() } }}
      } @else if (d.key) {
        {{ d.key | transloco }}
      } @else {
        {{ d.message }}
      }
      @if (d.requestId) {
        {{ 'auth.requestId' | transloco: { requestId: d.requestId } }}
      }
    }`,
})
export class FormErrorComponent {
  readonly error = input<ApiError | null>(null);
  /** Seconds left of a rate-limit countdown; replaces the generic message while above zero. */
  readonly countdown = input(0);

  protected readonly description = computed(() => {
    const error = this.error();
    return error ? describeApiError(error) : null;
  });
  protected readonly retrySeconds = computed(() =>
    this.error()?.code === ErrorCode.RATE_LIMIT_EXCEEDED ? this.countdown() : 0,
  );
}

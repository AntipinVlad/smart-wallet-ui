import { signal, untracked } from '@angular/core';
import type { FieldTree, ValidationError } from '@angular/forms/signals';
import type { ApiError } from '../api/api-error';
import { ErrorCode } from '../api/models/error/error.enums';
import {
  BODY_PREFIX,
  KNOWN_CODES,
  MIN_SERVER_ERROR_STATUS,
  SERVER_ERROR_KIND,
} from './forms.constants';
import { fieldByName, serverError } from './forms.helpers';

export interface MappedApiError {
  /** Field-level errors; return them from the `submit` action. */
  fieldErrors: ValidationError.WithOptionalFieldTree[];
  /** Everything that cannot be shown next to a field. */
  formError: ApiError | null;
}

export interface ApiErrorDescription {
  /** `errors.<CODE>` i18n key, `null` for a code the client does not know. */
  key: string | null;
  /** Raw backend message, only for unknown codes. */
  message: string | null;
  /** Only for 5xx responses. */
  requestId: string | null;
}

/** Splits an `ApiError` into errors bound to form fields and an error for the form as a whole. */
export function mapApiError<TModel extends object>(
  error: ApiError,
  form: FieldTree<TModel>,
): MappedApiError {
  if (error.code === ErrorCode.USER_ALREADY_EXISTS) {
    const login = fieldByName(form, 'login');
    return login
      ? { fieldErrors: [serverError(login, error.code, `errors.${error.code}`)], formError: null }
      : { fieldErrors: [], formError: error };
  }
  if (error.code !== ErrorCode.VALIDATION_ERROR || error.details.length === 0) {
    return { fieldErrors: [], formError: error };
  }
  const fieldErrors: ValidationError.WithOptionalFieldTree[] = [];
  for (const detail of error.details) {
    const name = detail.field.startsWith(BODY_PREFIX)
      ? detail.field.slice(BODY_PREFIX.length)
      : detail.field;
    const field = fieldByName(form, name);
    if (!field) {
      return { fieldErrors: [], formError: error };
    }
    fieldErrors.push(serverError(field, SERVER_ERROR_KIND, detail.message));
  }
  return { fieldErrors, formError: null };
}

/** Describes how to present an `ApiError`: translated by code, raw message only as a last resort. */
export function describeApiError(error: ApiError): ApiErrorDescription {
  const known = KNOWN_CODES.includes(error.code);
  return {
    key: known ? `errors.${error.code}` : null,
    message: known ? null : error.message,
    requestId: error.status >= MIN_SERVER_ERROR_STATUS ? error.requestId : null,
  };
}

export interface ServerFieldErrors {
  /** Replaces the held errors; each one is remembered together with the field value it answered. */
  set(errors: readonly ValidationError.WithOptionalFieldTree[]): void;
  clear(): void;
  /** For `validateTree`: held errors whose field still has the value they were reported for. */
  active(): ValidationError.WithOptionalFieldTree[];
}

interface HeldError {
  error: ValidationError.WithOptionalFieldTree;
  value: unknown;
}

/**
 * Holds server-reported field errors outside the form so that they neither block the next submit
 * nor survive an edit of their field (errors returned from a `submit` action do both).
 */
export function createServerFieldErrors(): ServerFieldErrors {
  const held = signal<readonly HeldError[]>([]);
  return {
    set(errors): void {
      held.set(
        errors.flatMap((error) =>
          error.fieldTree ? [{ error, value: untracked(error.fieldTree().value) }] : [],
        ),
      );
    },
    clear(): void {
      held.set([]);
    },
    active(): ValidationError.WithOptionalFieldTree[] {
      return held()
        .filter(({ error, value }) => error.fieldTree?.().value() === value)
        .map(({ error }) => error);
    },
  };
}

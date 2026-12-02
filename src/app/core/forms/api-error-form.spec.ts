import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, submit } from '@angular/forms/signals';
import { ApiError, type ApiErrorInit } from '../api/api-error';
import type { ErrorCode } from '../api/models/error/error.enums';
import { describeApiError, mapApiError, type MappedApiError } from './api-error-form';

function apiError(code: ErrorCode | 'NETWORK_ERROR', extra: Partial<ApiErrorInit> = {}): ApiError {
  return new ApiError({
    status: 400,
    code,
    message: 'Backend message',
    details: [],
    retryAfter: null,
    requestId: null,
    ...extra,
  });
}

describe('mapApiError', () => {
  function setup() {
    const model = signal({ login: '', password: '' });
    return TestBed.runInInjectionContext(() => form(model));
  }

  async function map(error: ApiError) {
    const credentials = setup();
    let mapped: MappedApiError | undefined;
    await submit(credentials, async () => {
      mapped = mapApiError(error, credentials);
      return mapped.fieldErrors;
    });
    return { mapped, credentials };
  }

  it('maps USER_ALREADY_EXISTS to the login field and leaves no form-level error', async () => {
    const { mapped, credentials } = await map(apiError('USER_ALREADY_EXISTS', { status: 409 }));

    expect(credentials.login().errors()).toHaveLength(1);
    expect(credentials.login().invalid()).toBe(true);
    expect(credentials.password().errors()).toHaveLength(0);
    expect(mapped?.formError).toBeNull();
  });

  it('maps a VALIDATION_ERROR detail to the field after stripping the "body." prefix', async () => {
    const { mapped, credentials } = await map(
      apiError('VALIDATION_ERROR', {
        status: 422,
        details: [{ field: 'body.password', message: 'String should have at least 8 characters' }],
      }),
    );

    expect(
      credentials
        .password()
        .errors()
        .map((e) => e.message),
    ).toEqual(['String should have at least 8 characters']);
    expect(credentials.login().errors()).toHaveLength(0);
    expect(mapped?.formError).toBeNull();
  });

  it('maps details of several fields at once', async () => {
    const { credentials } = await map(
      apiError('VALIDATION_ERROR', {
        status: 422,
        details: [
          { field: 'body.login', message: 'login problem' },
          { field: 'body.password', message: 'password problem' },
        ],
      }),
    );

    expect(credentials.login().errors()).toHaveLength(1);
    expect(credentials.password().errors()).toHaveLength(1);
  });

  it('turns a VALIDATION_ERROR detail for an unknown field into a form-level error', async () => {
    const error = apiError('VALIDATION_ERROR', {
      status: 422,
      details: [{ field: 'body.nickname', message: 'unknown field' }],
    });

    const { mapped, credentials } = await map(error);

    expect(mapped?.formError).toBe(error);
    expect(credentials.login().errors()).toHaveLength(0);
    expect(credentials.password().errors()).toHaveLength(0);
  });

  it.each([
    'INVALID_CREDENTIALS',
    'RATE_LIMIT_EXCEEDED',
    'INTERNAL_ERROR',
    'NETWORK_ERROR',
  ] as const)('keeps %s as a form-level error without field errors', async (code) => {
    const error = apiError(code);

    const { mapped, credentials } = await map(error);

    expect(mapped?.formError).toBe(error);
    expect(mapped?.fieldErrors).toEqual([]);
    expect(credentials.login().errors()).toHaveLength(0);
  });
});

describe('describeApiError', () => {
  it.each(['INVALID_CREDENTIALS', 'USER_ALREADY_EXISTS', 'RATE_LIMIT_EXCEEDED'] as const)(
    'uses the errors.%s i18n key and no raw message for a known code',
    (code) => {
      expect(describeApiError(apiError(code))).toEqual({
        key: `errors.${code}`,
        message: null,
        requestId: null,
      });
    },
  );

  it('never exposes the raw message for NETWORK_ERROR', () => {
    const description = describeApiError(
      apiError('NETWORK_ERROR', { status: 0, message: 'Http failure response for /api/v1/x: 0' }),
    );

    expect(description).toEqual({ key: 'errors.NETWORK_ERROR', message: null, requestId: null });
  });

  it('falls back to the raw message for a code the client does not know', () => {
    const unknown = new ApiError({
      status: 418,
      code: 'TEAPOT' as ErrorCode,
      message: 'I am a teapot',
      details: [],
      retryAfter: null,
      requestId: null,
    });

    expect(describeApiError(unknown)).toEqual({
      key: null,
      message: 'I am a teapot',
      requestId: null,
    });
  });

  it('exposes the request id for a 5xx error', () => {
    const description = describeApiError(
      apiError('INTERNAL_ERROR', { status: 500, requestId: 'req-42' }),
    );

    expect(description.key).toBe('errors.INTERNAL_ERROR');
    expect(description.requestId).toBe('req-42');
  });

  it('hides the request id for a non-5xx error', () => {
    const description = describeApiError(
      apiError('INVALID_CREDENTIALS', { status: 401, requestId: 'req-43' }),
    );

    expect(description.requestId).toBeNull();
  });
});

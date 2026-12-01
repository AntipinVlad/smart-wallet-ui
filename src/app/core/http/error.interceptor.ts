import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { ApiError, ApiErrorInit } from '../api/api-error';
import { ErrorCode } from '../api/models/error/error.enums';
import type { ErrorDetail } from '../api/models/error/error.interfaces';

const API_PREFIX = '/api/';

const errorCodes: readonly string[] = Object.values(ErrorCode);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && errorCodes.includes(value);
}

function isErrorDetail(value: unknown): value is ErrorDetail {
  return (
    isRecord(value) && typeof value['field'] === 'string' && typeof value['message'] === 'string'
  );
}

function parseRetryAfter(header: string | null): number | null {
  if (header === null || !/^\d+$/.test(header.trim())) {
    return null;
  }
  return Number(header);
}

function toApiError(response: HttpErrorResponse): ApiError {
  const base = {
    status: response.status,
    details: [],
    retryAfter: parseRetryAfter(response.headers.get('Retry-After')),
    requestId: response.headers.get('X-Request-ID'),
  };

  if (response.status === 0) {
    return new ApiError({ ...base, code: 'NETWORK_ERROR', message: response.message });
  }

  const fallback: ApiErrorInit = {
    ...base,
    code: ErrorCode.HTTP_ERROR,
    message: response.statusText,
  };
  const body: unknown = response.error;
  const error = isRecord(body) ? body['error'] : undefined;
  if (!isRecord(error) || !isErrorCode(error['code']) || typeof error['message'] !== 'string') {
    return new ApiError(fallback);
  }

  const details = Array.isArray(error['details']) ? error['details'].filter(isErrorDetail) : [];
  return new ApiError({ ...base, code: error['code'], message: error['message'], details });
}

export const errorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((error: unknown) =>
      throwError(() =>
        req.url.includes(API_PREFIX) && error instanceof HttpErrorResponse
          ? toApiError(error)
          : error,
      ),
    ),
  );

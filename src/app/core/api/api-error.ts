import type { ErrorCode } from './models/error/error.enums';
import type { ErrorDetail } from './models/error/error.interfaces';

export interface ApiErrorInit {
  status: number;
  code: ErrorCode | 'NETWORK_ERROR';
  message: string;
  details: ErrorDetail[];
  retryAfter: number | null;
  requestId: string | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR';
  readonly details: ErrorDetail[];
  readonly retryAfter: number | null;
  readonly requestId: string | null;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.retryAfter = init.retryAfter;
    this.requestId = init.requestId;
  }
}

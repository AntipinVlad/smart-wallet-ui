import type { ErrorCode } from './error.enums';

// ---- Errors (schemas/error.py) ----
// ErrorDetail
export interface ErrorDetail {
  field: string;
  message: string;
}
// ErrorBody
export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details?: ErrorDetail[] | null;
}
// ErrorResponse
export interface ErrorResponse {
  error: ErrorBody;
}

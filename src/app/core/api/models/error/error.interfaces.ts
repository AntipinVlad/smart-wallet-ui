import type { ErrorCode } from './error.enums';

// ---- Errors (schemas/error.py) ----
/** @schema ErrorDetail */
export interface ErrorDetail {
  field: string;
  message: string;
}
/** @schema ErrorBody */
export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details?: ErrorDetail[] | null;
}
/** @schema ErrorResponse */
export interface ErrorResponse {
  error: ErrorBody;
}

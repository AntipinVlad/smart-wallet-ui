import { ErrorCode } from './error.enums';

describe('ErrorCode', () => {
  it('lists exactly the error codes from the backend contract', () => {
    expect(Object.values(ErrorCode).sort()).toEqual(
      [
        'NOT_AUTHENTICATED',
        'INVALID_CREDENTIALS',
        'INVALID_REFRESH_TOKEN',
        'WALLET_NOT_FOUND',
        'NOT_FOUND',
        'METHOD_NOT_ALLOWED',
        'USER_ALREADY_EXISTS',
        'WALLET_ALREADY_EXISTS',
        'INSUFFICIENT_FUNDS',
        'VALIDATION_ERROR',
        'OPERATION_NOT_RECOGNIZED',
        'INVALID_PERIOD',
        'RATE_LIMIT_EXCEEDED',
        'INTERNAL_ERROR',
        'EXCHANGE_RATE_NOT_FOUND',
        'AI_INVALID_RESPONSE',
        'EXCHANGE_SERVICE_UNAVAILABLE',
        'AI_SERVICE_UNAVAILABLE',
        'DATABASE_UNAVAILABLE',
        'HTTP_ERROR',
      ].sort(),
    );
  });

  it('keeps UPPER_SNAKE keys equal to their values', () => {
    for (const [key, value] of Object.entries(ErrorCode)) {
      expect(value).toBe(key);
    }
  });
});

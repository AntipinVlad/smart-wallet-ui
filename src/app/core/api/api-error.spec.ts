import { ApiError } from './api-error';
import { ErrorCode } from './models/error/error.enums';

describe('ApiError', () => {
  it('is an Error subclass exposing its fields', () => {
    const error = new ApiError({
      status: 404,
      code: ErrorCode.WALLET_NOT_FOUND,
      message: 'Wallet not found',
      details: [],
      retryAfter: null,
      requestId: 'r1',
    });

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(404);
    expect(error.code).toBe('WALLET_NOT_FOUND');
    expect(error.message).toBe('Wallet not found');
    expect(error.details).toEqual([]);
    expect(error.retryAfter).toBeNull();
    expect(error.requestId).toBe('r1');
  });
});

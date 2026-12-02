import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../api/api-error';
import { errorInterceptor } from './error.interceptor';

interface FailureOptions {
  status: number;
  statusText?: string;
  headers?: Record<string, string>;
}

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  function rejection(url: string): Promise<unknown> {
    return firstValueFrom(http.get(url)).then(
      () => {
        throw new Error('expected request to fail');
      },
      (e: unknown) => e,
    );
  }

  async function failWith(
    url: string,
    body: object | string,
    opts: FailureOptions,
  ): Promise<ApiError> {
    const result = rejection(url);
    httpTesting.expectOne(url).flush(body, {
      status: opts.status,
      statusText: opts.statusText ?? 'Error',
      headers: opts.headers,
    });
    const error = await result;
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }

  it('passes successful responses through unchanged', async () => {
    const result = firstValueFrom(http.get('/api/v1/wallets'));
    httpTesting.expectOne('/api/v1/wallets').flush({ ok: true });

    expect(await result).toEqual({ ok: true });
  });

  it('copies status, code, message and details from the error body', async () => {
    const details = [{ field: 'body.login', message: 'too short' }];
    const error = await failWith(
      '/api/v1/auth/register',
      { error: { code: 'VALIDATION_ERROR', message: 'Invalid', details } },
      { status: 422 },
    );

    expect(error.status).toBe(422);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.message).toBe('Invalid');
    expect(error.details).toEqual(details);
  });

  it('defaults details to an empty array', async () => {
    const error = await failWith(
      '/api/v1/wallets/1',
      { error: { code: 'WALLET_NOT_FOUND', message: 'Wallet not found' } },
      { status: 404 },
    );

    expect(error.details).toEqual([]);
  });

  it('reads the request id from X-Request-ID', async () => {
    const error = await failWith(
      '/api/v1/wallets/1',
      { error: { code: 'WALLET_NOT_FOUND', message: 'm' } },
      { status: 404, headers: { 'X-Request-ID': 'req-123' } },
    );

    expect(error.requestId).toBe('req-123');
  });

  it('sets requestId to null without X-Request-ID', async () => {
    const error = await failWith(
      '/api/v1/wallets/1',
      { error: { code: 'WALLET_NOT_FOUND', message: 'm' } },
      { status: 404 },
    );

    expect(error.requestId).toBeNull();
  });

  it('parses Retry-After seconds on 429', async () => {
    const error = await failWith(
      '/api/v1/wallets',
      { error: { code: 'RATE_LIMIT_EXCEEDED', message: 'slow down' } },
      { status: 429, headers: { 'Retry-After': '30' } },
    );

    expect(error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(error.retryAfter).toBe(30);
  });

  it('sets retryAfter to null when the header is missing', async () => {
    const error = await failWith(
      '/api/v1/wallets',
      { error: { code: 'RATE_LIMIT_EXCEEDED', message: 'slow down' } },
      { status: 429 },
    );

    expect(error.retryAfter).toBeNull();
  });

  it('sets retryAfter to null when the header is not numeric', async () => {
    const error = await failWith(
      '/api/v1/wallets',
      { error: { code: 'RATE_LIMIT_EXCEEDED', message: 'slow down' } },
      { status: 429, headers: { 'Retry-After': 'soon' } },
    );

    expect(error.retryAfter).toBeNull();
  });

  it('maps a network failure to NETWORK_ERROR with status 0', async () => {
    const result = rejection('/api/v1/wallets');
    httpTesting.expectOne('/api/v1/wallets').error(new ProgressEvent('error'));

    const error = await result;
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('NETWORK_ERROR');
    expect((error as ApiError).status).toBe(0);
  });

  it('maps a non-JSON body to HTTP_ERROR keeping status and status text', async () => {
    const error = await failWith('/api/v1/wallets', '<html>Bad Gateway</html>', {
      status: 502,
      statusText: 'Bad Gateway',
    });

    expect(error.code).toBe('HTTP_ERROR');
    expect(error.status).toBe(502);
    expect(error.message).toBe('Bad Gateway');
  });

  it('maps an unexpected JSON shape to HTTP_ERROR', async () => {
    const error = await failWith(
      '/api/v1/wallets',
      { detail: 'nope' },
      { status: 500, statusText: 'Internal Server Error' },
    );

    expect(error.code).toBe('HTTP_ERROR');
    expect(error.status).toBe(500);
    expect(error.message).toBe('Internal Server Error');
  });

  it('maps an unknown code string to HTTP_ERROR', async () => {
    const error = await failWith(
      '/api/v1/wallets',
      { error: { code: 'SOMETHING_NEW', message: 'm' } },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(error.code).toBe('HTTP_ERROR');
    expect(error.status).toBe(400);
    expect(error.message).toBe('Bad Request');
  });

  it('does not normalise failures of requests outside /api/', async () => {
    const result = rejection('/i18n/en.json');
    httpTesting
      .expectOne('/i18n/en.json')
      .flush('missing', { status: 404, statusText: 'Not Found' });

    expect(await result).not.toBeInstanceOf(ApiError);
  });

  it('does not normalise failures of URLs that only contain /api/ in the middle', async () => {
    const result = rejection('/i18n/api/x.json');
    httpTesting
      .expectOne('/i18n/api/x.json')
      .flush('missing', { status: 404, statusText: 'Not Found' });

    expect(await result).not.toBeInstanceOf(ApiError);
  });
});

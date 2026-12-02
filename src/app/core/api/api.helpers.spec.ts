import { API_BASE_URL } from './api.constants';
import { isApiRequest } from './api.helpers';

describe('api constants', () => {
  it('uses /api/v1 as the API base', () => {
    expect(API_BASE_URL).toBe('/api/v1');
  });
});

describe('isApiRequest', () => {
  it.each(['/api/v1/users/me', '/api/v1/auth/login', '/api/health'])('is true for %s', (url) => {
    expect(isApiRequest(url)).toBe(true);
  });

  it.each(['/i18n/api/x.json', '/i18n/en.json', '/api', '/apis/v1', 'https://x.test/foo/api/y'])(
    'is false for %s',
    (url) => {
      expect(isApiRequest(url)).toBe(false);
    },
  );
});

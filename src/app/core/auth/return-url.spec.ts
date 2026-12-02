import { TestBed } from '@angular/core/testing';
import { sanitizeReturnUrl } from './return-url';

describe('sanitizeReturnUrl', () => {
  function sanitize(url: string | null | undefined): string {
    return TestBed.runInInjectionContext(() => sanitizeReturnUrl(url));
  }

  describe('rejected values fall back to /', () => {
    it.each([
      ['absolute https URL', 'https://evil.test'],
      ['protocol-relative URL', '//evil.test'],
      ['backslash host', '/\\evil.test'],
      ['encoded slash host', '/%2F/evil.test'],
      ['javascript scheme', 'javascript:alert(1)'],
      ['leading space', ' /wallets'],
      ['leading tab', '\t/wallets'],
      ['leading newline', '\n/wallets'],
      ['leading control char', '\u0001/wallets'],
      ['empty string', ''],
      ['/login', '/login'],
      ['/login with query', '/login?x=1'],
      ['/register', '/register'],
      ['/register traversal', '/register/..'],
    ])('%s', (_name, input) => {
      expect(sanitize(input)).toBe('/');
    });

    it('null', () => {
      expect(sanitize(null)).toBe('/');
    });

    it('undefined', () => {
      expect(sanitize(undefined)).toBe('/');
    });
  });

  describe('accepted values are returned unchanged', () => {
    it.each(['/', '/wallets', '/wallets?x=1', '/operations?type=expense&page=2'])('%s', (input) => {
      expect(sanitize(input)).toBe(input);
    });
  });
});

import en from '../../../../public/i18n/en.json';
import uk from '../../../../public/i18n/uk.json';

const AUTH_KEYS = [
  'loginTitle',
  'registerTitle',
  'loginLabel',
  'passwordLabel',
  'timezoneLabel',
  'languageLabel',
  'signIn',
  'createAccount',
  'showPassword',
  'hidePassword',
  'toRegister',
  'toLogin',
  'logout',
  'requestId',
  'rateLimited',
  'languages.en',
  'languages.uk',
  'errors.loginRequired',
  'errors.loginMaxLength',
  'errors.passwordRequired',
  'errors.passwordMinLength',
  'errors.passwordMaxLength',
  'errors.timezoneRequired',
  'errors.timezoneInvalid',
];

function lookup(tree: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      tree,
    );
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]).sort();
}

function leafKeys(tree: unknown): string[] {
  return Object.entries((tree ?? {}) as Record<string, unknown>)
    .flatMap(([key, value]) =>
      typeof value === 'object' && value !== null
        ? leafKeys(value).map((child) => `${key}.${child}`)
        : [key],
    )
    .sort();
}

describe('auth i18n keys', () => {
  describe.each([
    ['en', en],
    ['uk', uk],
  ])('%s', (_lang, dictionary) => {
    it.each(AUTH_KEYS)('defines a non-empty auth.%s', (key) => {
      const value = lookup(dictionary, `auth.${key}`);

      expect(typeof value).toBe('string');
      expect((value as string).trim()).not.toBe('');
    });

    it('interpolates the remaining seconds in auth.rateLimited', () => {
      expect(placeholders(String(lookup(dictionary, 'auth.rateLimited')))).toEqual(['seconds']);
    });

    it('interpolates the request id in auth.requestId', () => {
      expect(placeholders(String(lookup(dictionary, 'auth.requestId')))).toEqual(['requestId']);
    });
  });

  it('keeps the same auth keys in en and uk', () => {
    expect(leafKeys(lookup(uk, 'auth'))).toEqual(leafKeys(lookup(en, 'auth')));
  });
});

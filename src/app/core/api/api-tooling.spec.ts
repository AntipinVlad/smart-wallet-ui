import pkg from '../../../../package.json';
import proxy from '../../../../proxy.conf.json';
import en from '../../../../public/i18n/en.json';
import uk from '../../../../public/i18n/uk.json';
import { ErrorCode } from './models/error/error.enums';

type Targets = Record<string, { target: string }>;
type Strings = Record<string, string>;

describe('dev proxy config', () => {
  it('proxies /api to the backend on :8000', () => {
    expect((proxy as Targets)['/api']?.target).toBe('http://localhost:8000');
  });

  it('does not proxy /openapi.json', () => {
    expect(Object.keys(proxy)).not.toContain('/openapi.json');
  });
});

describe('no api code generation tooling', () => {
  const sections = [
    ['dependencies', pkg.dependencies],
    ['devDependencies', pkg.devDependencies],
  ] as const;

  it.each(sections)('openapi-typescript is not in %s', (_name, deps) => {
    expect(Object.keys(deps as Strings)).not.toContain('openapi-typescript');
  });

  it('has no overrides entry for openapi-typescript', () => {
    const overrides = (pkg as { overrides?: Record<string, unknown> }).overrides ?? {};

    expect(Object.keys(overrides)).not.toContain('openapi-typescript');
  });

  it('has no api:generate script', () => {
    expect(Object.keys(pkg.scripts as Strings)).not.toContain('api:generate');
  });
});

describe('error translations', () => {
  const keys: string[] = [...Object.values(ErrorCode), 'NETWORK_ERROR'];

  it.each([
    ['en', en],
    ['uk', uk],
  ])('%s has a non-empty errors.<CODE> for every code', (lang, translation) => {
    const errors = (translation as { errors?: Strings }).errors ?? {};

    for (const key of keys) {
      expect(errors[key], `${lang}: errors.${key}`).toBeTruthy();
    }
  });
});

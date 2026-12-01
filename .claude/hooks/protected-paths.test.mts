import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PROTECTED_TEST_PATHS, isProtected } from './protected-paths.mts';

describe('PROTECTED_TEST_PATHS', () => {
  it('lists exactly the protected test globs', () => {
    assert.deepEqual(
      [...PROTECTED_TEST_PATHS],
      [
        '**/*.spec.ts',
        '**/*.spec.mts',
        '**/*.test.mts',
        'e2e/**',
        'src/test-setup.ts',
        'tsconfig.spec.json',
        'playwright.config.ts',
      ],
    );
  });
});

describe('isProtected', () => {
  const protectedPaths = [
    'a.spec.ts',
    'src/app/core/a.spec.ts',
    'scripts/leak-check.test.mts',
    '.claude/hooks/guard-tests.test.mts',
    'src/tool.spec.mts',
    'e2e/login.spec.ts',
    'e2e/fixtures/accounts.json',
    'src/test-setup.ts',
    'tsconfig.spec.json',
    'playwright.config.ts',
  ];
  const unprotectedPaths = [
    'src/app/app.ts',
    'src/app/a.spec.tsx',
    'src/app/test-setup.ts',
    'tsconfig.json',
    'docs/e2e.md',
    'scripts/leak-check.mts',
    'package.json',
  ];

  for (const path of protectedPaths) {
    it(`protects ${path}`, () => {
      assert.equal(isProtected(path), true);
    });
  }

  for (const path of unprotectedPaths) {
    it(`does not protect ${path}`, () => {
      assert.equal(isProtected(path), false);
    });
  }
});

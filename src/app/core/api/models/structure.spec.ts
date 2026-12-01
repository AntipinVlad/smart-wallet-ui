/// <reference types="node" />
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const apiDir = join(process.cwd(), 'src', 'app', 'core', 'api');
const domains = ['common', 'auth', 'user', 'wallet', 'operation', 'analytics', 'error'];

describe('api models structure', () => {
  it('no longer has the monolithic api.types.ts', () => {
    expect(existsSync(join(apiDir, 'api.types.ts'))).toBe(false);
  });

  it('has the per-domain model files', () => {
    const expected = [
      'common/common.enums.ts',
      'common/common.interfaces.ts',
      'auth/auth.interfaces.ts',
      'user/user.interfaces.ts',
      'wallet/wallet.interfaces.ts',
      'operation/operation.enums.ts',
      'operation/operation.interfaces.ts',
      'operation/operation.types.ts',
      'analytics/analytics.enums.ts',
      'analytics/analytics.interfaces.ts',
      'error/error.enums.ts',
      'error/error.interfaces.ts',
    ];
    for (const file of expected) {
      expect(existsSync(join(apiDir, 'models', file)), file).toBe(true);
    }
  });

  it('has no barrel index files', () => {
    for (const dir of ['models', ...domains.map((d) => `models/${d}`)]) {
      const indexes = readdirSync(join(apiDir, dir)).filter((f) => f.startsWith('index.'));
      expect(indexes, dir).toEqual([]);
    }
  });
});

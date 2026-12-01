import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(import.meta.dirname, '..');

function readText(rel: string): string {
  return readFileSync(join(root, rel), 'utf8');
}

function asRecord(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === 'object' && value !== null && !Array.isArray(value));
  return Object.fromEntries(Object.entries(value));
}

function asArray(value: unknown): unknown[] {
  assert.ok(Array.isArray(value));
  return value;
}

const FORMAT_GLOBS =
  '"{src,e2e,scripts}/**/*.{ts,mts,html,scss,css,json}" ".claude/hooks/**/*.mts" playwright.config.ts';

describe('AC-1: package.json scripts', () => {
  const scripts = asRecord(asRecord(JSON.parse(readText('package.json')))['scripts']);

  it('format writes with the shared glob set', () => {
    assert.equal(scripts['format'], `prettier --write ${FORMAT_GLOBS}`);
  });

  it('format:check checks with the shared glob set', () => {
    assert.equal(scripts['format:check'], `prettier --check ${FORMAT_GLOBS}`);
  });

  it('defines tooling:typecheck against tsconfig.tooling.json', () => {
    assert.equal(scripts['tooling:typecheck'], 'tsc -p tsconfig.tooling.json');
  });

  it('defines leak:check running scripts/leak-check.mts', () => {
    assert.match(String(scripts['leak:check']), /scripts\/leak-check\.mts/);
  });

  it('defines test:tooling as node --test over hooks and scripts tests', () => {
    const script = String(scripts['test:tooling']);
    assert.match(script, /^node .*--test/);
    assert.ok(script.includes('.claude/hooks/**/*.test.mts'), script);
    assert.ok(script.includes('scripts/**/*.test.mts'), script);
  });
});

describe('AC-2: CI lint job', () => {
  const ci = readText('.github/workflows/ci.yml');
  const start = ci.indexOf('\n  lint:');
  const end = ci.indexOf('\n  test:');
  const lintJob = ci.slice(start, end);
  const runs = [...lintJob.matchAll(/^\s*-\s*run:\s*(.+?)\s*$/gm)].map((m) => m[1]);

  it('contains a lint job', () => {
    assert.ok(start >= 0 && end > start);
  });

  it('runs format:check right after npm run lint', () => {
    const lintIndex = runs.indexOf('npm run lint');
    assert.ok(lintIndex >= 0, runs.join('\n'));
    assert.equal(runs[lintIndex + 1], 'npm run format:check');
  });

  it('runs tooling:typecheck, leak:check and test:tooling', () => {
    for (const step of [
      'npm run tooling:typecheck',
      'npm run leak:check',
      'npm run test:tooling',
    ]) {
      assert.ok(runs.includes(step), `${step} missing in: ${runs.join(' | ')}`);
    }
  });
});

describe('AC-10: .claude/settings.json', () => {
  const settings = asRecord(JSON.parse(readText('.claude/settings.json')));

  interface Handler {
    type?: unknown;
    command?: unknown;
    args?: unknown;
    timeout?: unknown;
    onFailure?: unknown;
  }

  function findHandler(event: string, script: string) {
    const groups = asArray(asRecord(settings['hooks'])[event]).map(asRecord);
    for (const group of groups) {
      for (const raw of asArray(group['hooks'])) {
        const handler: Handler = asRecord(raw);
        const args = asArray(handler.args);
        if (args.includes(`\${CLAUDE_PROJECT_DIR}/.claude/hooks/${script}`)) {
          return { group, handler };
        }
      }
    }
    assert.fail(`no ${event} hook for ${script}`);
  }

  it('contains only $schema and hooks', () => {
    assert.deepEqual(Object.keys(settings).sort(), ['$schema', 'hooks']);
  });

  it('has no permissions or env key', () => {
    assert.ok(!('permissions' in settings));
    assert.ok(!('env' in settings));
  });

  it('registers guard-tests as a fail-open PreToolUse hook (no onFailure) on Edit|Write', () => {
    const { group, handler } = findHandler('PreToolUse', 'guard-tests.mts');
    assert.equal(group['matcher'], 'Edit|Write');
    assert.equal(handler.type, 'command');
    assert.equal(handler.command, 'node');
    assert.ok(!('onFailure' in handler));
  });

  it('registers format-lint as a PostToolUse hook on Edit|Write with a 30 s timeout', () => {
    const { group, handler } = findHandler('PostToolUse', 'format-lint.mts');
    assert.equal(group['matcher'], 'Edit|Write');
    assert.equal(handler.type, 'command');
    assert.equal(handler.command, 'node');
    assert.equal(handler.timeout, 30);
    assert.ok(!('onFailure' in handler));
  });
});

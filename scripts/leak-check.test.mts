import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

const script = join(import.meta.dirname, 'leak-check.mts');

let repo = '';

function write(rel: string, content: string) {
  const full = join(repo, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function git(...args: string[]) {
  const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}

function leakCheck() {
  const result = spawnSync(process.execPath, [script], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: repo },
  });
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` };
}

function expectLeak(rel: string, content: string, expectedLocation: string) {
  write(rel, content);
  const { status, output } = leakCheck();
  assert.equal(status, 1, output);
  assert.ok(output.includes(expectedLocation), output);
}

function expectClean(rel: string, content: string) {
  write(rel, content);
  const { status, output } = leakCheck();
  assert.equal(status, 0, output);
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'leak-check-'));
  git('init', '-q');
  write('CLAUDE.md', '# Project\n');
  write('README.md', '# Readme\n');
  write('.claude/agents/a.md', 'clean agent\n');
  git('add', '.');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe('leak-check: clean repo', () => {
  it('exits 0 when nothing leaks', () => {
    const { status } = leakCheck();
    assert.equal(status, 0);
  });

  it('allows loopback 127.0.0.1', () => {
    expectClean('.claude/agents/a.md', 'proxy at 127.0.0.1\n');
  });

  it('allows the anthropic noreply address', () => {
    expectClean('.claude/agents/a.md', 'Co-Authored-By: Claude <noreply@anthropic.com>\n');
  });

  it('allows github noreply addresses', () => {
    expectClean('.claude/agents/a.md', '12345+someone@users.noreply.github.com\n');
  });

  it('does not scan files outside .claude, CLAUDE.md and README.md', () => {
    write('src/app/a.ts', 'const mail = "dev@example.com";\n');
    const { status } = leakCheck();
    assert.equal(status, 0);
  });
});

describe('leak-check: patterns (reports file:line, exits 1)', () => {
  it('flags a Windows user path', () => {
    expectLeak(
      '.claude/agents/a.md',
      'line one\nsee C:\\Users\\someone\\x\n',
      '.claude/agents/a.md:2',
    );
  });

  it('flags a macOS user path', () => {
    expectLeak('CLAUDE.md', 'open /Users/someone/x\n', 'CLAUDE.md:1');
  });

  it('flags a Linux home path', () => {
    expectLeak('README.md', 'ok\nok\ncd /home/someone/x\n', 'README.md:3');
  });

  it('flags an e-mail address', () => {
    expectLeak('.claude/agents/a.md', 'contact dev@example.com\n', '.claude/agents/a.md:1');
  });

  it('flags a ghp_ token', () => {
    expectLeak('.claude/agents/a.md', `token ghp_${'x'.repeat(30)}\n`, '.claude/agents/a.md:1');
  });

  it('flags a github_pat_ token', () => {
    expectLeak(
      '.claude/agents/a.md',
      `token github_pat_${'x'.repeat(30)}\n`,
      '.claude/agents/a.md:1',
    );
  });

  it('flags an sk- token', () => {
    expectLeak('.claude/agents/a.md', `key sk-${'x'.repeat(30)}\n`, '.claude/agents/a.md:1');
  });

  it('flags an IPv4 address other than 127.0.0.1', () => {
    expectLeak('.claude/agents/a.md', 'host 192.168.1.20\n', '.claude/agents/a.md:1');
  });

  it('flags private-backend stack terms', () => {
    for (const term of ['fastapi', 'pydantic', 'redis']) {
      write('.claude/agents/a.md', `uses ${term}\n`);
      const { status, output } = leakCheck();
      assert.equal(status, 1, term);
      assert.ok(output.includes('.claude/agents/a.md:1'), output);
    }
  });

  it('scans untracked, not yet git-added files under .claude', () => {
    expectLeak(
      '.claude/hooks/new.mts',
      'const mail = "dev@example.com";\n',
      '.claude/hooks/new.mts:1',
    );
  });

  it('reports every offending location', () => {
    write('CLAUDE.md', 'dev@example.com\n');
    write('README.md', 'x\n/home/someone\n');
    const { status, output } = leakCheck();
    assert.equal(status, 1);
    assert.ok(output.includes('CLAUDE.md:1'), output);
    assert.ok(output.includes('README.md:2'), output);
  });
});

describe('leak-check: .claude/settings.json', () => {
  const projectDirArg = '${CLAUDE_PROJECT_DIR}/.claude/hooks/guard-tests.mts';

  function settings(hook: Record<string, unknown>, extra: Record<string, unknown> = {}) {
    return JSON.stringify({
      $schema: 'https://json.schemastore.org/claude-code-settings.json',
      hooks: { PreToolUse: [{ matcher: 'Edit|Write', hooks: [{ type: 'command', ...hook }] }] },
      ...extra,
    });
  }

  it('accepts hooks whose args start with ${CLAUDE_PROJECT_DIR}', () => {
    expectClean('.claude/settings.json', settings({ command: 'node', args: [projectDirArg] }));
  });

  it('fails when settings.json has an env key', () => {
    write(
      '.claude/settings.json',
      settings({ command: 'node', args: [projectDirArg] }, { env: { SOME_VAR: '1' } }),
    );
    const { status, output } = leakCheck();
    assert.equal(status, 1, output);
    assert.match(output, /settings\.json/);
  });

  it('fails on an absolute args path that does not start with ${CLAUDE_PROJECT_DIR}', () => {
    write('.claude/settings.json', settings({ command: 'node', args: ['/opt/tools/guard.mts'] }));
    const { status, output } = leakCheck();
    assert.equal(status, 1, output);
    assert.match(output, /settings\.json/);
  });

  it('fails on a Windows absolute args path', () => {
    write('.claude/settings.json', settings({ command: 'node', args: ['D:\\tools\\guard.mts'] }));
    const { status, output } = leakCheck();
    assert.equal(status, 1, output);
    assert.match(output, /settings\.json/);
  });

  it('fails on an absolute command path', () => {
    write(
      '.claude/settings.json',
      settings({ command: '/usr/local/bin/node', args: [projectDirArg] }),
    );
    const { status, output } = leakCheck();
    assert.equal(status, 1, output);
    assert.match(output, /settings\.json/);
  });
});

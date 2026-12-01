import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

const script = join(import.meta.dirname, 'test-snapshot.mts');

let repo = '';
let taskDir = '';

function write(rel: string, content: string) {
  const full = join(repo, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function git(...args: string[]) {
  const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}

function snapshot(mode: 'record' | 'verify') {
  const result = spawnSync(process.execPath, [script, mode, taskDir], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: repo },
  });
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` };
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'snap-repo-'));
  taskDir = mkdtempSync(join(tmpdir(), 'snap-task-'));
  git('init', '-q');
  write('.gitignore', 'src/ignored.spec.ts\n');
  write('src/app/a.spec.ts', 'tracked spec v1\n');
  write('src/app/app.ts', 'production v1\n');
  write('e2e/login.spec.ts', 'e2e v1\n');
  write('tsconfig.spec.json', '{}\n');
  write('src/ignored.spec.ts', 'ignored v1\n');
  git('add', 'src/app/a.spec.ts', 'src/app/app.ts', '.gitignore');
  write('src/app/untracked.spec.ts', 'untracked v1\n');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
  rmSync(taskDir, { recursive: true, force: true });
});

describe('test-snapshot record', () => {
  it('writes red-snapshot.json into the task dir and exits 0', () => {
    const { status } = snapshot('record');
    assert.equal(status, 0);
    assert.ok(existsSync(join(taskDir, 'red-snapshot.json')));
  });
});

describe('test-snapshot verify', () => {
  it('exits 0 when nothing protected changed', () => {
    snapshot('record');
    const { status } = snapshot('verify');
    assert.equal(status, 0);
  });

  it('ignores changes to non-protected files', () => {
    snapshot('record');
    write('src/app/app.ts', 'production v2\n');
    assert.equal(snapshot('verify').status, 0);
  });

  it('ignores git-ignored protected files', () => {
    snapshot('record');
    write('src/ignored.spec.ts', 'ignored v2\n');
    assert.equal(snapshot('verify').status, 0);
  });

  it('exits 1 and lists a changed tracked spec', () => {
    snapshot('record');
    write('src/app/a.spec.ts', 'tracked spec v2\n');
    const { status, output } = snapshot('verify');
    assert.equal(status, 1);
    assert.match(output, /changed/i);
    assert.ok(output.includes('src/app/a.spec.ts'), output);
  });

  it('exits 1 and lists a changed untracked spec', () => {
    snapshot('record');
    write('src/app/untracked.spec.ts', 'untracked v2\n');
    const { status, output } = snapshot('verify');
    assert.equal(status, 1);
    assert.ok(output.includes('src/app/untracked.spec.ts'), output);
  });

  it('exits 1 and lists a newly added protected file', () => {
    snapshot('record');
    write('e2e/fixtures/new.json', '{}\n');
    const { status, output } = snapshot('verify');
    assert.equal(status, 1);
    assert.match(output, /added/i);
    assert.ok(output.includes('e2e/fixtures/new.json'), output);
  });

  it('exits 1 and lists a removed protected file', () => {
    snapshot('record');
    rmSync(join(repo, 'tsconfig.spec.json'));
    const { status, output } = snapshot('verify');
    assert.equal(status, 1);
    assert.match(output, /removed/i);
    assert.ok(output.includes('tsconfig.spec.json'), output);
  });

  it('reports a snapshot entry with an empty hash as changed', () => {
    snapshot('record');
    const file = join(taskDir, 'red-snapshot.json');
    const parsed: { files: Record<string, string> } = JSON.parse(readFileSync(file, 'utf8'));
    parsed.files['src/app/a.spec.ts'] = '';
    writeFileSync(file, JSON.stringify(parsed));
    const { status, output } = snapshot('verify');
    assert.equal(status, 1);
    assert.match(output, /changed/i);
    assert.ok(output.includes('src/app/a.spec.ts'), output);
  });

  it('reports a protected file whose hash cannot be computed as changed', () => {
    snapshot('record');
    rmSync(join(repo, 'src/app/a.spec.ts'));
    mkdirSync(join(repo, 'src/app/a.spec.ts'));
    const { status, output } = snapshot('verify');
    assert.equal(status, 1, output);
    assert.ok(output.includes('src/app/a.spec.ts'), output);
  });

  it('exits non-zero when no snapshot was recorded', () => {
    const { status, output } = snapshot('verify');
    assert.notEqual(status, 0);
    assert.doesNotMatch(output, /ERR_MODULE_NOT_FOUND/);
    assert.match(output, /red-snapshot.json/);
  });

  it('accepts a re-recorded snapshot after tests were changed', () => {
    snapshot('record');
    write('src/app/a.spec.ts', 'tracked spec v2\n');
    snapshot('record');
    assert.equal(snapshot('verify').status, 0);
  });
});

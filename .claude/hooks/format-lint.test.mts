import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

const script = join(import.meta.dirname, 'format-lint.mts');

let project = '';

function write(rel: string, content: string) {
  const full = join(project, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
  return full;
}

function run(filePath: string) {
  const result = spawnSync(process.execPath, [script], {
    input: JSON.stringify({
      tool_name: 'Write',
      tool_input: { file_path: filePath },
    }),
    cwd: project,
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: project },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function parseJson(stdout: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(stdout);
  assert.ok(typeof parsed === 'object' && parsed !== null);
  return Object.fromEntries(Object.entries(parsed));
}

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'format-lint-'));
  write('.prettierrc', '{ "singleQuote": true }\n');
  write(
    'eslint.config.mjs',
    "export default [{ files: ['**/*.ts', '**/*.mts'], rules: { 'no-debugger': 'error' } }];\n",
  );
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

describe('format-lint hook', () => {
  it('reformats a misformatted file and reports it via additionalContext', () => {
    const file = write('src/app/a.ts', 'export const a   =   "x"\n');
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    assert.equal(readFileSync(file, 'utf8'), "export const a = 'x';\n");
    assert.ok(stdout.includes('file was reformatted by prettier; re-read before editing'), stdout);
  });

  it('accepts a Windows-style backslash path inside the project', () => {
    const file = write('src/app/a.ts', 'export const a   =   1\n');
    const { status } = run(file.replaceAll('/', '\\'));
    assert.equal(status, 0);
    assert.equal(readFileSync(file, 'utf8'), 'export const a = 1;\n');
  });

  it('stays silent for an already formatted, lint-clean file', () => {
    const file = write('src/app/a.ts', 'export const a = 1;\n');
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    assert.equal(stdout.trim(), '');
  });

  it('blocks with the ESLint output when ESLint reports errors', () => {
    const file = write('src/app/a.ts', 'debugger;\n');
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    const output = parseJson(stdout);
    assert.equal(output['decision'], 'block');
    assert.match(String(output['reason']), /no-debugger/);
  });

  it('truncates the block reason to 8000 characters', () => {
    const file = write('src/app/a.ts', 'debugger;\n'.repeat(800));
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    const output = parseJson(stdout);
    assert.equal(output['decision'], 'block');
    assert.ok(String(output['reason']).length <= 8000);
    assert.ok(String(output['reason']).length > 0);
  });

  it('runs ESLint on .html files and surfaces errors as a block', () => {
    write(
      'eslint.config.mjs',
      "export default [{ files: ['**/*.html'], rules: { 'no-debugger': 'error' } }];\n",
    );
    const file = write('src/app/a.html', '<div></div>\n');
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    const output = parseJson(stdout);
    assert.equal(output['decision'], 'block');
    assert.match(String(output['reason']), /\S/);
  });

  it('runs ESLint on .mts files too', () => {
    const file = write('scripts/tool.mts', 'debugger;\n');
    const { stdout } = run(file);
    assert.equal(parseJson(stdout)['decision'], 'block');
  });

  it('reports a prettier parse error in reason without crashing', () => {
    const file = write('src/app/a.ts', 'const = ;\n');
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    const output = parseJson(stdout);
    assert.equal(output['decision'], 'block');
    assert.match(String(output['reason']), /\S/);
  });

  it('formats json files without running ESLint', () => {
    const file = write('src/data.json', '{"a":1}\n');
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    assert.equal(readFileSync(file, 'utf8'), '{ "a": 1 }\n');
    assert.ok(!stdout.includes('"decision"'), stdout);
  });

  it('ignores files that do not match the format globs', () => {
    const file = write('docs/notes.md', 'text   with   spaces\n');
    const { status, stdout } = run(file);
    assert.equal(status, 0);
    assert.equal(stdout.trim(), '');
    assert.equal(readFileSync(file, 'utf8'), 'text   with   spaces\n');
  });

  it('ignores files outside the project', () => {
    const outside = mkdtempSync(join(tmpdir(), 'format-lint-outside-'));
    try {
      const file = join(outside, 'a.ts');
      writeFileSync(file, 'export const a   =   1\n');
      const { status, stdout } = run(file);
      assert.equal(status, 0);
      assert.equal(stdout.trim(), '');
      assert.equal(readFileSync(file, 'utf8'), 'export const a   =   1\n');
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

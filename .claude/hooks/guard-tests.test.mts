import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const script = join(import.meta.dirname, 'guard-tests.mts');
// Synthetic project dir in Windows notation: the hook must normalise backslashes itself.
const projectDir = 'C:\\Work\\project';

interface HookInput {
  agent_type?: string;
  tool_name: string;
  tool_input: { file_path: string };
}

function run(input: HookInput | string) {
  const result = spawnSync(process.execPath, [script], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function edit(filePath: string, agentType?: string): HookInput {
  return {
    ...(agentType === undefined ? {} : { agent_type: agentType }),
    tool_name: 'Edit',
    tool_input: { file_path: filePath },
  };
}

describe('guard-tests hook: fail-open on unusable input', () => {
  it('exits 0 with a warning on empty stdin', () => {
    const { status, stderr } = run('');
    assert.equal(status, 0);
    assert.match(stderr, /\S/);
  });

  it('exits 0 with a warning on malformed JSON', () => {
    const { status, stderr } = run('{ not json');
    assert.equal(status, 0);
    assert.match(stderr, /\S/);
  });

  it('exits 0 with a warning when tool_input.file_path is missing', () => {
    const { status, stderr } = run(
      JSON.stringify({ agent_type: 'implementer', tool_name: 'Edit', tool_input: {} }),
    );
    assert.equal(status, 0);
    assert.match(stderr, /\S/);
  });
});

describe('guard-tests hook', () => {
  it('blocks implementer editing a spec file given as a Windows absolute path', () => {
    const { status, stderr } = run(edit('C:\\Work\\project\\src\\app\\a.spec.ts', 'implementer'));
    assert.equal(status, 2);
    assert.ok(
      stderr.includes(
        'Protected test file src/app/a.spec.ts: tests are the contract — report to the orchestrator instead of editing.',
      ),
      stderr,
    );
  });

  it('blocks implementer editing a spec file given as a forward-slash absolute path', () => {
    const { status } = run(edit('C:/Work/project/src/app/a.spec.ts', 'implementer'));
    assert.equal(status, 2);
  });

  it('blocks implementer on Write to e2e files', () => {
    const { status, stderr } = run({
      agent_type: 'implementer',
      tool_name: 'Write',
      tool_input: { file_path: 'C:\\Work\\project\\e2e\\fixtures\\a.json' },
    });
    assert.equal(status, 2);
    assert.ok(stderr.includes('Protected test file e2e/fixtures/a.json'), stderr);
  });

  it('blocks implementer on test infrastructure files', () => {
    for (const rel of ['src\\test-setup.ts', 'tsconfig.spec.json', 'playwright.config.ts']) {
      const { status } = run(edit(`C:\\Work\\project\\${rel}`, 'implementer'));
      assert.equal(status, 2, rel);
    }
  });

  it('allows implementer to edit production files', () => {
    const { status, stderr } = run(edit('C:\\Work\\project\\src\\app\\app.ts', 'implementer'));
    assert.equal(status, 0);
    assert.equal(stderr, '');
  });

  it('allows the main session (no agent_type) to edit a spec file', () => {
    const { status } = run(edit('C:\\Work\\project\\src\\app\\a.spec.ts'));
    assert.equal(status, 0);
  });

  it('allows the test-writer agent to edit a spec file', () => {
    const { status } = run(edit('C:\\Work\\project\\src\\app\\a.spec.ts', 'test-writer'));
    assert.equal(status, 0);
  });

  it('allows any other agent to edit a spec file', () => {
    const { status } = run(edit('C:\\Work\\project\\src\\app\\a.spec.ts', 'architect'));
    assert.equal(status, 0);
  });

  it('ignores protected-looking paths outside the repo', () => {
    const { status } = run(edit('D:\\Elsewhere\\src\\a.spec.ts', 'implementer'));
    assert.equal(status, 0);
  });

  it('does not treat a sibling directory sharing the repo prefix as inside the repo', () => {
    const { status } = run(edit('C:\\Work\\project-other\\a.spec.ts', 'implementer'));
    assert.equal(status, 0);
  });
});

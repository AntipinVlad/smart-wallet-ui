import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

const cli = join(import.meta.dirname, 'cli.mts');

let dir = '';

function runCli(file: string) {
  const result = spawnSync(process.execPath, [cli, file], {
    encoding: 'utf8',
    env: { ...process.env, API_OPENAPI_URL: '' },
  });
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` };
}

function fileWith(name: string, content: string) {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'api-contract-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('api-contract cli: input errors exit 2', () => {
  it('exits 2 for a missing file and tells the user how to recover', () => {
    const { status, output } = runCli(join(dir, 'missing.json'));
    assert.equal(status, 2, output);
    assert.match(output, /npm start|file/i);
  });

  it('exits 2 for malformed JSON', () => {
    const { status, output } = runCli(fileWith('bad.json', '{ not json'));
    assert.equal(status, 2, output);
  });

  it('exits 2 when the document has no components.schemas', () => {
    const { status, output } = runCli(fileWith('empty.json', JSON.stringify({ openapi: '3.1.0' })));
    assert.equal(status, 2, output);
  });
});

describe('api-contract cli: drift exits 1', () => {
  it('exits 1 and names a schema that has no @schema tag in the models', () => {
    const document = {
      openapi: '3.1.0',
      components: { schemas: { SyntheticOrphan: { type: 'object', properties: {} } } },
    };
    const { status, output } = runCli(fileWith('doc.json', JSON.stringify(document)));
    assert.equal(status, 1, output);
    assert.match(output, /SyntheticOrphan/);
  });
});

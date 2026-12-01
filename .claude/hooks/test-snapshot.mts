// Usage: node test-snapshot.mts record|verify <TASK_DIR>
// Records a hash of every protected test file (tracked and untracked, not git-ignored) when the
// tests are accepted (Red), and verifies after Green that none was added, removed or changed.
// Exit codes: 0 ok, 1 differences found, 2 usage error or missing snapshot.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isProtected } from './protected-paths.mts';

const SNAPSHOT_FILE = 'red-snapshot.json';

interface Snapshot {
  version: 1;
  files: Record<string, string>;
}

function fail(message: string, code: number): never {
  console.error(message);
  process.exit(code);
}

function git(root: string, args: string[], input?: string): string {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', input });
  if (result.status !== 0) {
    fail(`git ${args.join(' ')} failed: ${result.stderr}`, 2);
  }
  return result.stdout;
}

/** `unhashable` lists protected paths git cannot hash (e.g. a directory in place of a file). */
function currentHashes(root: string): { hashes: Record<string, string>; unhashable: string[] } {
  const listed = git(root, ['ls-files', '-co', '--exclude-standard', '-z']).split('\0');
  const paths = [...new Set(listed)]
    .filter((path) => path !== '' && isProtected(path) && existsSync(join(root, path)))
    .sort();
  const hashes: Record<string, string> = {};
  const unhashable: string[] = [];
  for (const path of paths) {
    const result = spawnSync('git', ['hash-object', '--', path], { cwd: root, encoding: 'utf8' });
    const hash = result.stdout.trim();
    if (result.status === 0 && hash !== '') {
      hashes[path] = hash;
    } else {
      unhashable.push(path);
    }
  }
  return { hashes, unhashable };
}

function readSnapshot(file: string): Record<string, string> {
  if (!existsSync(file)) {
    fail(`No ${SNAPSHOT_FILE} at ${file}: run "record" first.`, 2);
  }
  const parsed: Snapshot = JSON.parse(readFileSync(file, 'utf8'));
  return parsed.files;
}

const [mode, taskDirArg] = process.argv.slice(2);
if ((mode !== 'record' && mode !== 'verify') || taskDirArg === undefined) {
  fail('Usage: test-snapshot.mts record|verify <TASK_DIR>', 2);
}

const root = process.env['CLAUDE_PROJECT_DIR'] ?? process.cwd();
const taskDir = resolve(root, taskDirArg);
const snapshotPath = join(taskDir, SNAPSHOT_FILE);
const { hashes: current, unhashable } = currentHashes(root);

if (mode === 'record') {
  if (unhashable.length > 0) {
    fail(`Cannot hash protected files: ${unhashable.join(', ')}`, 2);
  }
  mkdirSync(taskDir, { recursive: true });
  const snapshot: Snapshot = { version: 1, files: current };
  writeFileSync(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`Recorded ${Object.keys(current).length} protected files in ${SNAPSHOT_FILE}.`);
} else {
  const recorded = readSnapshot(snapshotPath);
  const lines: string[] = [];
  for (const path of Object.keys(current)) {
    if (!(path in recorded)) {
      lines.push(`added: ${path}`);
    } else if (recorded[path] !== current[path]) {
      lines.push(`changed: ${path}`);
    }
  }
  for (const path of unhashable) {
    lines.push(`changed: ${path} (cannot be hashed)`);
  }
  for (const path of Object.keys(recorded)) {
    if (!(path in current) && !unhashable.includes(path)) {
      lines.push(`removed: ${path}`);
    }
  }
  if (lines.length > 0) {
    console.error(`Protected test files differ from ${SNAPSHOT_FILE}:\n${lines.join('\n')}`);
    process.exit(1);
  }
  console.log(`OK: ${Object.keys(current).length} protected files unchanged.`);
}

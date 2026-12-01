// PostToolUse hook (Edit|Write): prettier --write, then ESLint for ts/mts/html files.
// Always exits 0; ESLint/prettier problems are reported as {"decision":"block","reason":...}.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toRepoRelative } from './protected-paths.mts';

const MAX_REASON_LENGTH = 8000;
const REFORMATTED_MESSAGE = 'file was reformatted by prettier; re-read before editing';

// Mirrors FORMAT_GLOBS in package.json.
const FORMAT_PATTERNS = [
  /^(?:src|e2e|scripts)\/.+\.(?:ts|mts|html|scss|css|json)$/,
  /^\.claude\/hooks\/.+\.mts$/,
  /^playwright\.config\.ts$/,
];
const LINT_PATTERN = /\.(?:ts|mts|html)$/;

// Tools come from the repo that contains this hook; they run in the project directory.
const toolsRoot = join(import.meta.dirname, '..', '..');
const prettierBin = join(toolsRoot, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
const eslintBin = join(toolsRoot, 'node_modules', 'eslint', 'bin', 'eslint.js');

function runTool(bin: string, args: string[], cwd: string, target: string) {
  const result = spawnSync(process.execPath, [bin, ...args, target], { cwd, encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}`.trim() };
}

interface HookInput {
  tool_input?: { file_path?: string };
}

const input: HookInput = JSON.parse(readFileSync(0, 'utf8'));
const filePath = input.tool_input?.file_path;
const projectDir = process.env['CLAUDE_PROJECT_DIR'] ?? process.cwd();
const relPath = typeof filePath === 'string' ? toRepoRelative(filePath, projectDir) : null;

if (relPath !== null && FORMAT_PATTERNS.some((pattern) => pattern.test(relPath))) {
  const absolute = join(projectDir, relPath);

  const before = readFileSync(absolute, 'utf8');
  const prettier = runTool(prettierBin, ['--write'], projectDir, relPath);
  const problems: string[] = [];
  let reformatted = false;

  if (prettier.status === 0) {
    reformatted = readFileSync(absolute, 'utf8') !== before;
  } else {
    problems.push(prettier.output || 'prettier failed');
  }

  if (problems.length === 0 && LINT_PATTERN.test(relPath)) {
    const eslint = runTool(eslintBin, [], projectDir, relPath);
    if (eslint.status !== 0) {
      problems.push(eslint.output || 'eslint failed');
    }
  }

  const output: Record<string, unknown> = {};
  if (problems.length > 0) {
    output['decision'] = 'block';
    output['reason'] = problems.join('\n').slice(0, MAX_REASON_LENGTH);
  }
  if (reformatted) {
    output['hookSpecificOutput'] = {
      hookEventName: 'PostToolUse',
      additionalContext: REFORMATTED_MESSAGE,
    };
  }
  if (Object.keys(output).length > 0) {
    console.log(JSON.stringify(output));
  }
}

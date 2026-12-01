// PreToolUse hook (Edit|Write): the implementer agent must not edit protected test files.
// Advisory only (Bash can bypass it); `test-snapshot.mts verify` is authoritative.
import { readFileSync } from 'node:fs';
import { isProtected, toRepoRelative } from './protected-paths.mts';

interface HookInput {
  agent_type?: string;
  tool_input?: { file_path?: string };
}

// Fail open: unusable input or an internal error warns on stderr and allows the edit.
// The snapshot verification in the checks stage remains authoritative.
function findBlockedPath(): string | null {
  const input: HookInput = JSON.parse(readFileSync(0, 'utf8'));
  const filePath = input.tool_input?.file_path;
  if (typeof filePath !== 'string') {
    console.error('guard-tests: no tool_input.file_path in hook input; not checking.');
    return null;
  }
  if (input.agent_type !== 'implementer') {
    return null;
  }
  const projectDir = process.env['CLAUDE_PROJECT_DIR'] ?? process.cwd();
  const relPath = toRepoRelative(filePath, projectDir);
  return relPath !== null && isProtected(relPath) ? relPath : null;
}

let blocked: string | null = null;
try {
  blocked = findBlockedPath();
} catch (error) {
  console.error(`guard-tests: could not evaluate hook input (${String(error)}); not blocking.`);
}

if (blocked !== null) {
  console.error(
    `Protected test file ${blocked}: tests are the contract — report to the orchestrator instead of editing.`,
  );
  process.exit(2);
}

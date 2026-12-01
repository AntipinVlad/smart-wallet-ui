// Scans AI-process files in this public repo for personal data and machine-specific values.
// Scope: git-tracked and to-be-tracked files under .claude/, plus CLAUDE.md and README.md.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface LeakPattern {
  name: string;
  regex: RegExp;
  allowed?: (match: string) => boolean;
}

const ALLOWED_EMAILS = /^(?:noreply@anthropic\.com|.+@users\.noreply\.github\.com)$/;

export const LEAK_PATTERNS: readonly LeakPattern[] = [
  { name: 'Windows user path', regex: /[A-Za-z]:\\Users/g },
  { name: 'macOS user path', regex: /\/Users\//g },
  { name: 'Linux home path', regex: /\/home\//g },
  {
    name: 'e-mail address',
    regex: /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/g,
    allowed: (match) => ALLOWED_EMAILS.test(match),
  },
  { name: 'GitHub token', regex: /\bghp_[A-Za-z0-9]{20,}/g },
  { name: 'GitHub fine-grained token', regex: /\bgithub_pat_[A-Za-z0-9_]{20,}/g },
  { name: 'secret key (sk-)', regex: /\bsk-[A-Za-z0-9_-]{10,}/g },
  {
    name: 'IPv4 address',
    regex: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
    allowed: (match) => match === '127.0.0.1',
  },
  {
    name: 'private-backend stack term',
    regex: /\b(?:fastapi|python|pydantic|uvicorn|alembic|redis|openai)\b/gi,
  },
];

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAbsolutePath(value: string): boolean {
  return /^(?:[A-Za-z]:[\\/]|\/)/.test(value);
}

function checkSettings(text: string): string[] {
  let settings: unknown;
  try {
    settings = JSON.parse(text);
  } catch {
    return ['.claude/settings.json: not valid JSON'];
  }
  if (!isObject(settings)) {
    return ['.claude/settings.json: not a JSON object'];
  }
  const problems: string[] = [];
  if ('env' in settings) {
    problems.push('.claude/settings.json: must not contain an "env" key');
  }
  const events = isObject(settings['hooks']) ? Object.values(settings['hooks']) : [];
  for (const groups of events) {
    for (const group of Array.isArray(groups) ? groups : []) {
      const handlers: unknown = isObject(group) ? group['hooks'] : undefined;
      for (const handler of Array.isArray(handlers) ? handlers : []) {
        if (!isObject(handler)) {
          continue;
        }
        const args: unknown = handler['args'];
        const values = [handler['command'], ...(Array.isArray(args) ? args : [])];
        for (const value of values) {
          if (typeof value === 'string' && isAbsolutePath(value)) {
            problems.push(
              `.claude/settings.json: absolute path "${value}" in a hook (use \${CLAUDE_PROJECT_DIR})`,
            );
          }
        }
      }
    }
  }
  return problems;
}

function listFiles(root: string): string[] {
  const result = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    console.error(`git ls-files failed: ${result.stderr}`);
    process.exit(2);
  }
  return [...new Set(result.stdout.split('\0'))].filter(
    (path) =>
      (path.startsWith('.claude/') || path === 'CLAUDE.md' || path === 'README.md') &&
      existsSync(join(root, path)),
  );
}

function main(): void {
  const root = process.env['CLAUDE_PROJECT_DIR'] ?? process.cwd();
  const findings: string[] = [];
  for (const path of listFiles(root)) {
    const text = readFileSync(join(root, path), 'utf8');
    text.split('\n').forEach((line, index) => {
      for (const pattern of LEAK_PATTERNS) {
        for (const match of line.matchAll(pattern.regex)) {
          if (!pattern.allowed?.(match[0])) {
            findings.push(`${path}:${index + 1}: ${pattern.name}`);
          }
        }
      }
    });
    if (path === '.claude/settings.json') {
      findings.push(...checkSettings(text));
    }
  }
  if (findings.length > 0) {
    console.error(`Leak check failed:\n${findings.join('\n')}`);
    process.exit(1);
  }
  console.log('Leak check passed.');
}

main();

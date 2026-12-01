/** Files an implementer must never edit: the tests are the contract. */
export const PROTECTED_TEST_PATHS = [
  '**/*.spec.ts',
  '**/*.spec.mts',
  '**/*.test.mts',
  'e2e/**',
  'src/test-setup.ts',
  'tsconfig.spec.json',
  'playwright.config.ts',
] as const;

const BACKSLASH = String.fromCharCode(92);
const REGEXP_SPECIALS = `.+?^$()|[]{}${BACKSLASH}`;

function globToRegExp(glob: string): RegExp {
  let source = '';
  for (let i = 0; i < glob.length; i++) {
    const char = glob.charAt(i);
    if (glob.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 2;
    } else if (glob.startsWith('**', i)) {
      source += '.*';
      i += 1;
    } else if (char === '*') {
      source += '[^/]*';
    } else {
      source += REGEXP_SPECIALS.includes(char) ? BACKSLASH + char : char;
    }
  }
  return new RegExp(`^${source}$`);
}

const PROTECTED_MATCHERS = PROTECTED_TEST_PATHS.map(globToRegExp);

/** `relPath` is repo-relative with forward slashes. */
export function isProtected(relPath: string): boolean {
  return PROTECTED_MATCHERS.some((matcher) => matcher.test(relPath));
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[A-Za-z]:\//.test(path);
}

/**
 * Normalises backslashes to slashes and makes the path relative to the project directory.
 * Returns null when the path points outside the project.
 */
export function toRepoRelative(filePath: string, projectDir: string): string | null {
  const root = projectDir.replaceAll(BACKSLASH, '/').replace(/\/+$/, '');
  const file = filePath.replaceAll(BACKSLASH, '/');
  const caseInsensitive = /^[A-Za-z]:/.test(root);
  const fold = (value: string) => (caseInsensitive ? value.toLowerCase() : value);

  let relative: string;
  if (isAbsolutePath(file)) {
    if (!fold(file).startsWith(`${fold(root)}/`)) {
      return null;
    }
    relative = file.slice(root.length + 1);
  } else {
    relative = file;
  }

  const parts: string[] = [];
  for (const part of relative.split('/')) {
    if (part === '..') {
      if (parts.pop() === undefined) {
        return null;
      }
    } else if (part !== '' && part !== '.') {
      parts.push(part);
    }
  }
  return parts.length > 0 ? parts.join('/') : null;
}

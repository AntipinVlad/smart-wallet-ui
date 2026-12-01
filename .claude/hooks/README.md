# Deterministic guards

Node scripts (`.mts`, run by Node 24 type stripping, no dependencies) that back the `/deliver` pipeline with checks that do not depend on an agent following prose rules. Hooks are registered in `.claude/settings.json` in exec form (`node` plus `${CLAUDE_PROJECT_DIR}/.claude/hooks/<name>.mts`), so no shell, `npx` or `jq` is involved. The hooks identify subagents by the `agent_type` field of the hook input.

Run all tooling tests: `npm run test:tooling` (`node --test` over `.claude/hooks/**/*.test.mts` and `scripts/**/*.test.mts`). Type-check: `npm run tooling:typecheck`.

Warning: `.claude/settings.json` makes Claude Code run repo code on every Edit/Write, so review PRs that touch `.claude/` before opening the repo in Claude Code.

## protected-paths.mts

Exports `PROTECTED_TEST_PATHS` (spec, test, e2e and test-infrastructure globs), `isProtected(relPath)` and `toRepoRelative(filePath, projectDir)` (backslashes to slashes, relative to the project, `null` when outside it). Shared by `guard-tests.mts` and `test-snapshot.mts`. Tests: `protected-paths.test.mts`.

## guard-tests.mts (PreToolUse, `Edit|Write`)

Blocks the `implementer` agent from editing a protected test file. Never blocks the main session or any other agent, and ignores paths outside the repo.

- Exit 0: allowed.
- Exit 2: blocked; stderr says `Protected test file <path>: tests are the contract — report to the orchestrator instead of editing.`
- Fail open: empty or malformed input, a missing `file_path` or an internal error exits 0 with a warning on stderr (no `onFailure` in `settings.json`).

The hook is advisory because Bash can bypass it; `test-snapshot.mts verify` is authoritative. Tests: `guard-tests.test.mts`.

## format-lint.mts (PostToolUse, `Edit|Write`)

For files matching the format globs (same set as `format` / `format:check` in `package.json`) it runs prettier `--write`, then ESLint for `.ts`, `.mts` and `.html`. Prettier and ESLint are taken from the `node_modules` of the repo that contains the hook and run with the project directory as cwd.

- Always exits 0 (timeout 30 s, not fail closed).
- If prettier changed the file, stdout carries `additionalContext` "file was reformatted by prettier; re-read before editing".
- ESLint errors or a prettier parse error: stdout is `{"decision":"block","reason":"<output, at most 8000 characters>"}`.
- Files outside the globs or outside the project: no output.

Tests: `format-lint.test.mts` (use a temporary project with its own prettier and ESLint config).

## test-snapshot.mts (`record|verify <TASK_DIR>`)

Authoritative check that tests do not change between Red and Green. Hashes (`git hash-object`) every protected file listed by `git ls-files -co --exclude-standard` (tracked and untracked, git-ignored files excluded). The repo root is `CLAUDE_PROJECT_DIR` or the current directory.

- `record`: writes `<TASK_DIR>/red-snapshot.json`, format `{ "version": 1, "files": { "<repo-relative path>": "<git blob hash>" } }`. Exit 0.
- `verify`: compares the current hashes with the snapshot. Exit 0 if identical; exit 1 and lines `added: <path>`, `changed: <path>`, `removed: <path>` on stderr otherwise; exit 2 on usage errors or a missing snapshot.

Orchestrator usage: `record` after accepting `tests.md` and again whenever tests are sent back to `test-writer`; `verify` in the checks stage, with output and exit code saved to `checks.md`. Tests: `test-snapshot.test.mts`.

## Related: scripts/leak-check.mts

`npm run leak:check` scans tracked and to-be-tracked files under `.claude/`, plus `CLAUDE.md` and `README.md`, for machine paths, e-mail addresses, tokens, IPv4 addresses and private-backend stack terms (pattern list: exported `LEAK_PATTERNS`). It also fails if `.claude/settings.json` has an `env` key or a hook `command` or argument with an absolute path that does not start with `${CLAUDE_PROJECT_DIR}`. Exit 0 clean, 1 on findings (`file:line`). Tests: `scripts/leak-check.test.mts`.

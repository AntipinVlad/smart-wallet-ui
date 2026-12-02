# smart-wallet-ui

Angular 22 SPA (standalone, zoneless, OnPush, Signal Forms, NgRx SignalStore, Material 3, Transloco en/uk) for the Smart Wallet backend.
Full requirements, backend contract, architecture and phase plan: `docs/HANDOFF.md` (local file, not in git) — read the relevant sections before any change.

## Commands

| Purpose                      | Command                                 |
| ---------------------------- | --------------------------------------- |
| Dev server (proxy → :8000)   | `npm start`                             |
| Lint                         | `npm run lint`                          |
| Unit tests (Vitest)          | `npm test -- --watch=false`             |
| Build                        | `npm run build`                         |
| E2E (Playwright, API mocked) | `npm run e2e` / `npm run e2e:typecheck` |

Package manager: **npm** (`package-lock.json`). No new dependencies beyond those approved in HANDOFF §11.

## Development process

Feature work goes through the gated pipeline: **`/deliver <phase | task>`** (`.claude/skills/deliver/SKILL.md`).

- Main session = orchestrator: writes the spec, delegates, decides on findings, talks to the user.
- `.claude/agents/`: `architect` (spec review, once per phase) → per task `test-writer` (red) → `implementer` (green/refactor) → checks; then once per phase gates `code-reviewer`, `requirements-verifier` (+ `security-auditor` only when HTTP/auth/storage/deps/sanitization are touched) → fix loop (max 3) → PR.
- One phase = one fresh session; carry-over notes in `.claude/work/carry-over.md`.
- Human gates: spec approval before coding; permission before commit/push/PR. PRs are never merged by Claude.
- Per-task artifacts live in `.claude/work/<task-id>/` (git-ignored).
- Lean by default: agents work on the change only (spec + changed files/diff), get surrounding context via `graphify query … --budget N`, and fix only BLOCKER/MAJOR/HIGH/MEDIUM-security/unmet-AC in-cycle — MINOR/LOW go to carry-over. Only `code-reviewer` runs in the fix loop; `requirements-verifier` and `security-auditor` run once at the end (lite mode for chores: code-reviewer only). One task = one fresh session; subagents stay on sonnet/haiku.
- One HANDOFF phase = one branch = one PR. Definition of Done: HANDOFF §11.

## Conventions (decided — follow from the first draft, do not re-litigate)

- **API models**: hand-written, no codegen (HANDOFF D3). `src/app/core/api/models/<domain>/` with `<domain>.enums.ts`, `<domain>.interfaces.ts`, `<domain>.types.ts` (only that kind per file). No barrel/index files — import from the file directly. Each model names its backend schema class in a comment.
- **Enums**: const object + same-named type — `export const Currency = { Uah: 'uah' } as const; export type Currency = (typeof Currency)[keyof typeof Currency];`. Keys PascalCase (except `ErrorCode`, UPPER_SNAKE). Values = backend lowercase strings. No TS `enum`.
- **Money**: `string` in models and requests; never float arithmetic. Chart data are `number`.
- **Errors**: HTTP errors become `ApiError` (`core/api/api-error.ts`); UI shows i18n `errors.<CODE>`, never raw `message` for network errors; `requestId` only via interpolation.
- **No suppressions**: no `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck`, `eslint-disable` anywhere. Compile-time type tests use Vitest `expectTypeOf`.
- **Components**: explicit `ChangeDetectionStrategy.OnPush`, `input()/output()/model()`, `inject()`, `@if/@for` with `track`, M3 system tokens (`--mat-sys-*`, `--app-*`) only — no literal colours, no magic layout numbers (use CSS custom properties).
- **Constants & helpers**: module-level constants go to `<name>.constants.ts`, standalone helper functions to `<name>.helpers.ts` next to their consumer (shared ones in the nearest common folder). Components, services, stores, guards and interceptors contain only their own definition.
- **Async = RxJS + Signals, no Promises**: no `async/await`, `Promise`, `firstValueFrom`/`lastValueFrom` in app code. Store side effects via SignalStore `rxMethod` (`switchMap` load, `exhaustMap` submit, `concatMap` sequential) with `status`/`error` in state; initializers and guards return `Observable`. Signal Forms `submit()`/`formRoot` submission are not used (Promise-only API): forms do UI validation only, the store owns the request, server field errors come from store state via `validateTree`.
- **No defensive programming**: no `try/catch` for flow control; errors are handled where a requirement demands it, via RxJS `catchError` or store error state. Only exception: catching a throwing browser/platform API at a boundary (`Router.parseUrl` on an untrusted `returnUrl` in `return-url.ts`, `localStorage` in `theme.service.ts`, HANDOFF §6).
- **Formatting**: every written file passes `npx prettier --check`.
- **Public repo**: the repository is public — no secrets, tokens, personal data (names, e-mails) or machine-specific absolute paths in tracked files, commit messages or PR bodies.

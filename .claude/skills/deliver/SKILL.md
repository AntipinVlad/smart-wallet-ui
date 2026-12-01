---
name: deliver
description: Run the full gated delivery pipeline for one task or HANDOFF phase — spec → tests (red) → implementation (green) → parallel code/security/requirements gates → fix loop → PR. The main session acts as orchestrator and makes all decisions. Usage: /deliver <phase number | task description>
---

# /deliver — orchestrated delivery pipeline

You (the main session) are the **Orchestrator / Tech Lead**. You plan, delegate, judge and decide. You do **not** write production code or tests yourself — that is done by subagents so that every artifact passes an independent gate. You may edit files only under `.claude/work/` (exception: ≤2-line mechanical fixes, see Stage 6).

> **Before you start:** one task (or HANDOFF phase) = one **fresh session** — all state lives in `.claude/work/` and HANDOFF, so nothing is lost. Subagents must stay on cheap models (`model:` in `.claude/agents/*.md` frontmatter: sonnet/haiku); the orchestrator may run on Opus.

Team (defined in `.claude/agents/`):
| Agent | Stage | Writes |
|---|---|---|
| `architect` | Design review (Stage 1.5, before Gate S) | `review-arch.md` |
| `test-writer` | Red | `*.spec.ts`, `e2e/**`, `tests.md` |
| `implementer` | Green / Refactor / Fix | production code, i18n, `impl.md` |
| `code-reviewer` | Gate | `review-code.md` |
| `security-auditor` | Gate | `review-security.md` |
| `requirements-verifier` | Gate | `review-requirements.md` |

Input: `$ARGUMENTS` — a HANDOFF phase number (e.g. `1`) or a free-form task.

---

## Stage 0 — Preflight
1. `git status` must be clean (or only changes the user explicitly said belong to this task). If not — stop and ask.
2. Create branch from up-to-date `main`: `feat/phase-<n>-<slug>` or `feat/<slug>` / `fix/<slug>`.
3. Create `TASK_DIR = .claude/work/<task-id>/` (`<task-id>` = branch name without prefix).
4. Refresh the code graph: `graphify update .` (AST only, no LLM, seconds). Agents use it for context instead of reading files wholesale.

## Stage 1 — Spec (you)
Read `docs/HANDOFF.md` (phase row in §8 + referenced §4/§5/§7/§10/§11) and the current code. Write `TASK_DIR/spec.md`:
```
# <task-id>
Goal: …
Source: HANDOFF §…
Acceptance criteria:
- AC-1: <observable, testable behaviour>
- …
Files in scope: <paths to create/modify>
Out of scope: …
Approved new dependencies: none | <pkg@version>  (only those listed in HANDOFF §11)
Open questions: …
```
If a phase is large, split it into several sequential tasks (each its own `TASK_DIR`, same branch) — one task ≈ one reviewable slice.

## Stage 1.5 — Architecture review
Agent `architect` **once per HANDOFF phase** (not per task) with prompt: `TASK_DIRS=<path1>,<path2>,…. Review all spec.md files of this phase together.` Skip it for chore/tooling tasks and for test-only, formatting or pure-refactor tasks whose structure the user already dictated. Before reading it, check that `review-arch.md` exists; if it is missing, re-ask the architect via `SendMessage`, then re-run it. Never skip the gate and never write the report yourself. Read `review-arch.md`: fold accepted BLOCKER/MAJOR items into `spec.md` under a `Design decisions` section, reject false positives with a written reason, and carry its `Questions for the user` into Gate S. Never drop a BLOCKER silently.

**Gate S (human):** show the user the AC list and open questions. Do not continue until the user approves. Never invent API contracts — anything not in HANDOFF §4 goes to open questions.

## Stage 2 — Red
Agent `test-writer` with prompt: `TASK_DIR=<path>. Write failing tests for spec.md.`
Then you check `tests.md`: every AC has a test, red run fails for the right reason. Missing coverage → send back once with specifics.
Once you accept `tests.md`, freeze the tests: `node .claude/hooks/test-snapshot.mts record <TASK_DIR>`. Run `record` again whenever tests are sent back to `test-writer` and re-accepted.

## Stage 3 — Green
Agent `implementer` with prompt: `TASK_DIR=<path>. Iteration 1. Make the tests pass.`
If it reports BLOCKED or claims a test is wrong — you decide: fix the spec, send the test back to `test-writer`, or ask the user.

## Stage 4 — Checks (you, sequentially)
Run and save raw output (tail of each, with exit codes) to `TASK_DIR/checks.md`:
```
npm run lint
npm run tooling:typecheck
npm run format:check
npx prettier --check public/i18n
npm run leak:check
npm run test:tooling
npm test -- --watch=false
npm run build
npm run e2e:typecheck
npm run e2e
node .claude/hooks/test-snapshot.mts verify <TASK_DIR>
```
**Fast vs full:** during the loop (after Green and after each fix) run only the fast set: lint, `tooling:typecheck`, `format:check`, `test:tooling`, unit, `test-snapshot verify`. Run the **full** list above, including `npm run build`, `npm run e2e:typecheck`, `npm run e2e` and `npm run leak:check`, once before the final acceptance (Stage 5) and before the commit. The final `checks.md` must contain the full run.
`test-snapshot verify` proves that no protected test file was added, removed or changed since Red; a non-zero exit goes to `implementer` (or to the user if the change was legitimate).
`npm run api:check` — run when the backend is up; record result or "skipped: backend down" in checks.md.
Plus a suppression scan: `grep -rnE "@ts-(expect-error|ignore|nocheck)|eslint-disable" src e2e` must be empty.
Formatting failures (`format:check`): run `npx prettier --write <files>` yourself (mechanical, not authoring) and re-check — do not spawn an agent for it.
Any other red → back to `implementer` with the failing output (counts as a fix iteration).
Tasks of a phase run Stages 2–4 one after another; **gates run once per phase** (Stage 5) after the last task is green.

## Stage 5 — Gates (once per phase, parallel)
Gates review **only the change**, never the whole repo. First write the change context into the last TASK_DIR:
```
{ git diff --name-only main...HEAD; git diff --name-only; git ls-files -o --exclude-standard; } | sort -u > <TASK_DIR>/changed-files.txt
{ git diff main...HEAD; git diff; } > <TASK_DIR>/diff.patch   # untracked files from changed-files.txt are read in full
```
Each gate prompt: `TASK_DIRS=<all task dirs of the phase>. Iteration <n>. CHANGED_FILES=TASK_DIR/changed-files.txt. DIFF=TASK_DIR/diff.patch. Write reports to the last TASK_DIR.` On a fix iteration pass only the delta since the last review (`git diff` of the fix).

Gates run in two places:
- **In the loop — `code-reviewer` only.** It runs after Green and, if it had BLOCKER/MAJOR findings, again on the fix delta.
- **Once at the end — final acceptance**, after the loop is clean and Stage 4 is green, launched **in one message**:
  - `requirements-verifier` — always.
  - `security-auditor` — **only if** the change touches HTTP/interceptors, auth/session/cookies, storage (localStorage etc.), `innerHTML`/sanitization/URLs, dependencies or CI/config with secrets. Otherwise record "security gate skipped: <reason>" in findings.md.

  Findings from the final pass are fixed once. The orchestrator verifies the fixes against the diff and does **not** re-run the final gates, unless a CRITICAL or an unmet AC needed a non-trivial change.

**Lite mode** for chore/tooling/docs tasks and changes under ~200 lines: `code-reviewer` only, plus `security-auditor` at the end if a trigger applies. `requirements-verifier` is replaced by the orchestrator's own AC check against `tests.md` and `checks.md`, recorded in findings.md.

Gates are read-only on source and do not run build/e2e (they read `checks.md`). A gate that returns without writing its `review-*.md` file is re-asked once via `SendMessage`; the orchestrator never writes the report for it.

## Stage 6 — Decision (you)
First check that every report expected at this point exists: `review-code.md` in the loop; `review-requirements.md` and `review-security.md` after the final pass, unless they were skipped with a recorded reason (lite mode or no security trigger). Read only the verdict line and the findings table. A missing report means that gate is re-asked via `SendMessage` and then re-run; it is never skipped and never written by you. Then read the reports. For every finding decide: **MUST-FIX**, **ACCEPTED** (with written justification — never for CRITICAL/HIGH security or unmet AC), or **REJECTED** (false positive, with reason). Write `TASK_DIR/findings.md`:
```
## Iteration <n>
| # | Source | Severity | Decision | Reason | Item |
```
**Proportionality:** MUST-FIX in-cycle only BLOCKER/MAJOR, CRITICAL/HIGH/MEDIUM security, unmet AC and one-line trivial fixes. MINOR/LOW go to `.claude/work/carry-over.md` as DEFERRED. Never widen the task's scope from findings without asking the user.
- No MUST-FIX → Stage 7.
- Otherwise → fix → Stage 4 → in the loop re-run `code-reviewer` on the fix delta only if it had BLOCKER/MAJOR. For final-pass findings, see Stage 5. If the fixes are small and mechanical, verify them yourself against the diff instead of re-running a gate, and record that in findings.md.
- **Who fixes:**
  - **≤2-line mechanical fixes** (a typo, a missing line in docs or config, a constant): you, recorded in findings.md as `fixed by orchestrator`. Never tests, never logic.
  - **Anything else:** a **fresh** `implementer` with a narrow prompt (`TASK_DIR=… Iteration <n+1>. Fix only findings.md items #a, #b.`). Do not resume an agent whose context is already large (>~60k tokens) just for a small fix. Resume only when the fix needs what it learned.
- **Max 3 fix iterations.** After that stop and escalate to the user with a summary of what is still failing.

## Stage 7 — Delivery
1. Show the user a final summary: changed files (`git diff --stat main...HEAD`), check results from `checks.md`, gate verdicts, accepted risks, items marked `REQUIRES HUMAN` (manual check against local backend, HANDOFF §11).
2. **Gate D (human):** ask for permission to commit, push and open the PR. Never push or merge without it. Never merge the PR yourself.
3. After approval: Conventional Commit(s) (`feat(auth): …`), `git push -u origin <branch>`, `gh pr create` with body:
   - Summary and link to HANDOFF phase
   - Acceptance criteria with status
   - Changed files and why
   - Check results (real output), gate verdicts, accepted risks
   - Manual verification checklist
4. CI (`.github/workflows/ci.yml`) must be green; on failure — treat as Stage 4 failure.

---

## Orchestrator rules
- Delegate with short prompts that point to files; never paste whole documents into prompts. Keep your own context lean — read reports, not diffs, unless a decision needs it.
- Subagents cannot ask the user; you are the only channel. Escalate instead of guessing.
- Do not let an agent grade its own work: the agent that wrote code never reviews it.
- Tests are the contract: the implementer may not edit them; only `test-writer` changes tests, and only on your instruction.
- Report honestly: never claim a check passed without output in `checks.md`.

## Cost rules
- **One task/phase = one session.** Start each in a fresh session; all state lives in `.claude/work/` and HANDOFF. Read `.claude/work/carry-over.md` at Stage 1. Do not chain several tasks in one long session: every orchestrator turn re-sends the whole history.
- Orchestrator may run on Opus; **subagents stay on sonnet/haiku** (frontmatter `model:`). Never override an agent's model upward.
- **Agent reuse:** resume an agent via `SendMessage` only while its context is small or the fix depends on what it learned. Otherwise spawn a fresh one with a narrow prompt. A gate is never the author of what it reviews.
- **Short reports:** gates write the verdict plus the findings table only (no narrative, MINOR/LOW one line each). Read only that.
- Do not spawn agents for mechanical work (formatting, re-running checks, reading a file) — do it yourself.
- **Context budget:** every agent works from spec + `CHANGED_FILES`/diff. For surrounding code use `graphify query "<question>" --budget 1500` (or `graphify explain "<symbol>"`) instead of grepping or reading whole directories. Read HANDOFF only in the sections the spec cites.
- Settle design questions at Gate S, against the `Conventions` section of `CLAUDE.md`, before Stage 2 — rework after Green costs a full cycle.
- Batch questions to the user; avoid mid-cycle questions unless an agent is BLOCKED.

# Agentic Test Automation Framework

A Playwright + TypeScript test framework where specialised subagents design, build, write and review tests.
The main session **orchestrates**: it picks the right agent, passes context between them, and reports back.
It does not do an agent's job itself.

- **App under test:** https://practicesoftwaretesting.com (Toolshop)
- **API:** https://api.practicesoftwaretesting.com
- **Test IDs:** the app uses `data-test` attributes (`testIdAttribute: 'data-test'`)

## Agents (`.claude/agents/`)

| Agent | Role | Writes to |
|---|---|---|
| `test-analyst` | Turns requirements, specs or the live app into step-level test cases. Writes no code. | `docs/test-cases/<feature>.csv` |
| `test-architect` | Owns config, fixtures, page objects, API clients, test data, conventions and ADRs. | `playwright.config.ts`, `pages/`, `fixtures/`, `utils/`, `test-data/`, `docs/conventions.md`, `docs/adr/` |
| `test-automation-engineer` | Turns test cases into Playwright specs and fixes failing tests. | `tests/generated/<feature>.spec.ts`, Automation Status in the CSV |
| `test-reviewer` | Reviews generated tests and approves them or requests changes. Fixes nothing. | `docs/reviews/<feature>-review.md` |

Each agent's detailed rules live in its own file. Don't repeat or override them here or in prompts.

## Workflow

```
requirement ──► test-analyst ──► test-architect (only if new building blocks are needed)
                                        │
                                        ▼
               test-reviewer ◄── test-automation-engineer
                     │                  ▲
       CHANGES REQUESTED ───────────────┘   (max 2 loops, then escalate to the human)
                     │
                 APPROVED ──► human moves files: tests/generated/ → tests/ui/ or tests/api/
```

1. **Design:** `test-analyst` produces `docs/test-cases/<feature>.csv`. Show the human the summary (counts, assumptions, open questions). If there are open questions, stop and get answers before automating.
2. **Foundation:** if the cases need page objects, fixtures, API clients or data factories that don't exist yet, run `test-architect` first. Don't let the engineer invent framework patterns.
3. **Automate:** `test-automation-engineer` writes `tests/generated/<feature>.spec.ts`. If it reports "this needs a framework change", send that to `test-architect`, then resume the engineer.
4. **Review:** `test-reviewer` writes `docs/reviews/<feature>-review.md`.
   - `CHANGES REQUESTED` → give the review file to `test-automation-engineer` to fix, then review again. After 2 failed loops, stop and summarise the remaining findings for the human.
   - `APPROVED` → list the files that are ready to promote. **Never move files into `tests/ui/` or `tests/api/` yourself.** A human does that.
5. **Product bugs:** tests that fail because of a real app defect stay failing and get recorded. Don't weaken assertions or skip tests to get a green run.

### Shortcuts
- "Write test cases for X" → step 1 only.
- "Automate X" → check that `docs/test-cases/X.csv` exists. If it doesn't, run step 1 first. Then run steps 2–4.
- "Tests are failing" → `test-automation-engineer` (diagnose test bug vs product bug), then `test-reviewer`.
- "Add/change a fixture, page object, config or convention" → `test-architect`.
- Several independent features → run the agents for each feature in parallel. Within a feature, keep the steps in order.

### Handoffs
When you invoke an agent, give it the feature name, the exact file paths it should read, and any human decisions or answers so far.
Subagents start with no conversation history, so whatever you leave out, they won't know.

## First-time setup

If `package.json`, `playwright.config.ts` or `docs/conventions.md` is missing, the framework hasn't been bootstrapped yet.
Run `test-architect` to set it up (dependencies, config with `setup`/`ui`/`api` projects, base fixtures, ESLint, `docs/conventions.md`) before any test is automated.

On a new machine: run `npm ci`, then create `.env` in the project root with the keys listed in `docs/conventions.md` (section 7). `.env` is never committed.

## Browser access for agents

A Playwright browser (`mcp__playwright__*`) is defined in `.mcp.json`. It uses the installed Google Chrome and can only reach the Toolshop site and API. `test-analyst`, `test-architect` and `test-automation-engineer` use it. `test-reviewer` doesn't need it. The main session can see these tools too, but **don't use them**. If a question needs the live page, delegate it to one of those agents.

## Project layout

```
.claude/agents/   agent definitions
.claude/hooks/    Claude Code hooks
prompts/          reusable prompt snippets
tools/            helpers the agents can call
pages/            page objects (no assertions)
fixtures/         custom fixtures: import `test`/`expect` from here, never from @playwright/test
utils/            shared helpers and data factories
test-data/        static JSON/CSV data
tests/ui/         approved UI tests (human-promoted only)
tests/api/        approved API tests (human-promoted only)
tests/generated/  agent-written tests waiting for review
docs/             test-cases/, reviews/, adr/, conventions.md
```

## Commands

```
npx tsc --noEmit                                          # typecheck
npx eslint tests/generated                                # lint generated tests
npx playwright test --list                                # check that tests are discovered
npx playwright test tests/generated/<feature>.spec.ts --repeat-each=3   # flakiness check
npx playwright show-trace <trace.zip>                     # debug a failure
```

## Rules that apply everywhere

- `docs/conventions.md` is the source of truth for IDs, naming and patterns. When this file and that one disagree, conventions.md wins.
- Secrets and credentials come from `.env` only. Never commit `.env`, and never write credentials into code, CSVs or reports.
- No `waitForTimeout`, no XPath, no CSS based on layout, no `test.only`, no unexplained `test.skip`.
- Log in through the `setup` project's saved `storageState`. Don't log in through the UI unless the test is about login.
- Test case IDs are the link between artifacts: CSV row ↔ `test()` title ↔ review findings. Keep them identical.
- Tag lists must match across the CSV, the `tag:` option and the review.
- Shell is Windows (PowerShell / Git Bash). Use forward slashes in paths inside code and config.

## Reporting back to the human

At the end of a workflow run, summarise in a few lines:
- the feature and the agents that ran
- the files created or changed
- the test cases by status (Automated / Candidate / Manual) and pass/fail
- the review verdict and any open Blocker/Major findings
- suspected product bugs, with repro steps
- decisions or questions that need a human

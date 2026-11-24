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
| `site-explorer` | Explores the live site in a browser and lists every potential test, prioritized. Observes only. | `docs/exploration/<area>.md` |
| `test-analyst` | Turns requirements, specs or the live app into step-level test cases. Writes no code. | `docs/test-cases/csv/<feature>.csv` (a hook then generates the `docs/test-cases/md/<feature>.md` view) |
| `test-architect` | Owns config, fixtures, page objects, API clients, test data, conventions and ADRs. | `playwright.config.ts`, `pages/`, `fixtures/`, `utils/`, `test-data/`, `docs/conventions.md`, `docs/adr/` |
| `test-automation-engineer` | Turns test cases into Playwright specs and fixes failing tests. | `tests/generated/<feature>.spec.ts` and `<feature>.api.spec.ts`; in the CSV, Automation Status plus the `[Automation]` Notes block for variant/step-group cases (the only Notes exception, see `docs/conventions.md` 1a) |
| `test-reviewer` | Reviews generated tests and approves them or requests changes. Fixes nothing. | `docs/reviews/<feature>-review.md` |

Each agent's detailed rules live in its own file. Don't repeat or override them here or in prompts.

## Workflow

```
(optional) site-explorer ──► human picks ideas ──┐
                                                 ▼
requirement ──► test-analyst ──► test-architect (only if new building blocks are needed)
                                        │
                                        ▼
               test-reviewer ◄── test-automation-engineer
                     │                  ▲
       CHANGES REQUESTED ───────────────┘   (max 2 loops, then escalate to the human)
                     │
                 APPROVED ──► human moves files: tests/generated/ → tests/ui/ or tests/api/
```

0. **Explore (optional):** when it isn't clear what to test, `site-explorer` maps an area of the live site and writes `docs/exploration/<area>.md`. That file includes a prioritized list of potential tests (`<MODULE>-IDEA-NNN`). Show the human the summary and **stop**. The human picks which ideas go to `test-analyst`.
1. **Design:** `test-analyst` produces `docs/test-cases/csv/<feature>.csv` for **one feature per run**. The `regen-test-case-md` hook then generates `docs/test-cases/md/<feature>.md`, a readable view of the same cases. Show the human the summary (counts, assumptions, open questions), point them to the `.md` for review, and **stop**. Don't run `test-analyst` for another feature, and don't automate this one, until the human approves the CSV. If there are open questions, get answers first.
2. **Foundation:** if the cases need page objects, fixtures, API clients or data factories that don't exist yet, run `test-architect` first. Don't let the engineer invent framework patterns.
3. **Automate:** `test-automation-engineer` writes `tests/generated/<feature>.spec.ts`. If it reports "this needs a framework change", send that to `test-architect`, then resume the engineer.
4. **Review:** `test-reviewer` writes `docs/reviews/<feature>-review.md`.
   - `CHANGES REQUESTED` → give the review file to `test-automation-engineer` to fix, then review again. After 2 failed loops, stop and summarise the remaining findings for the human.
   - `APPROVED` → list the files that are ready to promote. **Never move files into `tests/ui/` or `tests/api/` yourself.** A human does that.
5. **Product bugs:** tests that fail because of a real app defect stay failing and get recorded. Don't weaken assertions or skip tests to get a green run.

### Shortcuts
- "Explore X" / "What should we test in X?" → step 0 only.
- "Write test cases for ideas …" → step 1, passing `docs/exploration/<area>.md` and the chosen Idea IDs to `test-analyst`.
- "Write test cases for X" → step 1 only.
- "Automate X" → check that `docs/test-cases/csv/X.csv` exists. If it doesn't, run step 1 and stop for the human's approval. Once the CSV is approved, run steps 2–4.
- "Tests are failing" → `test-automation-engineer` (diagnose test bug vs product bug), then `test-reviewer`.
- "Heal" (after a local run printed `Locators: N suspected broken`) → `test-automation-engineer` in heal mode with `allure/triage/locators.md`. It confirms each candidate in the live page. Page-object fixes it reports as "this needs a framework change" go to `test-architect`, then back to the engineer to rerun. Then `test-reviewer`. The triage itself is a script (ADR 011), not an agent: nothing is healed unless the human says "heal".
- "Add/change a fixture, page object, config or convention" → `test-architect`.
- Several features → one feature at a time. Finish and get the human's approval for one feature before starting the next. Within a feature, keep the steps in order.

### Handoffs
When you invoke an agent, give it the feature name, the exact file paths it should read, and any human decisions or answers so far.
Subagents start with no conversation history, so whatever you leave out, they won't know.

### Human approval and questions: these rules override everything above
- **Before every agent run**, tell the human which agent, which feature and which input files, then wait for an explicit go-ahead. A hook (`.claude/hooks/confirm-agent-launch.mjs`) also asks for confirmation on every launch.
- **Agent questions go to the human.** When an agent's result contains `## Questions for the human`, an open question, an assumption or anything marked unclear, show every item to the human word for word and **stop**. Use AskUserQuestion when the options are clear, plain text otherwise.
- **Never answer an agent's question yourself.** Don't guess for the human, don't fill in a default, and don't start the next step until every question is answered.
- **Resume with the answers.** Send the human's answers word for word to the same agent with SendMessage, so it keeps its context. If that isn't possible, start the agent again with the original brief plus the answers.
- Your own uncertainties as orchestrator (which file, which ideas, which feature) also go to the human. Don't resolve them yourself.

## First-time setup

If `package.json`, `playwright.config.ts` or `docs/conventions.md` is missing, the framework hasn't been bootstrapped yet.
Run `test-architect` to set it up (dependencies, config with `setup`/`ui`/`api` projects, base fixtures, ESLint, `docs/conventions.md`) before any test is automated.

On a new machine: run `npm ci`, then create `.env` in the project root with the keys listed in `docs/conventions.md` (section 7). `.env` is never committed.

## Browser access for agents

A Playwright browser (`mcp__playwright__*`) is defined in `.mcp.json`. It uses the installed Google Chrome and can only reach the Toolshop site and API. `site-explorer`, `test-analyst`, `test-architect` and `test-automation-engineer` use it. `test-reviewer` doesn't need it. The main session can see these tools too, but **don't use them**. If a question needs the live page, delegate it to one of those agents.

## Project layout

```
.claude/agents/   agent definitions
.claude/hooks/    Claude Code hooks
tools/            helpers the agents can call (csv-to-md.mjs: test-case CSV → Markdown view;
                  allure-reports.mjs: per-run full Allure report archive (allure/runs/, last 10) + latest dashboard, runs after each local test run; also `npm run report:run`;
                  locator-triage.mjs: after-run locator triage → allure/triage/locators.md (ADR 011); also `npm run triage:locators`)
pages/            page objects (no assertions)
fixtures/         custom fixtures: import `test`/`expect` from here, never from @playwright/test
utils/            shared helpers and data factories
test-data/        static JSON/CSV data
tests/ui/         approved UI tests (human-promoted only)
tests/api/        approved API tests (human-promoted only)
tests/generated/  agent-written tests waiting for review
docs/             exploration/, test-cases/ (csv/ source, md/ generated), reviews/, adr/, conventions.md
```

## Commands

```
npx tsc --noEmit                                          # typecheck
npx eslint tests/generated                                # lint generated tests
npx playwright test --list                                # check that tests are discovered
npx playwright test tests/generated/<feature>.spec.ts --repeat-each=3   # flakiness check
npx playwright show-trace <trace.zip>                     # debug a failure
npm run cases:md -- <feature>                             # regenerate docs/test-cases/md/<feature>.md (no arg: all; --check: fail if stale)
npm run report:run                                        # rebuild this run's archived report (allure/runs/) and allure/dashboard/index.html by hand (automatic after each local run)
npm run triage:locators                                   # list suspected broken locators from the last run → allure/triage/locators.md (automatic after each local run)
```

## Rules that apply everywhere

- `docs/conventions.md` is the source of truth for IDs, naming and patterns. When this file and that one disagree, conventions.md wins.
- Secrets and credentials come from `.env` only. Never commit `.env`, and never write credentials into code, CSVs or reports.
- No `waitForTimeout`, no XPath, no CSS based on layout, no `test.only`, no unexplained `test.skip`.
- Log in through the `setup` project's saved `storageState`. Don't log in through the UI unless the test is about login.
- `docs/test-cases/csv/<feature>.csv` is the source of truth. `docs/test-cases/md/<feature>.md` is generated from it (by the PostToolUse hook, or `npm run cases:md`). Never edit the `.md` by hand, and commit both together. A CSV edited outside Claude Code (e.g. in Excel) needs `npm run cases:md` afterwards.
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

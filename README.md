# Agentic Test Automation Framework

Playwright + TypeScript tests for [Toolshop](https://practicesoftwaretesting.com) ([API](https://api.practicesoftwaretesting.com)), designed, written and reviewed by Claude Code subagents. Humans approve each stage and promote finished tests.

## Setup

Requires Node.js 20.19 or later, and Google Chrome (the agents' browser uses it).

```
npm ci
npx playwright install chromium
```

Create `.env` in the project root. It is never committed.

```
ADMIN_EMAIL=...          # public demo accounts, see the Toolshop README ("Default accounts")
ADMIN_PASSWORD=...
CUSTOMER_EMAIL=...
CUSTOMER_PASSWORD=...
# optional: BASE_URL, API_URL (default to the public Toolshop URLs)
```

When Claude Code first opens the project, approve the `playwright` MCP server.

## How a feature gets automated

```
site-explorer (optional) ─► test-analyst ─► test-architect (if needed) ─► test-automation-engineer ─► test-reviewer
   what could we test?        test cases       page objects, fixtures         specs                     APPROVED / CHANGES
```

| Step | Agent | Output | Human does |
|---|---|---|---|
| 0. Explore | `site-explorer` | `docs/exploration/<area>.md` (prioritised test ideas) | Picks the ideas to pursue |
| 1. Design | `test-analyst` | `docs/test-cases/csv/<feature>.csv` (`md/` view is generated) | Reviews and approves the cases |
| 2. Foundation | `test-architect` | `pages/`, `fixtures/`, `utils/`, `docs/adr/` | Answers design questions |
| 3. Automate | `test-automation-engineer` | `tests/generated/<feature>.spec.ts`, `<feature>.api.spec.ts` | — |
| 4. Review | `test-reviewer` | `docs/reviews/<feature>-review.md` | Moves approved files to `tests/ui/` or `tests/api/` |

Ask Claude in plain language, for example *"Explore cart"*, *"Write test cases for checkout"* or *"Automate checkout"*. Claude asks before every agent launch and relays every agent question to you. One feature at a time. Steps 3 and 4 loop at most twice before Claude escalates to you.

Tests that fail because of a real product bug stay failing and are recorded in the CSV and the review. They are never skipped or loosened.

### Fixing broken locators ("heal")

After each local run, a script lists failures that look like a broken locator (element not found, more than one match, or found but hidden) in `allure/triage/locators.md`, and prints `Locators: N suspected broken` or `Locators: none suspected`. When it reports any, say **"heal"**. `test-automation-engineer` checks each one in the live page and sorts it as an outdated locator, a product bug or an environment problem. `test-architect` fixes the page objects, and `test-reviewer` checks the result. Nothing is fixed unless you say "heal". A wrong locator inside an assertion (`expect(...)`) isn't flagged; say *"tests are failing"* for those.

## Running tests

```
npm test                     # everything (setup + ui + api)
npm run test:ui              # UI only
npm run test:api             # API only
npm run test:generated       # tests waiting for review
npx playwright test --grep @smoke
npm run typecheck
npm run lint
npm run triage:locators      # rerun the locator triage on the last run
```

After each local run, the terminal prints two lines:
- `Allure: …`, the path of a self-contained report with drill-down per test case (`allure/runs/`, last 10 kept). Open it from disk.
- `Locators: …`, the result of the locator triage (see "Fixing broken locators").

To debug a failure: `npx playwright show-trace test-results/<test>/trace.zip`.

## Project layout

```
.claude/agents/    agent definitions          tests/setup/      login once per role (storageState)
.claude/hooks/     guardrail hooks            tests/generated/  agent-written, awaiting review
pages/             page objects               tests/ui/         approved UI tests (humans only)
fixtures/          test/expect + fixtures     tests/api/        approved API tests (humans only)
utils/             helpers, factories, API    docs/             test cases, explorations, reviews,
test-data/         static data                                  ADRs, conventions
tools/             CSV→MD, Allure and locator-triage scripts
```

Which project runs a file depends only on its name: `*.setup.ts` → `setup`, `*.api.spec.ts` → `api`, any other `*.spec.ts` → `ui`.

## Guardrails

Hooks in `.claude/hooks/`:
- **confirm-agent-launch:** asks you before any subagent runs.
- **protect-approved-tests:** blocks agents from changing `tests/ui/` and `tests/api/`.
- **guard-secrets:** blocks agents from reading `.env` or `.auth/` and from writing credentials anywhere.
- **regen-test-case-md:** regenerates the Markdown view whenever a test-case CSV changes.

## Key rules

- Test case IDs (`AUTH-TC-001`) link the CSV row, the `test()` title, the Allure report and the review. Keep them identical.
- The CSV is the source of truth. Never edit `docs/test-cases/md/` by hand. After editing a CSV outside Claude Code, run `npm run cases:md`. Commit the CSV and its `.md` together.
- Import `test` and `expect` from `fixtures/`, never from `@playwright/test`.
- Log in through saved storageState (`test.use({ role: 'customer' })`), not the UI, unless the test is about login.
- No `waitForTimeout`, XPath, layout-based CSS or `test.only`.

## Further reading

- [`CLAUDE.md`](CLAUDE.md): the orchestration rules Claude follows
- [`docs/conventions.md`](docs/conventions.md): the source of truth for IDs, tags, patterns and building blocks
- [`docs/adr/`](docs/adr/): why things are the way they are

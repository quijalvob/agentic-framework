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

### The agents' browser

The agents use their own Chrome (the `playwright` MCP server in `.mcp.json`). It opens a visible window and can reach only `practicesoftwaretesting.com` and `api.practicesoftwaretesting.com`, including redirects, popups and new tabs. Every other host goes to a dead local proxy and is refused. The `browser_run_code_unsafe` tool is denied in `.claude/settings.json`, because it runs code outside the browser. Changes to `.mcp.json` take effect in the next Claude Code session. See [ADR 014](docs/adr/014-mcp-browser-network-restriction.md). The test runs themselves (`npx playwright test`) are not restricted.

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

## Current coverage

| Feature | Test cases | Approved tests | Waiting for promotion |
|---|---|---|---|
| Signup | `docs/test-cases/csv/signup.csv` | `tests/ui/signup.spec.ts`, `tests/api/signup.api.spec.ts` | Data-file rewrite in `tests/generated/` (review: APPROVED) |
| Login | `docs/test-cases/csv/login.csv` | `tests/ui/login.spec.ts`, `tests/api/login.api.spec.ts` | Data-file rewrite in `tests/generated/` (review: APPROVED) |

The rewrites in `tests/generated/` move every literal into `test-data/` (see "Test data" below). Once a human promotes them, the literal-data lint rule gets extended to `tests/ui/` and `tests/api/`.

## Running tests

```
npm test                     # everything (setup + ui + api)
npm run test:ui              # UI only
npm run test:api             # API only
npm run test:generated       # tests waiting for review
npx playwright test --grep @smoke
npm run typecheck
npm run lint                 # whole repo; literal test data is flagged in tests/generated/
npm run cases:md -- --check  # fail if a test-case .md is out of date
npm run triage:locators      # rerun the locator triage on the last run
```

AUTH-TC-028 waits out a real token expiry, so it takes about 8 minutes. Leave it out of flakiness checks (`--repeat-each=3 --grep-invert AUTH-TC-028`) and run it once on its own.

After each local run, the terminal prints two lines:
- `Allure: …`, the path of a self-contained report with drill-down per test case (`allure/runs/`, last 10 kept). Open it from disk.
- `Locators: …`, the result of the locator triage (see "Fixing broken locators").

To debug a failure: `npx playwright show-trace test-results/<test>/trace.zip`.

## Continuous integration

`.github/workflows/tests.yml` runs on every push to `main` and from the **Run workflow** button in the Actions tab. Only one run happens at a time, so two runs never hit the shared demo site together.

| Job | What it runs |
|---|---|
| Typecheck, lint, test-case views | `npm run typecheck`, `npm run lint`, `npm run cases:md -- --check` |
| Playwright (api) | `npx playwright test --project=api`, then the locator triage and the single-file Allure report, even when tests fail |

- **UI tests don't run in CI.** On GitHub's runners, Cloudflare's bot check blocks the browser after login, so the `setup` project can't log in. Run the UI tests locally before you push.
- The API job needs the four account keys from `.env` (see Setup), stored as GitHub repository secrets with the same names.
- In CI, Playwright uses 1 worker and 2 retries and rejects `test.only`.
- Each run uploads `test-report-<run number>` (Allure HTML, `locators.md`, raw results and traces), kept for 7 days.
- The API job fails while known product bugs stay unfixed. That's expected: those tests aren't skipped or loosened.

## Project layout

```
.claude/agents/    agent definitions          tests/setup/      login once per role (storageState)
.claude/hooks/     guardrail hooks            tests/generated/  agent-written, awaiting review
pages/             page objects               tests/ui/         approved UI tests (humans only)
fixtures/          test/expect + fixtures     tests/api/        approved API tests (humans only)
utils/             helpers, factories, API,   docs/             test cases, explorations, reviews,
                   test-data.ts (data access)                   ADRs, conventions
test-data/         data files and expected    .github/          CI workflow (typecheck, lint, API)
                   app texts (JSON)
tools/             CSV→MD, Allure and locator-triage scripts
```

Which project runs a file depends only on its name: `*.setup.ts` → `setup`, `*.api.spec.ts` → `api`, any other `*.spec.ts` → `ui`.

## Test data

Specs contain no hard-coded input values or expected app texts ([ADR 015](docs/adr/015-test-data-files.md)). Each value exists once in `test-data/`:

| File | Holds |
|---|---|
| `registration.json` | The default throwaway account: person, fake passwords, adult age, NL address, unique-email format |
| `app-texts.json` | Every text or value the app shows or returns, grouped by where it appears (`usersApi`, `loginPage`, `registerPage`, …) |
| `injection.json` | Injection payloads shared by several features |
| `signup.json`, `login.json` | Feature inputs: per-case data under `cases["<Case ID>"]`, variant tables, named shared values |

- Specs read the data only through `utils/test-data.ts` (`appTexts`, `registrationData`, `signupData`, `loginData`, …), never from the JSON files directly. It checks the files when it's imported and fails the whole run on a bad reference or a duplicate text.
- Generated values (unique emails, dates, over-long strings) come from `utils/factories.ts`. Routes come from the page objects and `CUSTOMER_ROUTES` in `pages/routes.ts`.
- When the app changes a text, change one line in `app-texts.json`. When the CSV changes a value, change the JSON, not the spec. Only `test-architect` edits `test-data/`.
- Passwords in `test-data/` are fake values for throwaway accounts. Real credentials live only in `.env`.

## Guardrails

Hooks in `.claude/hooks/`:
- **confirm-agent-launch:** asks you before any subagent runs.
- **protect-approved-tests:** blocks agents from changing `tests/ui/` and `tests/api/`.
- **guard-secrets:** blocks agents from reading `.env` or `.auth/` and from writing credentials anywhere.
- **regen-test-case-md:** regenerates the Markdown view whenever a test-case CSV changes.

Also:
- `.claude/settings.json` denies `mcp__playwright__browser_run_code_unsafe` for every agent and the main session.
- ESLint (`noLiteralTestData` in `eslint.config.mjs`) flags literal test data in `tests/generated/`.

## Key rules

- Test case IDs (`AUTH-TC-001`) link the CSV row, the `test()` title, the Allure report and the review. Keep them identical.
- The CSV is the source of truth. Never edit `docs/test-cases/md/` by hand. After editing a CSV outside Claude Code, run `npm run cases:md`. Commit the CSV and its `.md` together.
- Import `test` and `expect` from `fixtures/`, never from `@playwright/test`.
- No literal test data or expected texts in specs. Take them from `utils/test-data.ts` and `utils/factories.ts`.
- Log in through saved storageState (`test.use({ role: 'customer' })`), not the UI, unless the test is about login.
- Tests that lock, log out, refresh or expire a session create their own throwaway account, never the `.env` demo accounts ([ADR 012](docs/adr/012-session-tokens-in-login-tests.md)).
- No `waitForTimeout` or other fixed sleeps (the one exception is `waitForTokenExpiry`), XPath, layout-based CSS or `test.only`.

## Further reading

- [`CLAUDE.md`](CLAUDE.md): the orchestration rules Claude follows
- [`docs/conventions.md`](docs/conventions.md): the source of truth for IDs, tags, patterns and building blocks
- [`docs/adr/`](docs/adr/): why things are the way they are

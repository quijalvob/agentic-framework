# Conventions

This file is the source of truth for IDs, naming and patterns. When it disagrees with `CLAUDE.md` or an agent file, this file wins.
Owner: test-architect. Decisions are recorded in `docs/adr/`.

## 1. Test case IDs

- Format: `<MODULE>-TC-<NNN>`, for example `CART-TC-001`.
  - `MODULE` is an uppercase code with no spaces.
  - `NNN` is three digits, zero-padded, and sequential within the module. Never reuse a retired number.
- The ID is the link between artifacts and must be identical in all of them:
  - in the CSV, on every step row
  - at the start of the `test()` title: `test('CART-TC-001 Add product to cart', …)`
  - in review findings
- Starter module codes. Add new ones here before you use them.

| Code | Area |
|---|---|
| AUTH | Login, logout, registration, password reset |
| ACCOUNT | Customer profile, favourites, customer invoices |
| PRODUCT | Product listing, product detail, filters, sorting |
| SEARCH | Product search |
| CART | Cart |
| CHECKOUT | Checkout and payment |
| INVOICE | Invoices (API and admin) |
| CONTACT | Contact form |
| ADMIN | Admin back-office |

## 2. Tags

- Allowed tags (lowercase, always with `@`): `@smoke`, `@regression`, `@ui`, `@api`, `@e2e`, `@negative`, `@boundary`, `@security`.
- **CSV:** write the Tags cell space-separated with the `@` prefix, for example `@smoke @regression @ui`. No commas, so the cell needs no quoting.
- **Code:** use the same tags in the same order: `test('CART-TC-001 …', { tag: ['@smoke', '@regression', '@ui'] }, async (…) => {…})`.
- Every test has exactly one of `@ui` or `@api`, matching its project (see section 3).
- Run tests by tag with `npx playwright test --grep @smoke`.

## 3. Files and project routing

Playwright picks the project from the **filename**, the same way in every folder:

| Filename | Project | Notes |
|---|---|---|
| `*.setup.ts` | `setup` | Login once per role, then save storageState |
| `*.api.spec.ts` | `api` | No browser. `baseURL` is `API_URL`. |
| any other `*.spec.ts` | `ui` | Desktop Chrome. Runs after `setup`. |

- Agent-written specs go in `tests/generated/<feature>.spec.ts` (UI) or `tests/generated/<feature>.api.spec.ts` (API).
- `<feature>` is kebab-case and matches the CSV name: `docs/test-cases/<feature>.csv`.
- A human promotes approved files to `tests/ui/` or `tests/api/` and keeps the filename. Agents never write there.
- Wrong suffix, wrong project: an API spec without `.api.` runs in `ui` and needlessly waits for browser login.

## 4. Imports

- Tests import `test` and `expect` from `fixtures/` only, never from `@playwright/test`. ESLint enforces this. `import type { … } from '@playwright/test'` is allowed.
- `tests/ui/`, `tests/api/` and `tests/generated/` are all at the same depth, so relative imports (`../../fixtures`) keep working after promotion. Don't add path aliases.
- URLs, credentials and storageState paths come from `utils/env.ts` (`env`, `credentialsFor(role)`, `STORAGE_STATE`). Never read `process.env` directly in tests or page objects.

## 5. Writing tests

- One `test()` per test case. Wrap each step in `test.step('<Action text from CSV>', …)`.
- Navigate with relative paths (`page.goto('/')`, `request.get('/products')`). `baseURL` adds the host.
- Locators, in order of preference:
  1. `getByRole`
  2. `getByLabel`
  3. `getByTestId`, which reads `data-test` in this app
  4. `getByText` / `getByPlaceholder`

  No XPath. No CSS based on layout. In tests, `page.locator()` is an ESLint error. Put locators in page objects.
- Use web-first assertions (`await expect(locator).toHaveText(…)`). Assert exactly the values in the Expected Result.
- Not allowed:
  - `waitForTimeout`
  - `test.only`
  - an unconditional `test.skip`
  - `page.pause()`
  - unawaited promises (lint error)
- Tests are independent. Each test creates its own data (factories in `utils/`) and runs in any order.
- Log in through saved storageState (`.auth/<role>.json`). Log in through the UI only in tests of the login feature itself.

## 6. Page objects (`pages/`)

- One class per page or component. The constructor takes `page: Page`. Expose `readonly` locators and action methods.
- No assertions (`expect` is a lint error in `pages/`). Return values or locators and let the test assert.

## 7. Configuration and environment

- Settings live in `.env` at the project root. It is never committed, so on a new machine create it yourself with these keys:

  | Key | Required | Default / value |
  |---|---|---|
  | `BASE_URL` | No | `https://practicesoftwaretesting.com` |
  | `API_URL` | No | `https://api.practicesoftwaretesting.com` |
  | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Yes | The public demo admin account (see the Toolshop README, "Default accounts") |
  | `CUSTOMER_EMAIL`, `CUSTOMER_PASSWORD` | Yes | A public demo customer account (same source) |

- If a required key is missing, `utils/env.ts` fails with a message naming the key.
- Claude and its agents can't see secrets. The hook `.claude/hooks/guard-secrets.mjs` blocks them from:
  - reading `.env`, `.auth/` or key files
  - printing secret environment variables
  - writing any password or token from `.env`, or any real-looking credential, into a file or command

  In test cases and reports, describe credentials ("valid admin password from `.env`"). Never quote them. Fake values for negative tests (such as `wrongpass1`) are fine.
- Never change a shared demo account's password, email or profile, from tests or while exploring with the browser.

## 7a. Playwright browser for agents (MCP)

- The Playwright browser (`mcp__playwright__*` tools) is defined in `.mcp.json`. `test-analyst`, `test-architect` and `test-automation-engineer` use it; the main session delegates instead of using it.
- The browser is installed Google Chrome, headless, with a fresh profile each time. It can only reach `practicesoftwaretesting.com` and `api.practicesoftwaretesting.com`. Screenshots go to `test-results/mcp/` (git-ignored).
- The `@playwright/mcp` version is pinned in `package.json`; `.mcp.json` runs that installed copy. To upgrade it, change the version there and run `npm install`.
- Claude Code asks once per machine to approve the project's MCP servers. Approve `playwright`.
- Confirm every locator in the live page before writing it. Never guess.
- Trace, video and screenshots are kept on failure only. Retries are CI only.
- Checks to run before handing off:

```
npm run typecheck
npm run lint                    # or: npx eslint tests/generated
npx playwright test --list
npx playwright test tests/generated/<feature>.spec.ts --repeat-each=3
```

## 8. Not built yet

These building blocks don't exist yet. The test-architect adds them, and this file is updated when they land. Until then, the test-automation-engineer must not invent them:

- the auth setup file (`tests/setup/auth.setup.ts`), which writes `.auth/admin.json` and `.auth/customer.json`
- `fixtures/index.ts`, which exports `test` and `expect` with page objects, API clients and role-based logged-in pages
- page objects in `pages/`
- typed API clients
- data factories in `utils/`

# ADR 001: Framework bootstrap

- **Status:** Accepted
- **Date:** 2026-11-12

## Context

The repo needed a Playwright + TypeScript foundation that the agents (test-analyst, test-automation-engineer, test-reviewer) can build on. It tests the Toolshop UI (https://practicesoftwaretesting.com) and its API (https://api.practicesoftwaretesting.com). Agent-written tests land in `tests/generated/` and a human later promotes them to `tests/ui/` or `tests/api/`. A test must run in the same project before and after promotion.

## Decisions

1. **Tooling, pinned to exact versions:** `@playwright/test` 1.65.0, `typescript` 6.0.3, `@types/node` 24.19.2, `dotenv` 18.0.10, `eslint` 10.14.0, `typescript-eslint` 8.72.2, `eslint-plugin-playwright` 2.12.2. The package stays CommonJS (no `"type"` field).
   - We use TypeScript 6.0.3, not 7.0.2, because typescript-eslint 8.72.2 requires `typescript >=4.8.4 <6.1.0`.
   - `@types/node` follows the Node major in use (24).
2. **Three projects:**
   - `setup` runs `*.setup.ts` in Desktop Chrome.
   - `ui` runs in Desktop Chrome and depends on `setup`.
   - `api` runs without a browser, with `baseURL = API_URL` and an `Accept: application/json` header.
3. **Projects are routed by filename, not folder:**
   - `*.setup.ts` goes to `setup`.
   - `*.api.spec.ts` goes to `api`.
   - Any other `*.spec.ts` goes to `ui`.

   `testDir` is `./tests`, so `tests/generated/` is discovered automatically and promoting a file never changes its project.
4. **One env module:** `utils/env.ts` loads `.env` with dotenv (quiet). It holds the URL defaults (`BASE_URL`, `API_URL`), a lazy `credentialsFor(role)`, and the per-role storageState paths `.auth/admin.json` and `.auth/customer.json`. `playwright.config.ts` imports it, so defaults exist in one place. Credentials are read lazily, so `playwright test --list` works without a `.env`.
5. **The `ui` project has no default storageState.** Fixtures choose the role, so anonymous, customer and admin tests can live in the same project.
6. **Failure artefacts:** trace `retain-on-failure`, screenshot `only-on-failure`, video `retain-on-failure`. Retries (2), `forbidOnly` and `workers: 1` apply in CI only. Reporters are `list` and `html` (`open: 'never'`).
7. **`testIdAttribute: 'data-test'`**, which matches the Toolshop markup.
8. **TypeScript is `strict`** and `tsc` only typechecks (`noEmit`). Playwright transpiles tests itself. TS 6 defaults `types` to `[]`, so `"types": ["node"]` is set explicitly.
9. **ESLint** uses a flat config with type-aware typescript-eslint and `eslint-plugin-playwright` `flat/recommended`. It enforces:
   - `no-floating-promises`, which catches missing `await`s
   - `no-wait-for-timeout`, `no-focused-test`, and `no-skipped-test` (only conditional skips are allowed)
   - `no-raw-locators`: an error in `tests/` and a warning in `pages/`
   - no `@playwright/test` value imports in `tests/` (except `*.setup.ts`)
   - no `expect()` calls in `pages/`

## Consequences

- API spec filenames **must** end in `.api.spec.ts`. An API spec named `*.spec.ts` would run in the `ui` project and wait for `setup`.
- Running `ui` always runs `setup` first, so `.env` credentials are needed for any UI run once the setup file exists.
- `npx playwright test --list` exits with code 1 and "No tests found" until the first spec exists. That is expected.
- `npm audit` reports 9 moderate advisories (a minimatch ReDoS) in ESLint's dev-only dependency tree. The only fix it offers is downgrading to eslint 9. We accept the risk because it is dev tooling only. Revisit when eslint or typescript-eslint publish a patched version.
- Browsers are not installed by `npm install`. Run `npx playwright install chromium` before the first UI run.

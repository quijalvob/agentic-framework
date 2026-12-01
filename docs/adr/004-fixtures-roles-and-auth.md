# ADR 004: Fixtures, roles and login state

- **Status:** Accepted
- **Date:** 2026-11-19

## Context

The signup cases need anonymous browsers (most cases), a browser logged in as the demo customer (AUTH-TC-018), a browser logged in as a just-registered account without the login UI (AUTH-TC-009), and API calls from both UI and API specs. In the `ui` project the built-in `request` fixture points at `BASE_URL`, not the API. Toolshop JWTs live exactly 300 s (checked live 2026-11-19), so a storageState saved at the start of a run can expire before a later test uses it.

## Decision

1. `fixtures/index.ts` is the only source of `test` and `expect`. It provides `apiRequest`, `usersApi`, `postcodeApi`, `productsApi`, and the page objects `registerPage`, `loginPage`, `accountPage`, `navMenu`, `productPage` and `checkoutPage`, all on the test's `page`.
2. A `role` option (`'anonymous' | 'customer' | 'admin'`, default `'anonymous'`) selects the login state: `test.use({ role: 'customer' })`. The fixture overrides `storageState`, so `page` and every page-object fixture are logged in. There is one pattern and no second "logged-in page" fixture.
3. `utils/session.ts` `freshStorageState(role)` loads `.auth/<role>.json`. If the saved `auth-token` expires within 90 s, it logs the same role in again through `POST /users/login` (credentials from `.env`) and swaps in the new token, in memory only.
4. `apiRequest` is a separate request context with `baseURL = API_URL` in every project. API clients in `utils/api/` use it, never the built-in `request`.
5. `tests/setup/auth.setup.ts` logs in once per role (customer, admin) through the login page and saves `.auth/<role>.json`. The `setup` project records no trace, screenshot or video, so typed credentials never reach `test-results/`.
6. Token login without the UI (AUTH-TC-009): `usersApi.loginForToken()` and then `loginWithToken(page, token)` before the first navigation. It writes `localStorage['auth-token']` from an init script.

## Consequences

- A setup failure (for example wrong `.env` credentials) skips the whole `ui` project, because `ui` depends on `setup`. To work on anonymous UI specs while the credentials are being fixed, run them with `--no-deps`.
- The setup logs into both roles even though no current case needs admin. That costs one extra login per run and matches conventions section 8.
- *Replaced by ADR 012 (2026-11-25):* `loginWithToken` now plants the token once per tab, so it is safe in tests that log out. It used to re-apply the token on every navigation of that page.
- Playwright still writes `error-context.md` (a page snapshot) when a setup test fails. It can contain the email but never the password, because the field is masked.

## Amendment 2026-12-01: setup waits for the profile and reports its status

**Context.** On GitHub Actions both setup logins got a 200 from `POST /users/login`, but then `nav-menu` was not found within the 5 s expect timeout, so all `ui` tests were skipped. Locally the same commit passes. The setup records no trace (credentials), so "element not found" was the only evidence. The user menu renders from `GET /users/me`, and its first call after login returns 401 (ADR 006 amendment).

**Decision.**
1. Before clicking Login, the setup starts `trackApiCalls(page, 'GET', '/users/me')` (ADR 006). After the login assertion it polls the status of the last finished call until it is 200 (`expect.poll`, message `GET /users/me after login for the <role> account`). A rejection (403, 429, a persistent 401) fails with the real status. `null` means no call finished.
2. `waitForApiResponse` is not used here. Without `status` it resolves on the expected first 401. With `{ status: 200 }`, a rejection would only show up as a timeout.
3. The poll times out after 15 s (`PROFILE_LOAD_TIMEOUT_MS`) instead of 5 s, to allow for the slower path from CI runners to the shared demo. It costs time only when the profile is late. The `nav-menu` check keeps the default 5 s, because after a 200 the menu renders client-side only.

**Consequences.** A failed CI setup now shows whether `/users/me` was rejected (a non-200 status) or never finished (`null`), and a late response gets 15 s. Messages contain only the role, never credentials.

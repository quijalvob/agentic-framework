# ADR 012: Session tokens in login tests, and waiting out a real token expiry

- **Status:** Accepted (replaces the `loginWithToken` consequence of ADR 004)
- **Date:** 2026-11-25

## Context

The login cases (`docs/test-cases/csv/login.csv`, AUTH-TC-019 to AUTH-TC-040, approved by the human on 2026-11-25) work with the app's token directly:
- AUTH-TC-022, 023, 028 and 040 log a throwaway account in without the UI, and AUTH-TC-022 and 023 then **sign out** and press Back. ADR 004's `loginWithToken` wrote the token again on every page load, so it was "not suitable for tests that log out".
- AUTH-TC-019, 021, 022, 023, 028, 031 and 035 assert that localStorage `auth-token` is absent, equal to a token or replaced by a newer one. AUTH-TC-030 stores a token into the page that is already open and reloads.
- AUTH-TC-026 and 035 need `GET /users/logout`. AUTH-TC-026 needs `GET /users/refresh` with and without a token. AUTH-TC-027 needs the new account's id and a token with a broken signature.
- AUTH-TC-028 (human decision 2026-11-25, answer 5b: "One long Candidate case") must wait until the token has really expired. The server checks `exp`, so Playwright's clock can't fake it. `waitForTimeout` is banned (conventions section 5).
- AUTH-TC-019 and 020 lock the account they use (3 consecutive failures, then 423 even with the right password).

Checked live on 2026-11-25 with throwaway accounts:
- `POST /users/register` 201 returns `id`, and `POST /users/login` 200 returns `{ access_token, token_type: 'bearer', expires_in: 300 }`.
- `GET /users/logout` returns 200 `{ message: 'Successfully logged out' }`. Afterwards `GET /users/me` with that token returns 401 `{ message: 'Unauthorized' }`, and `GET /users/refresh` returns 401 `{ message: 'Token is not valid' }`.
- `GET /users/refresh` with a valid token returns 200 with a new token of the login shape, and **the old token is rejected from then on**. Without a token it returns 500 today (AUTH-TC-026 step 5, suspected product bug).
- A token planted only once (sessionStorage flag, see decision 1) logs the browser in. After Sign out, Back, reload and a new `goto('/account')`, the browser stayed logged out with no `auth-token`.

## Decision

1. **`loginWithToken(page, token)` plants the token once per tab.** The init script runs only on the app origin, and only while the sessionStorage flag `qa-auth-token-planted` is not set. It sets that flag and writes `auth-token`. The token survives later loads because localStorage persists, and anything the app does to it afterwards (Sign out, refresh after expiry, clearing a rejected token) is never undone by a reload or Back. It is now safe in tests that log out. The call and its place (before the first navigation) are unchanged, so AUTH-TC-009 is unaffected.
2. **`storeAuthToken(page, token)`** writes `auth-token` into the page that is open now (AUTH-TC-030 step 2).
3. **`readAuthToken(page)`** returns the current `auth-token` or `null`. The app changes it asynchronously, so tests poll it: `await expect.poll(() => readAuthToken(page)).toBeNull()`. `expect.poll` does not retry when the callback throws, so the helper waits out a navigation in progress (up to 3 attempts).
   - Both helpers throw a clear error when the page isn't on the app origin (for example still `about:blank`).
4. **`UsersApi.logout(token?)` and `UsersApi.refresh(token?)`** are raw methods: they return the response for any status. `login()` accepts a body with keys left out (`{}`, AUTH-TC-025). `createAccount()` now returns the payload plus `id` (`CreatedAccount`). New types: `RegisterResponse`, `CreatedAccount`, `RefreshResponse`. `LoginResponse` gains `token_type` and `expires_in`.
5. **`tamperJwtSignature(token)`** (`utils/jwt.ts`) replaces the first signature character with another base64url character. The first one is used because it always changes the decoded bytes.
6. **Waiting out a real expiry (AUTH-TC-028): `waitForTokenExpiry(token, { marginSeconds = 10 })`** (`utils/session.ts`).
   - It reads `exp` from the token and resolves when `exp + marginSeconds` has passed on this machine's clock. It uses Node's `timers/promises` `setTimeout`, not `page.waitForTimeout`.
   - It resolves at once when the deadline has already passed. It throws when the deadline is more than 360 s away (not a 5-minute token, or a wrong clock).
   - This is the **only** sanctioned fixed wait. It ends at a deadline the token itself defines. Waiting for anything the app does still uses web-first assertions, `waitForApiResponse` or `expect.poll`.
   - Polling `GET /users/me` until it returns 401 was rejected: step 3 of the case asserts exactly that 401, so the wait would hide the result.
   - The test sets `test.setTimeout(TOKEN_EXPIRY_TEST_TIMEOUT_MS)` (8 minutes) as its first line. The test details object has no timeout option, and `test.slow()` (3 x 30 s) is too short.
7. **Throwaway accounts only for state-changing auth tests.** Tests that lock an account (AUTH-TC-019, 020), log a token out, refresh it, or wait for it to expire use an account they create (`usersApi.createAccount(buildRegisterPayload())`). Never `.env` demo accounts, and never the token of a `role` test: logout and refresh make the server reject it, which would break every other test using the saved login. This applies ADR 007 and conventions section 7 to the new endpoints.

## Consequences

- AUTH-TC-028 holds one worker for about 5.5 minutes. A flakiness check with `--repeat-each=3` takes at least 3 x 5.5 minutes for that test alone. Run it separately, or leave it out with `--grep-invert AUTH-TC-028` and run it once.
- The 10 s margin assumes this machine's clock is within a few seconds of the server's (normal with NTP). If the clock is badly off, step 3 gets 200 instead of 401 and the test fails visibly. The cause is in the error, not hidden.
- The init script belongs to one page. A second tab of the same context shares localStorage, so it is logged in once the first tab has loaded the app.
- A run near the daily data reset (about 06:00 UTC) can still invalidate tokens mid-test. AUTH-TC-028 runs longest and is the most exposed. There is no code guard (human decision 2026-11-19).

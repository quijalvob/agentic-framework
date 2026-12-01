# Review: login

- **Reviewed:** `tests/generated/login.spec.ts` (30 UI tests), `tests/generated/login.api.spec.ts` (5 API tests), written by test-automation-engineer on 2026-12-01
- **Against:** `docs/test-cases/csv/login.csv` (AUTH-TC-019 to AUTH-TC-040, all `Automated`; `[Automation]` blocks on 024, 026, 032, 033), `docs/conventions.md`, ADR 004 to 014 (mainly 005, 006 with its amendment, 008, 010, 012, 013), `pages/`, `fixtures/`, `utils/`
- **Human decisions applied:** the CSV approval ("approve"), the AUTH-TC-035 re-approval ("Approve"), the case-design answers of 2026-11-25, and the engineer's questions answered on 2026-12-01:
  - AUTH-TC-028: "(a) Keep it, record as intermittent bug (Recommended)"
  - AUTH-TC-039: "(a) Keep one test (Recommended)"
  - the readiness wait on `GET /users/refresh` in 022, 024 and 036: "(a) Keep it (Recommended)"
  - `page.getByText('Test Customer')` in AUTH-TC-022 step 4: "Leave it to test-reviewer". My judgement is below.
- **Round:** 1. Date 2026-12-01, runs between 02:23 and 02:35 UTC (well before the ~06:00 UTC data reset).

## 1. Verdict

**APPROVED**

There are no Blocker or Major findings. Typecheck and lint pass. In the repeated run, every non-bug test passed 3/3. Each of the 5 expected product-bug tests failed 3/3 at its usual CSV step, with a real assertion and the CSV value. AUTH-TC-028, run once on its own, passed.

The only red result outside those expected failures is the `setup` project's admin login (401). The orchestrator said to treat that as an environment issue and not as a finding against the login specs. No login test uses a `role`, so the login specs were run with `--no-deps` (section 2).

There is one Minor finding (section 3).

## 2. Check results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **Pass** (exit 0) |
| `npx eslint tests/generated` | **Pass** (exit 0, no warnings) |
| `npx playwright test tests/generated/login.spec.ts tests/generated/login.api.spec.ts --list` | **Pass**: 37 tests (30 `ui`, 5 `api`, 2 `setup`) |
| `npm run cases:md -- --check` | **Pass**: `login.md` up to date (22 cases, 95 steps) |
| Run A: `--repeat-each=3 --grep-invert AUTH-TC-028`, with setup, config default of 3 workers, 02:24 UTC | **Environment failure, not the specs.** `setup` "authenticate as admin" failed: `POST /users/login for the admin account in .env` returned 401, expected 200 (`tests/setup/auth.setup.ts:19`). "authenticate as customer" passed. All 87 UI tests did not run because of it. The 12 API tests ran: AUTH-TC-020, 025, 026 (steps 1-4) and 027 passed 3/3, and AUTH-TC-026 (step 5) failed 3/3 with 500 (expected bug). |
| Run B: same command plus `--no-deps`, 3 workers, 02:25 to 02:29 UTC | **Pass** (3.4 min): 87 passed, 15 failed. The 15 failures are exactly the 5 expected product-bug tests, each 3/3 (table below). There were no flaky results, no unexpected failures and no skips. |
| Run C: `--grep AUTH-TC-028 --no-deps`, once, 02:29 to 02:35 UTC | **Pass** (5.3 min) |
| `Locators:` line, run A | `Locators: none suspected, see allure/triage/locators.md` |
| `Locators:` line, run B | `Locators: none suspected, see allure/triage/locators.md` |
| `Locators:` line, run C | `Locators: none suspected, see allure/triage/locators.md` |
| `Allure:` lines | Run A `allure/runs/2026-12-01_102457.html`, run B `allure/runs/2026-12-01_102918.html`, run C `allure/runs/2026-12-01_103506.html` (local time) |

**Environment note.** The admin login in `.env` still returns 401, as it did on 2026-12-01 at about 02:06 UTC. As long as it does, any full run (`npx playwright test`, `npm test`, `test:ui`, `test:generated`) stops every `ui` test behind the failed `setup`. That includes signup AUTH-TC-018, which uses `test.use({ role: 'customer' })` and needs a customer storageState. Today the customer setup passed and `.auth/customer.json` was rewritten. With `--no-deps`, though, the setup isn't rerun, so a role test would rely on `freshStorageState()` refreshing the saved customer login through the API.

**Expected product-bug failures (run B, each failed 3/3, real assertions, CSV values):**

| Test | Failing CSV step | Assertion (file:line) | Expected | Received |
|---|---|---|---|---|
| AUTH-TC-023 | 4 | `login.spec.ts:228` | `GET /users/me` with the token from before Sign out: 401 | 200 |
| AUTH-TC-026 (step 5) | 5 | `login.api.spec.ts:167` | `GET /users/refresh` without a token: 401 | 500 |
| AUTH-TC-035 | 3 | `login.spec.ts:658` | `nav-sign-in` visible | element not found |
| AUTH-TC-039 | 2 | `login.spec.ts:763` | toggle has a non-empty accessible name (`/\S/`) | `""` (focus on the toggle passed just before, `:762`) |
| AUTH-TC-040 | 1 | `login.spec.ts:802` | URL `/account$` | stays `https://practicesoftwaretesting.com/auth/login` |

None of them uses `test.fail()`, `expect.soft`, a skip, a retry or a looser matcher (conventions section 5, "Expected product bugs").

**AUTH-TC-028 (intermittent suspected bug).** The engineer reported 1 failure (the refreshed token was rejected with 401 about 1 s after it was issued; an `nbf`/clock race is suspected) and 1 pass. Run C passed, so the total is now 1 failure in 3 runs. The test asserts the CSV values without any loosening, and the human decided to keep it. It's not a finding.

## 3. Findings

Severity counts: **Blocker 0 · Major 0 · Minor 1**

| # | Severity | Case | File:Line | Issue | Suggested fix |
|---|---|---|---|---|---|
| 1 | Minor | AUTH-TC-031 | `tests/generated/login.spec.ts:420-425` | In step 5, the check for "no POST /users/login request is sent" has no reliable anchor. The "visible outcome first" guard (conventions section 5, ADR 006) only works when the visible outcome is new. Here `email-error` already shows 'Email format is invalid' from step 3, and step 4's value `admin'--` is still invalid. So `toHaveText` at `:423` passes at once, without proving that the submit handler has run, and `loginCalls.requests` at `:424` may be read before a request would have been recorded. Today the result is almost certainly right, because the app validates synchronously and the assertion adds a round trip. But a future regression that sends the request could slip through this step. Steps 3 (`:407-413`), AUTH-TC-029, 032 (a)/(b) and 033 (a)-(e) are fine, because their error appears only after the click. | Anchor step 5 on something that happens only after this click: for example, first assert that the field value is `admin'--`, then wait for a state the click produces. Check in the live page whether the submit changes anything observable. If nothing does, report "this needs a framework change" so test-architect can add a sanctioned settle step to `trackApiCalls` (for example, waiting until the page has processed the click before reading `requests`). Don't remove or loosen the assertion. |

### Checked and found correct

- **Coverage and steps.** A script compared the CSV with both specs:
  - every case title appears verbatim after its ID
  - every CSV action text is used verbatim as a `test.step`
  - every `tag:` list equals the CSV Tags cell, in order
  - every `caseMeta({ priority })` equals the CSV Priority, for all 22 cases (019 to 025 P1, 026 to 031 P2, 032 to 037 P3, 038 to 040 P4)

  The only extra steps are labelled `Precondition: …` (accepted in the signup review). Repeated CSV steps are generated in loops with the CSV text (019 steps 3-5, 020 steps 1-2 and 4-6, 025 steps 2-3, 4-6 and 7-9, 027 steps 3-4), and each one asserts the full Expected Result.
- **Assertions vs Expected Results.** I checked every step by hand. Exact values are asserted throughout:
  - status codes, using `waitForApiResponse` without a status filter whenever the status is the Expected Result (028 step 5 `/users/refresh` 200, 035 step 3 `/users/me` 401)
  - `body.error` and `body.message` strings
  - absent `access_token` and `password` keys
  - JWT `role` and `exp - iat = 300`
  - `exp` of the refreshed token later than the old `exp`
  - the exact nav-link texts
  - the forgot-password submit value
  - `aria-live 'assertive'`
  - Google `redirect_uri`, `response_type` and `scope` (ADR 013)

  "Contains N characters" is asserted with an exact-length regex.
- **Variant and step-group tests (ADR 008).**
  - 024 (a)-(e), 032 (a)-(c), 033 (a)-(g) and 026 (steps 1-4)/(step 5) have the right keys, labels, tags and priority, and the `[Automation]` blocks match the tests.
  - 032 and 033 each use two module-level arrays and two loops, one for client-rejected and one for API-reached variants. This avoids conditionals inside test bodies and keeps keys in CSV order, so I accept it.
  - 033 (f)/(g) compute their email in the test, and the arrays hold no computed values.
- **CSV edits.** Compared with `HEAD`, the engineer changed only Automation Status (Candidate → Automated on all 95 rows) and appended `[Automation]` blocks to every row of 024, 026, 032 and 033. No other column and no other Notes changed (conventions 1a).
- **Readiness waits.**
  - Kept as the human decided: `GET /users/refresh` without a filter in 022 step 4 (`:186`), 024 (`:251`) and 036 step 1 (`:675`). Each is created before the navigation, awaited before the URL assertion, never asserted, and commented.
  - `GET /users/me` with `{ status: 200 }` is used only as a state wait before the `nav-menu` assertion (022, 028, 030, 034), as the ADR 006 amendment requires.
- **AUTH-TC-022 step 4, `page.getByText(USER_NAME)` (`:192`): acceptable, no framework change needed.**
  - Conventions section 5 lists `getByText` as an allowed locator (preference 4). The ESLint rule bans only `page.locator()` in tests, and lint passes.
  - The Expected Result is "text 'Test Customer' is not on the page". That is a page-wide absence check for the account's own name, and no page or component owns it. A page-object property for it would be artificial, and `navMenu.userMenuButton` alone would only cover the nav, not the whole page.
  - Its default matching (case-insensitive substring) makes the absence check stricter, not looser.
- **Session handling (ADR 012).**
  - `loginWithToken` is called before the first navigation (022, 023, 028, 040). `storeAuthToken` is called on an open app page (030, 035).
  - `readAuthToken` is always polled.
  - Logout, refresh and expiry use throwaway accounts only.
  - `waitForTokenExpiry` is the only fixed wait, and 028 sets `TOKEN_EXPIRY_TEST_TIMEOUT_MS` first.
  - No token is logged.
- **Reliability.**
  - The specs contain no `waitForTimeout`, `test.only`, `test.fixme`, `test.fail`, `expect.soft`, `page.pause()`, raw locators, XPath, direct environment reads or `console` calls.
  - The only skips are the conditional `relativeDateWindow()` lines. They are needed because `buildRegisterPayload()` computes a date.
  - Every test creates its own data (`buildRegisterPayload()` and `uniqueEmail()`, which is unique across workers). Run B passed in parallel with 3 repeats.
- **Framework conventions.**
  - `test` and `expect` come from `fixtures/`.
  - The specs reuse the existing page objects (`LoginPage`, `NavMenu`, `AccountPage`, `ProfilePage`, `ForgotPasswordPage`, `RegisterPage`), API clients and helpers, with no duplicates.
  - URLs are built from `LoginPage.path` and the other page paths, or from `env.apiUrl` (Google callback).
  - No `.env` credentials are used, so the trace-off rule of section 9 doesn't apply, and the file header says so.
  - Filenames route to the right projects.

## 4. Coverage gaps

No test case ID is missing or partly automated. Every case marked `Automated` has a test with its ID in the title and every CSV step in a `test.step`.

Some step assertions are coded but not exercised today, because an earlier step of the same test fails on a suspected product bug. This is expected and isn't a gap in the code:

| Case | Coded but not reached today |
|---|---|
| AUTH-TC-039 | Steps 3 to 6, because step 2 fails. The human decided "(a) Keep one test". Keyboard toggling and the `aria-live` announcement are therefore not verified until the accessible name is fixed. |
| AUTH-TC-035 | Step 3: the assertions after `nav-sign-in` (`nav-menu` not present, `auth-token` cleared) |
| AUTH-TC-040 | Step 1: the assertions after the URL (heading 'My account', `login-form` hidden) |

When these bugs are fixed, run these tests 3 times. Their remaining assertions haven't been observed passing in automation yet.

## 5. Suspected product bugs (unchanged from the CSV Notes and the engineer's report)

1. **AUTH-TC-023:** a token stays valid after UI Sign out. Log in with a token, Sign out, then send `GET /users/me` with the old token: 200 (expected 401). The UI never calls `GET /users/logout`.
2. **AUTH-TC-026 (step 5):** `GET /users/refresh` without an Authorization header returns 500 (expected 401).
3. **AUTH-TC-035:** invalidate a token with `GET /users/logout`, store it as `auth-token` and open `/`: the nav shows neither `nav-sign-in` nor `nav-menu`.
4. **AUTH-TC-039:** the password show/hide button on `/auth/login` has no accessible name (`""`).
5. **AUTH-TC-040:** opening `/auth/login` while logged in doesn't redirect to `/account`.
6. **AUTH-TC-028 (intermittent):** after the token expires, opening My profile refreshes the token, and the new token was once rejected with 401 about 1 s after it was issued (an `nbf`/clock race is suspected). It has failed 1 of 3 runs so far (engineer 1 fail, 1 pass; this review 1 pass).

## 6. Files ready to promote (a human moves them)

| From | To |
|---|---|
| `tests/generated/login.spec.ts` | `tests/ui/login.spec.ts` |
| `tests/generated/login.api.spec.ts` | `tests/api/login.api.spec.ts` |

Commit `docs/test-cases/csv/login.csv` and `docs/test-cases/md/login.md` together (conventions 1a).

## 7. Human decisions after the review (2026-12-01)

The human answered the review's three questions on 2026-12-01 (quoted as selected). The verdict stays **APPROVED**.

1. **Where the intermittent AUTH-TC-028 bug is recorded:** "(b) Keep it in the reports only". It is recorded in section 5 of this review and in the engineer's report. The CSV Notes of AUTH-TC-028 stay unchanged.
2. **Minor finding 1 (AUTH-TC-031 step 5):** "(a) Promote now, fix as follow-up (Recommended)". The files in section 6 can be promoted now. Finding 1 stays open as a follow-up for test-automation-engineer, and for test-architect if it needs a framework change.
3. **The `.env` admin login returns 401 in the `setup` project:** "Wait for the daily reset". Until the next daily data reset (about 06:00 UTC), `ui` runs need `--no-deps`. After the reset, rerun the `setup` project to check that the admin login works again.

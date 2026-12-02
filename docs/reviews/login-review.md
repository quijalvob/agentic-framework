# Review: login (data-refactored specs, ADR 015)

- **Reviewed:** the data-refactored versions written on 2026-12-02: `tests/generated/login.spec.ts` (30 UI tests) and `tests/generated/login.api.spec.ts` (5 API tests). `--list` shows 37 because it also counts the 2 `setup` tests. This review replaces the earlier review (round 1, 2026-12-01) of the originals, which are now in `tests/ui/login.spec.ts` and `tests/api/login.api.spec.ts`.
- **Against:**
  - `docs/test-cases/csv/login.csv` (AUTH-TC-019 to AUTH-TC-040, all `Automated`)
  - `docs/conventions.md` sections 4, 5 ("No literal test data or expected app text in specs" and its exemptions), 8 and 9
  - ADR 015, plus ADR 007 and ADR 008 as amended, and ADR 012
  - the human decisions of 2026-12-02 (items 1 to 10 in the brief, including the signup-review answers on key names, environmental timeouts, the OAuth scope separator and assertion messages)
  - the originals in `tests/ui/` and `tests/api/`
- **Scope:** a data refactor. I checked that nothing in behaviour changed and that no literal test data or expected app text is left.
- **Date:** 2026-12-02. Runs between 02:19 and 02:29 UTC (well before the ~06:00 UTC data reset).

## 1. Verdict

**APPROVED**

The data refactor is clean, and it adds no findings:
- No literal test data or expected app text is left outside the confirmed exemptions, including in the `for … of [...]` arrays that the lint guard can't see.
- Every resolved value equals the original literal.
- Rendered titles (including variant labels), tags, `caseMeta` priorities, step titles and step order are identical to the originals.
- No assertion was weakened or dropped. Every changed line swaps one literal for one data reference, with the same matcher.

Typecheck and lint pass. In the repeated run, every non-bug test passed 3/3, and each of the 5 known product-bug tests failed 3/3 at the equivalent assertion with the same received value as the original. AUTH-TC-028, run once on its own, passed.

One Minor finding from the 2026-12-01 review is still open (finding 1, AUTH-TC-031 step 5). The refactor didn't change that code. The human already decided to promote with it as a follow-up (section 7), so it doesn't block.

## 2. Check results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **Pass** (exit 0) |
| `npx eslint tests/generated` (including the `noLiteralTestData` guard) | **Pass** (exit 0, no warnings) |
| `npx playwright test <both files> --list` | **Pass**: 37 (30 `ui` + 5 `api` + 2 `setup`). The 35 rendered titles are character-for-character identical to the originals' `--list`. |
| `npm run cases:md -- --check` | **Pass**: `login.md` up to date (22 cases, 95 steps). The CSV is unchanged by this refactor. |
| Run A: `--repeat-each=3 --grep-invert AUTH-TC-028`, with `setup`, config default of 3 workers, 02:19 to 02:23 UTC | **Pass** (3.9 min): 89 passed (87 spec tests + 2 `setup`), 15 failed. The 15 failures are exactly the 5 known product-bug tests, 3/3 each (table below). There were no flaky results, no timeouts, no unexpected failures and no skips. Both `setup` logins passed, including admin, so the `.env` admin 401 from 2026-12-01 is gone and `--no-deps` was not needed. |
| Run B: `--grep AUTH-TC-028`, once, on its own, 02:23 to 02:29 UTC | **Pass** (5.4 min) |
| `Locators:` / `Allure:` lines | Not produced: I ran with `--reporter=line`. Every failure in run A is a known assertion failure. The one "element not found" is AUTH-TC-035's `nav-sign-in`, which is the known product bug, not a broken locator. |

I ran the Playwright invocations one at a time, never overlapping.

**Expected product-bug failures (run A, each 3/3, at the equivalent assertion of the original with the same received value):**

| Test | Failing CSV step | Assertion (rewrite file:line, original line) | Expected | Received |
|---|---|---|---|---|
| AUTH-TC-023 | 4 | `login.spec.ts:221` (orig. `:228`) | `GET /users/me` with the token from before Sign out: 401 | 200 |
| AUTH-TC-026 (step 5) | 5 | `login.api.spec.ts:166` (orig. `:167`) | `GET /users/refresh` without a token: 401 | 500 |
| AUTH-TC-035 | 3 | `login.spec.ts:627` (orig. `:658`) | `nav-sign-in` visible | element not found |
| AUTH-TC-039 | 2 | `login.spec.ts:736` (orig. `:763`) | toggle has a non-empty accessible name (`/\S/`) | `""` (focus on the toggle passed just before, `:735`) |
| AUTH-TC-040 | 1 | `login.spec.ts:775` (orig. `:802`) | URL `/account$` | stays `https://practicesoftwaretesting.com/auth/login` |

None of them uses `test.fail()`, `expect.soft`, a skip, a retry or a looser matcher (conventions section 5, "Expected product bugs"). This matches the engineer's report for the rewrite.

**Engineer-reported results I did not re-run:** the run of the originals (the same 5 failed, AUTH-TC-040's register precondition once hit a 30 s timeout during a demo slowdown) and AUTH-TC-028 on the original. The original AUTH-TC-040 timeout is in the precondition, not in the spec under review, and an earlier run of the original failed at the known bug line. Under human decision 8 it counts as environmental, and it doesn't affect this verdict.

## 3. Findings

Severity counts (open): **Blocker 0 · Major 0 · Minor 1**. Finding 1 is carried over from the 2026-12-01 review. The refactor didn't introduce it.

| # | Severity | Case | File:Line | Issue | Suggested fix |
|---|---|---|---|---|---|
| 1 | Minor (carried over, open follow-up; human decision 2026-12-01: "(a) Promote now, fix as follow-up (Recommended)") | AUTH-TC-031 | `tests/generated/login.spec.ts:405-411` (was `:420-425` in the original) | In step 5, the "no POST /users/login request is sent" check has no reliable anchor. `email-error` already shows `loginTexts.invalidEmailFormat` from step 3, and step 4's value `injection.sqlCommentEmail` is still invalid, so `toHaveText` at `:408` passes at once without proving the submit handler ran, and `loginCalls.requests` at `:409` may be read before a request would be recorded. The result is almost certainly right today (the app validates synchronously), but a regression that sends the request could slip through this step. Steps 3 (`:392-398`), AUTH-TC-029, 032 (a)/(b) and 033 (a)-(e) are fine, because their error appears only after the click. Unchanged by this refactor. | As before: anchor step 5 on something only this click produces. If nothing observable changes, report "this needs a framework change" so test-architect can add a sanctioned settle step to `trackApiCalls`. Don't remove or loosen the assertion. |

### Checked and found correct (no finding)

- **No literal test data or expected app text left (decision 1, conventions section 5).** I read every line of both files and listed every remaining string and regex literal by script. All of them fall under the confirmed exemptions:
  - test and step titles, `TC026_TITLE`/`TC032_TITLE`/`TC033_TITLE`, tags, `caseMeta`, and case-ID keys such as `cases['AUTH-TC-024']`
  - HTTP methods and API paths in `waitForApiResponse`/`trackApiCalls`
  - response and OAuth parameter keys (`access_token`, `password`, `redirect_uri`, `response_type`, `scope`)
  - status codes, `null`, counts (`toHaveCount(0)`, `toHaveLength(0)`, the `attempt <= 2` / `<= 3` loops in AUTH-TC-020)
  - HTML attribute values (`type` `password`/`text`, `aria-live` `assertive`), `/\S/`, the app root `'/'`
  - key names `'Tab'`/`'Enter'` (`:734, :740, :745`, decision 7), the scope separator `' '` in `.split(' ')` (`:713`, decision 9), and the messages `'auth-token is replaced by a new token'` (`:300`) and `'precondition: GET /users/logout'` (`:608`) (decision 10)
  - also not data: `''` as an initial value or `?? ''` fallback, `not.toBe('')`, and `typeof … 'string'`
- **`for … of [...]` arrays the guard can't see:**
  - AUTH-TC-019 (`:69-73`): the three CSV step titles only. Exempt.
  - AUTH-TC-030 (`:359-366`): each tuple is a `navMenu` locator plus `appTexts.navMenu.userMenu.*`. No literal.
  - API AUTH-TC-025 (`login.api.spec.ts:90, :101, :110-114`): `account.email`/`unknownEmail`; `{}`, `{ email: unknownEmail }`, `{ password: wrongPassword }`; and `injection.sqli`, `injection.sqlCommentEmail`, `injection.scriptTag` with `wrongPassword`. No literal.
  - API AUTH-TC-027 (`login.api.spec.ts:200`): `tamperJwtSignature(token)` and `cases['AUTH-TC-027'].malformedToken`. No literal.
- **Values are unchanged.** I resolved every data reference with a script against the original literal, and all match:
  - `wrongPassword` 'wrongpass1' (length 10), `registrationData.password` (length 9), `injection.sqli` (11), `sqlCommentEmail` `admin'--`, `scriptTag` (25), so every `ofLength(x.length)` equals the original `ofLength(10/9/11/25)`
  - `displayName(person)` 'Test Customer', `person.firstName`/`lastName` 'Test'/'Customer'
  - `usersApi`: 'Unauthorized', 'Invalid login request', the account-locked text, 'Successfully logged out', 'Token is not valid', role 'user'; `tokenLifetimeSeconds` 300
  - `loginPage`: 'Email is required', 'Password is required' (via `sharedFieldErrors`), 'Email format is invalid', 'Password length is invalid', 'Invalid email or password'
  - 'Sign in', the six user-menu texts, 'Set New Password'
  - Google: host `accounts.google.com`, callback `/auth/cb/google/`, `response_type` `code`, scopes `openid`/`profile`/`email`
  - AUTH-TC-024 paths `/account` to `/account/messages`, AUTH-TC-036 `/account/invoices`, AUTH-TC-032 `a`/`ab`/`abc`, AUTH-TC-033 (a)-(e) emails, AUTH-TC-027 `not-a-jwt`
  - matchers: `urlEndsWith(<Page>.path)` builds the same regexes as before (the paths have no regex metacharacters). `REGISTER_URL` now comes from the new `RegisterPage.path` '/auth/register', the same as the old `/\/auth\/register$/`.
- **AUTH-TC-033 (f)/(g) emails.** `uniqueEmail({ domain: variant.domain })` returned `qa+20261202021916700@b` and `qa+20261202021916800@b.c` in a script check. That is the same shape as the old `uniqueEmail().replace(/@example\.com$/, '@b')` (`qa+20261202021916900@b`): the same local part and the same uniqueness guarantee (ADR 007 as amended), with the intended domain. The labels stay `qa+<yyyymmddhhmmssSSS>@b` / `…@b.c`, derived by `uniqueEmailLabel()`. The email is still computed inside the test, not in the table.
- **Routes (decision 3).** Every URL check uses `urlEndsWith(LoginPage/AccountPage/ProfilePage/ForgotPasswordPage/RegisterPage.path)`. The customer routes come from `CUSTOMER_ROUTES` via `login.json` route keys. No route literal is left in the specs. `AccountPage.path` and `ProfilePage.path` now read `CUSTOMER_ROUTES`, with unchanged values.
- **One value per meaning (decisions 4 and 5).**
  - `wrongPassword` is shared by 019, 020, 021, 025, 033 and 039. In every case the CSV gives 'wrongpass1' as a password that isn't the account's, so that's one meaning.
  - `injection.sqlCommentEmail` is shared by UI 031 and API 025 with the same meaning.
  - AUTH-TC-032's `a`/`ab`/`abc` stay in `login.json`, separate from signup's equal values.
  - `usersApi.unauthorized` is one text from one producer, used for both `body.error` (POST /users/login) and `body.message` (GET /users/me).
- **Behaviour is identical to the originals.**
  - A script diff of the rendered `--list` titles shows no difference (35 tests). A script diff of all `test.step` titles, the AUTH-TC-019 step-title array, and every `tag:`/`caseMeta` pair, in source order, shows no difference (90 UI steps, 20 API steps).
  - A full source diff shows only literal → data-reference swaps, the removal of the spec-level variant arrays (now `loginData.cases[...]`, ADR 008 as amended), the local `ofLength` moved to `utils/matchers.ts`, and one added comment on the scope format (`:712`).
  - **AUTH-TC-026 split confirmed:** both the original and the rewrite have `AUTH-TC-026 (steps 1-4)` (GET /users/me, logout, me, refresh with the token) and `AUTH-TC-026 (step 5)` (refresh without a token), with the same tags and P2.
  - Dates are still computed after the `relativeDateWindow()` skip line (`buildRegisterPayload()` inside each test).
- **Tags and priorities.** All 22 cases match the CSV in order: P1 for 019 to 025, P2 for 026 to 031, P3 for 032 to 037, P4 for 038 to 040.
- **Imports (section 4).** `test`/`expect` come from `fixtures/`. Data comes from `utils/test-data`, `utils/factories` and `utils/matchers`, and no `test-data/*.json` is imported. No Allure imports.
- **Reliability rules.** No `waitForTimeout`, `test.only`, `test.fixme`, `test.fail`, `expect.soft`, `page.pause()`, raw locators, XPath, `process.env`, credentials or `console` calls. The only skips are the conditional `relativeDateWindow()` lines. `waitForTokenExpiry` stays the only fixed wait, with `TOKEN_EXPIRY_TEST_TIMEOUT_MS` set first. Session handling (ADR 012) is unchanged. No `.env` credentials are used, so the trace-off rule of section 9 doesn't apply.

## 4. Coverage gaps

No test case ID or variant is missing. All 22 Automated cases have their tests: 35 tests, including 3 variant cases (024, 032, 033) and 1 step-group split (026).

These steps are written but don't run today, because a hard `expect` stops at an earlier product-bug failure. Nothing about them changed in this refactor:

| Case | Coded but not reached today |
|---|---|
| AUTH-TC-039 | Steps 3 to 6, because step 2 fails. The human decided "(a) Keep one test", so keyboard toggling and the `aria-live` announcement aren't verified until the accessible name is fixed. |
| AUTH-TC-035 | Step 3: the assertions after `nav-sign-in` (`nav-menu` not present, `auth-token` cleared) |
| AUTH-TC-040 | Step 1: the assertions after the URL (heading 'My account', `login-form` hidden) |

When these bugs are fixed, run these tests 3 times. Their remaining assertions haven't been observed passing in automation yet.

## 5. Suspected product bugs (unchanged; reconfirmed by run A on 2026-12-02)

1. **AUTH-TC-023:** a token stays valid after UI Sign out. Log in with a token, Sign out, then send `GET /users/me` with the old token: 200 (expected 401). The UI never calls `GET /users/logout`. Reconfirmed 3/3.
2. **AUTH-TC-026 (step 5):** `GET /users/refresh` without an Authorization header returns 500 (expected 401). Reconfirmed 3/3.
3. **AUTH-TC-035:** invalidate a token with `GET /users/logout`, store it as `auth-token` and open `/`: the nav shows neither `nav-sign-in` nor `nav-menu`. Reconfirmed 3/3.
4. **AUTH-TC-039:** the password show/hide button on `/auth/login` has no accessible name (`""`). Reconfirmed 3/3.
5. **AUTH-TC-040:** opening `/auth/login` while logged in doesn't redirect to `/account`. Reconfirmed 3/3.
6. **AUTH-TC-028 (intermittent):** after the token expires, opening My profile refreshes the token, and the new token was once rejected with 401 about 1 s after it was issued (an `nbf`/clock race is suspected). Run history: 2026-12-01 engineer 1 fail and 1 pass, reviewer 1 pass; 2026-12-02 engineer 1 pass on the original and 1 pass on the rewrite (as reported), and this review 1 pass on the rewrite. That is **1 failure in 6 runs** so far. As decided, it is recorded in the reports only (section 7).

## 6. Files ready to promote (a human moves them)

A human moves these files over the originals. Agents never write to `tests/ui/` or `tests/api/`.

| From | To |
|---|---|
| `tests/generated/login.spec.ts` | `tests/ui/login.spec.ts` |
| `tests/generated/login.api.spec.ts` | `tests/api/login.api.spec.ts` |

Both files must stay as they are: the 5 suspected product-bug failures are intended (conventions section 5, "Expected product bugs"). The foundation they depend on (`test-data/*.json`, `utils/test-data.ts`, `utils/matchers.ts`, `pages/routes.ts`, the `pages/` and `utils/factories.ts` changes, ADR 015) must be committed with them.

Follow-ups (no spec change needed):
- test-architect: add keyboard key names (decision 7) and assertion and poll messages (decision 10) to the exemption list in conventions section 5. Also add the OAuth scope separator (decision 9), if it should be listed explicitly.
- test-architect: after promotion of both login and signup, extend the `noLiteralTestData` guard's `files` in `eslint.config.mjs` to `tests/ui/` and `tests/api/` (ADR 015).
- test-automation-engineer (and test-architect if a framework change is needed): Minor finding 1 (AUTH-TC-031 step 5).

## 7. Human decisions that still apply

From the 2026-12-01 review (quoted as selected):
1. **Where the intermittent AUTH-TC-028 bug is recorded:** "(b) Keep it in the reports only". It is recorded in section 5 of this review. The CSV Notes of AUTH-TC-028 stay unchanged.
2. **Minor finding 1 (AUTH-TC-031 step 5):** "(a) Promote now, fix as follow-up (Recommended)". It is still open and still doesn't block promotion.
3. **The `.env` admin login returned 401 in the `setup` project:** "Wait for the daily reset". **Resolved:** both `setup` logins passed in runs A and B on 2026-12-02, so `--no-deps` is no longer needed.

From 2026-12-02 (the brief for this review): decisions 1 to 10, including key names exempt "(a) Exempt (Recommended)", demo-slowdown timeouts "(b) Accept as environmental", the OAuth scope separator "(a) Exempt (Recommended)", and assertion and poll messages "Yes, not data (Recommended)".

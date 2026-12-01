# Test cases: login

> Generated from docs/test-cases/csv/login.csv by tools/csv-to-md.mjs. Don't edit this file; edit the CSV and regenerate.
>
> Regenerate with `npm run cases:md -- login`.

## Summary

**22 test cases, 95 steps.**

- **Priority:** P1: 7 · P2: 6 · P3: 6 · P4: 3
- **Layer:** UI: 18 · API: 4
- **Automation Status:** Automated: 22
- **Tags:** `@smoke`: 2 · `@regression`: 22 · `@ui`: 18 · `@api`: 4 · `@negative`: 7 · `@boundary`: 2 · `@security`: 8

## Overview

| ID | Title | Priority | Layer | Tags | Status | Steps |
|---|---|---|---|---|---|---:|
| [AUTH-TC-019](#auth-tc-019) | Three consecutive wrong passwords lock the account and the correct password is then refused in the login UI | P1 | UI | `@regression` `@ui` `@security` `@negative` | Automated | 7 |
| [AUTH-TC-020](#auth-tc-020) | POST /users/login locks an account after 3 consecutive failures and a successful login resets the count | P1 | API | `@regression` `@api` `@security` `@boundary` | Automated | 7 |
| [AUTH-TC-021](#auth-tc-021) | A wrong password for an existing account and an unknown email show the same login error | P1 | UI | `@regression` `@ui` `@security` `@negative` | Automated | 5 |
| [AUTH-TC-022](#auth-tc-022) | Sign out removes the token, returns to login and the Back button shows no account data | P1 | UI | `@smoke` `@regression` `@ui` | Automated | 4 |
| [AUTH-TC-023](#auth-tc-023) | A token captured before Sign out is rejected by the API after Sign out | P1 | UI | `@regression` `@ui` `@security` | Automated | 4 |
| [AUTH-TC-024](#auth-tc-024) | Customer routes opened anonymously redirect to the login page | P1 | UI | `@regression` `@ui` `@security` | Automated | 1 |
| [AUTH-TC-025](#auth-tc-025) | POST /users/login returns a token for valid credentials and 401 for wrong, unknown, missing or injected input | P1 | API | `@smoke` `@regression` `@api` `@negative` | Automated | 9 |
| [AUTH-TC-026](#auth-tc-026) | GET /users/logout invalidates the token and GET /users/refresh rejects missing or invalid tokens with 401 | P2 | API | `@regression` `@api` `@security` | Automated | 5 |
| [AUTH-TC-027](#auth-tc-027) | GET /users/me returns the own profile for a valid token and 401 without a token or with a tampered or malformed token | P2 | API | `@regression` `@api` `@security` | Automated | 4 |
| [AUTH-TC-028](#auth-tc-028) | An expired session token is rejected by the API and refreshed on the next navigation | P2 | UI | `@regression` `@ui` | Automated | 5 |
| [AUTH-TC-029](#auth-tc-029) | Submitting the empty login form shows both required messages and sends no request | P2 | UI | `@regression` `@ui` `@negative` | Automated | 2 |
| [AUTH-TC-030](#auth-tc-030) | The navigation shows Sign in to anonymous users and the customer menu to a logged-in customer | P2 | UI | `@regression` `@ui` | Automated | 4 |
| [AUTH-TC-031](#auth-tc-031) | Injection strings in the login form are blocked by the client or rejected with the generic error and never log in | P2 | UI | `@regression` `@ui` `@security` `@negative` | Automated | 9 |
| [AUTH-TC-032](#auth-tc-032) | Password length on the login form: 1 and 2 characters are rejected on the client and 3 characters reach the API | P3 | UI | `@regression` `@ui` `@negative` `@boundary` | Automated | 3 |
| [AUTH-TC-033](#auth-tc-033) | Email format on the login form: malformed addresses are rejected on the client and addresses without a top-level domain are accepted | P3 | UI | `@regression` `@ui` `@negative` | Automated | 3 |
| [AUTH-TC-034](#auth-tc-034) | Login accepts the registered email typed in upper case | P3 | UI | `@regression` `@ui` | Automated | 3 |
| [AUTH-TC-035](#auth-tc-035) | A stored token that the API rejects before it expires still leaves Sign in in the navigation and is cleared | P3 | UI | `@regression` `@ui` | Automated | 3 |
| [AUTH-TC-036](#auth-tc-036) | Logging in after being redirected from a protected page lands on the account overview | P3 | UI | `@regression` `@ui` | Automated | 4 |
| [AUTH-TC-037](#auth-tc-037) | The Forgot your Password and Register your account links on the login page open their pages | P3 | UI | `@regression` `@ui` | Automated | 4 |
| [AUTH-TC-038](#auth-tc-038) | The Sign in with Google button has an accessible name and opens the Google OAuth sign-in in a popup | P4 | UI | `@regression` `@ui` | Automated | 2 |
| [AUTH-TC-039](#auth-tc-039) | The password show/hide button has an accessible name and works by keyboard and the login error is announced | P4 | UI | `@regression` `@ui` | Automated | 6 |
| [AUTH-TC-040](#auth-tc-040) | Opening /auth/login while logged in redirects to the account area | P4 | UI | `@regression` `@ui` | Automated | 1 |

## <a id="auth-tc-019"></a>AUTH-TC-019: Three consecutive wrong passwords lock the account and the correct password is then refused in the login UI

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@security` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/login. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. Account A stays locked after this case.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Email address \*' (data-test email) | \<unique-email> of account A | Textbox 'Email address \*' has value \<unique-email> |
| 2 | Type into textbox 'Password \*' (data-test password) | wrongpass1 | Textbox 'Password \*' contains 10 characters |
| 3 | Click button 'Login' (data-test login-submit) | 1st wrong attempt | POST /users/login returns 401; login-error text is 'Invalid email or password'; URL remains /auth/login |
| 4 | Click button 'Login' (data-test login-submit) again without changing the fields | 2nd wrong attempt (Email and Password unchanged) | POST /users/login returns 401; login-error text is 'Invalid email or password'; URL remains /auth/login |
| 5 | Click button 'Login' (data-test login-submit) again without changing the fields | 3rd wrong attempt (Email and Password unchanged) | POST /users/login returns 401; login-error text is 'Invalid email or password'; URL remains /auth/login |
| 6 | Replace the value of textbox 'Password \*' (data-test password) | Abcdef1!x (the correct password of account A) | Textbox 'Password \*' contains 9 characters |
| 7 | Click button 'Login' (data-test login-submit) | 4th attempt, correct password | POST /users/login returns 423 with body.error 'Account locked, too many failed attempts. Please contact the administrator.'; login-error text is 'Account locked, too many failed attempts. Please contact the administrator.'; URL remains /auth/login; localStorage has no auth-token |

**Notes:** AUTH-IDEA-027. Human decision 2026-11-25 (answer 4a): assert the exact rule observed live 2026-11-25 - 3 consecutive failures lock the account and the 4th attempt gets 423 even with the correct password (counter reset in AUTH-TC-020). Answer 4b, recorded and not asserted (suspected security finding): an unknown email never gets 423, so the lock reveals which emails have an account. Answer 3 (AUTH-IDEA-033, no case): risk - no rate limiting per client observed (about 27 failed POST /users/login from one client, 10 within 3 s, all 401, no 429 or Retry-After). Lock duration not observed; the message says to contact the administrator.

[Back to overview](#overview)

## <a id="auth-tc-020"></a>AUTH-TC-020: POST /users/login locks an account after 3 consecutive failures and a successful login resets the count

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@api` `@security` `@boundary` · **Status:** Automated

**Preconditions:** No authentication. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. Account A stays locked after this case.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send POST /users/login | Body: {email: \<unique-email>, password: 'wrongpass1'} (1st failure) | Status 401; body.error is 'Unauthorized' |
| 2 | Send POST /users/login | Body: {email: \<unique-email>, password: 'wrongpass1'} (2nd consecutive failure) | Status 401; body.error is 'Unauthorized' |
| 3 | Send POST /users/login | Body: {email: \<unique-email>, password: 'Abcdef1!x'} (correct password after 2 failures) | Status 200; body.access_token is a non-empty string |
| 4 | Send POST /users/login | Body: {email: \<unique-email>, password: 'wrongpass1'} (1st failure after the successful login) | Status 401; body.error is 'Unauthorized' |
| 5 | Send POST /users/login | Body: {email: \<unique-email>, password: 'wrongpass1'} (2nd failure after the successful login) | Status 401; body.error is 'Unauthorized' |
| 6 | Send POST /users/login | Body: {email: \<unique-email>, password: 'wrongpass1'} (3rd failure after the successful login) | Status 401; body.error is 'Unauthorized' |
| 7 | Send POST /users/login | Body: {email: \<unique-email>, password: 'Abcdef1!x'} (correct password after 3 consecutive failures) | Status 423; body.error is 'Account locked, too many failed attempts. Please contact the administrator.'; body has no key 'access_token' |

**Notes:** AUTH-IDEA-027. Human decision 2026-11-25 (answer 4a): assert the exact rule, including the threshold of 3 and the reset after a success. The whole sequence was confirmed live 2026-11-25 with a second throwaway account. Step 3 proves 2 failures (threshold - 1) do not lock; step 7 proves 3 failures do.

[Back to overview](#overview)

## <a id="auth-tc-021"></a>AUTH-TC-021: A wrong password for an existing account and an unknown email show the same login error

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@security` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/login. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. \<unknown-email> is a second fresh qa+\<yyyymmddhhmmssSSS>@example.com value that is never registered.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Email address \*' (data-test email) | \<unique-email> of account A | Textbox 'Email address \*' has value \<unique-email> |
| 2 | Type into textbox 'Password \*' (data-test password) | wrongpass1 | Textbox 'Password \*' contains 10 characters |
| 3 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 401; login-error text is 'Invalid email or password'; URL remains /auth/login; localStorage has no auth-token |
| 4 | Replace the value of textbox 'Email address \*' (data-test email) | \<unknown-email> | Textbox 'Email address \*' has value \<unknown-email> |
| 5 | Click button 'Login' (data-test login-submit) | Password still 'wrongpass1' | POST /users/login returns 401; login-error text is 'Invalid email or password' (identical to step 3); URL remains /auth/login; localStorage has no auth-token |

**Notes:** AUTH-IDEA-026. Confirmed live 2026-11-25. Step 3 overlaps AUTH-TC-002 step 6; it is kept because this case asserts that both messages are identical. Account A gets 1 failed attempt, below the lock threshold of 3 (AUTH-TC-019). Answer 4b: after 3 failures only an existing account gets the 423 lock message - recorded in AUTH-TC-019, not asserted.

[Back to overview](#overview)

## <a id="auth-tc-022"></a>AUTH-TC-022: Sign out removes the token, returns to login and the Back button shows no account data

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@smoke` `@regression` `@ui` · **Status:** Automated

**Preconditions:** Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. Browser logged in as account A by storing the access_token from POST /users/login as localStorage auth-token before the first navigation (not through the login UI).

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /account | URL: /account | Heading 'My account' is visible; button nav-menu shows 'Test Customer' |
| 2 | Click button nav-menu (data-test nav-menu) | - | Link 'Sign out' (data-test nav-sign-out) is visible |
| 3 | Click link 'Sign out' (data-test nav-sign-out) | - | URL changes to /auth/login; heading 'Login' is visible; link 'Sign in' (data-test nav-sign-in) is visible; button nav-menu is not present; localStorage has no auth-token |
| 4 | Press the browser Back button | - | URL is /auth/login; heading 'Login' is visible; heading 'My account' is not visible; text 'Test Customer' is not on the page; link nav-sign-in is visible |

**Notes:** AUTH-IDEA-028. Confirmed live 2026-11-25: after Sign out the Back button opens /account, which redirects to /auth/login. Sign out sends no request to the server; token reuse after Sign out is AUTH-TC-023.

[Back to overview](#overview)

## <a id="auth-tc-023"></a>AUTH-TC-023: A token captured before Sign out is rejected by the API after Sign out

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@security` · **Status:** Automated

**Preconditions:** Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. Browser logged in as account A by storing the access_token from POST /users/login as localStorage auth-token before the first navigation (not through the login UI); \<token> is that access_token. All steps run within 4 minutes of the login (the token lives 5 minutes).

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /account | URL: /account | Heading 'My account' is visible; localStorage auth-token equals \<token> |
| 2 | Click button nav-menu (data-test nav-menu) | - | Link 'Sign out' (data-test nav-sign-out) is visible |
| 3 | Click link 'Sign out' (data-test nav-sign-out) | - | URL changes to /auth/login; localStorage has no auth-token |
| 4 | Send GET /users/me | Header Authorization: Bearer \<token> | Status 401; body.message is 'Unauthorized' |

**Notes:** AUTH-IDEA-030. Human decision 2026-11-25 (answer 1a): the token must be rejected after a UI Sign out. Live 2026-11-25: Sign out sent no request to the server and GET /users/me with the old token returned 200 until its exp, so step 4 fails today - suspected product bug (the UI never calls GET /users/logout, which does invalidate tokens, see AUTH-TC-026). Step 4 must run before the token's exp, otherwise a 401 proves nothing.

[Back to overview](#overview)

## <a id="auth-tc-024"></a>AUTH-TC-024: Customer routes opened anonymously redirect to the login page

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@security` · **Status:** Automated

**Preconditions:** Browser is anonymous (no auth-token in localStorage).

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to the customer route | One variant per iteration: (a) /account; (b) /account/profile; (c) /account/invoices; (d) /account/favorites; (e) /account/messages | URL changes to /auth/login; heading 'Login' is visible; link nav-sign-in is visible; button nav-menu is not present |

**Notes:** AUTH-IDEA-029. All 5 routes confirmed live 2026-11-25. The redirect URL carries no return parameter; where the user lands after logging in is AUTH-TC-036. \[Automation] tests: (a), (b), (c), (d), (e); failing: none

[Back to overview](#overview)

## <a id="auth-tc-025"></a>AUTH-TC-025: POST /users/login returns a token for valid credentials and 401 for wrong, unknown, missing or injected input

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@smoke` `@regression` `@api` `@negative` · **Status:** Automated

**Preconditions:** No authentication. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. \<unknown-email> is a second fresh qa+\<yyyymmddhhmmssSSS>@example.com value that is never registered. \<sqli> is the 11-character string ' OR '1'='1 (apostrophe, space, OR, space, apostrophe, 1, apostrophe, equals sign, apostrophe, 1).

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send POST /users/login | Body: {email: \<unique-email>, password: 'Abcdef1!x'} | Status 200; body.access_token is a non-empty string; the decoded JWT payload claim 'role' equals 'user'; claim 'exp' minus claim 'iat' equals 300 |
| 2 | Send POST /users/login | Body: {email: \<unique-email>, password: 'wrongpass1'} | Status 401; body.error is 'Unauthorized'; body has no key 'access_token' |
| 3 | Send POST /users/login | Body: {email: \<unknown-email>, password: 'wrongpass1'} | Status 401; body.error is 'Unauthorized'; body has no key 'access_token' |
| 4 | Send POST /users/login | Body: {} | Status 401; body.error is 'Invalid login request' |
| 5 | Send POST /users/login | Body: {email: \<unknown-email>} (no password key) | Status 401; body.error is 'Invalid login request' |
| 6 | Send POST /users/login | Body: {password: 'wrongpass1'} (no email key) | Status 401; body.error is 'Invalid login request' |
| 7 | Send POST /users/login | Body: {email: \<sqli>, password: \<sqli>} | Status 401; body.error is 'Unauthorized'; body has no key 'access_token' |
| 8 | Send POST /users/login | Body: {email: admin'--, password: 'wrongpass1'} (email is the 7-character string admin'--) | Status 401; body.error is 'Unauthorized'; body has no key 'access_token' |
| 9 | Send POST /users/login | Body: {email: '\<script>alert(1)\</script>', password: '\<script>alert(1)\</script>'} | Status 401; body.error is 'Unauthorized'; body has no key 'access_token' |

**Notes:** AUTH-IDEA-031 and AUTH-IDEA-037 (server side). Human decision 2026-11-25 (answer 2a): today's response is expected for a missing field - 401 {error: 'Invalid login request'} with no per-field errors. All results confirmed live 2026-11-25. Failure bodies use the key 'error', not 'message'. Account A gets 1 failed attempt (step 2), below the lock threshold of 3; steps 3 to 9 use unknown or invalid emails only.

[Back to overview](#overview)

## <a id="auth-tc-026"></a>AUTH-TC-026: GET /users/logout invalidates the token and GET /users/refresh rejects missing or invalid tokens with 401

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@api` `@security` · **Status:** Automated

**Preconditions:** No authentication. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. \<token> is body.access_token from POST /users/login with account A's credentials, sent in this run less than 4 minutes before step 1.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send GET /users/me | Header Authorization: Bearer \<token> | Status 200; body.email equals \<unique-email> |
| 2 | Send GET /users/logout | Header Authorization: Bearer \<token> | Status 200; body.message is 'Successfully logged out' |
| 3 | Send GET /users/me | Header Authorization: Bearer \<token> | Status 401; body.message is 'Unauthorized' |
| 4 | Send GET /users/refresh | Header Authorization: Bearer \<token> (logged out in step 2) | Status 401; body.message is 'Token is not valid' |
| 5 | Send GET /users/refresh | No Authorization header | Status 401 |

**Notes:** AUTH-IDEA-030 (answer 1a, 2026-11-25: the API step showing that GET /users/logout works) and AUTH-IDEA-035 (answer 5a, 2026-11-25: GET /users/refresh without a token must return 401). Live 2026-11-25: steps 1 to 4 pass; step 5 returned 500 {message: 'Server Error'}, so it fails today - suspected product bug (the app sends this call on every anonymous redirect to /auth/login and after Sign out). Step 5 does not depend on steps 1 to 4. \[Automation] tests: (steps 1-4), (step 5); failing: (step 5) suspected product bug

[Back to overview](#overview)

## <a id="auth-tc-027"></a>AUTH-TC-027: GET /users/me returns the own profile for a valid token and 401 without a token or with a tampered or malformed token

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@api` `@security` · **Status:** Automated

**Preconditions:** No authentication. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'); \<account-id> is body.id of that register response. Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. \<token> is body.access_token from POST /users/login with account A's credentials, sent in this run. \<tampered-token> is \<token> with the first character after the second '.' (the signature) replaced by a different base64url character.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send GET /users/me | No Authorization header | Status 401; body.message is 'Unauthorized' |
| 2 | Send GET /users/me | Header Authorization: Bearer \<token> | Status 200; body.id equals \<account-id>; body.email equals \<unique-email>; body.first_name is 'Test'; body.last_name is 'Customer'; body has no key 'password' |
| 3 | Send GET /users/me | Header Authorization: Bearer \<tampered-token> | Status 401; body.message is 'Unauthorized' |
| 4 | Send GET /users/me | Header Authorization: Bearer not-a-jwt | Status 401; body.message is 'Unauthorized' |

**Notes:** AUTH-IDEA-032. Confirmed live 2026-11-25. The expired-token variant needs a real wait of more than 5 minutes and is in AUTH-TC-028 (answer 5b).

[Back to overview](#overview)

## <a id="auth-tc-028"></a>AUTH-TC-028: An expired session token is rejected by the API and refreshed on the next navigation

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. Browser logged in as account A by storing the access_token from POST /users/login as localStorage auth-token before the first navigation (not through the login UI); \<token> is that access_token and \<exp> is its decoded 'exp' claim (iat + 300 s). Long-running: the case waits more than 5 minutes in real time.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /account | URL: /account | Heading 'My account' is visible; button nav-menu shows 'Test Customer' |
| 2 | Stay on /account until the current UTC time is past \<exp> | Wait until \<exp> + 10 seconds | URL remains /account |
| 3 | Send GET /users/me | Header Authorization: Bearer \<token> (now expired) | Status 401; body.message is 'Unauthorized' |
| 4 | Click button nav-menu (data-test nav-menu) | - | Link 'My profile' (data-test nav-my-profile) is visible |
| 5 | Click link 'My profile' (data-test nav-my-profile) | - | GET /users/refresh returns 200; URL is /account/profile; heading 'Profile' is visible; textbox 'First name' (data-test first-name) has value 'Test'; localStorage auth-token differs from \<token> and its 'exp' claim is later than \<exp>; link nav-sign-in is not present |

**Notes:** AUTH-IDEA-035 and the expired-token variant of AUTH-IDEA-032. Human decision 2026-11-25 (answer 5b): one long Candidate case with a long per-test timeout, tagged @regression only; the server checks exp, so the clock cannot be faked. The wait in step 2 must not use waitForTimeout (conventions section 5); if no helper exists, report a framework change. Observed live 2026-11-25: no refresh before the action, then GET /users/me 401 followed by GET /users/refresh 200 and the profile loaded. The 500 from /users/refresh seen during exploration is the call without a token (AUTH-TC-026 step 5).

[Back to overview](#overview)

## <a id="auth-tc-029"></a>AUTH-TC-029: Submitting the empty login form shows both required messages and sends no request

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /auth/login | URL: /auth/login | Heading 'Login' is visible; button 'Login' (data-test login-submit) is visible |
| 2 | Click button 'Login' (data-test login-submit) | Email address and Password left empty | No POST /users/login request is sent; email-error text is 'Email is required'; password-error text is 'Password is required'; URL remains /auth/login |

**Notes:** AUTH-IDEA-034. Texts confirmed live 2026-11-25.

[Back to overview](#overview)

## <a id="auth-tc-030"></a>AUTH-TC-030: The navigation shows Sign in to anonymous users and the customer menu to a logged-in customer

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. \<token> is body.access_token from POST /users/login with account A's credentials, sent in this run.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to / | URL: / | Link 'Sign in' (data-test nav-sign-in) is visible with text 'Sign in'; button nav-menu is not present |
| 2 | Store \<token> in localStorage | Key: auth-token; value: \<token> | localStorage auth-token equals \<token> |
| 3 | Reload the page | URL: / | Button nav-menu shows 'Test Customer'; link nav-sign-in is not present |
| 4 | Click button nav-menu (data-test nav-menu) | - | These links are visible with exactly these texts: nav-my-account 'My account'; nav-my-favorites 'My favorites'; nav-my-profile 'My profile'; nav-my-invoices 'My invoices'; nav-my-messages 'My messages'; nav-sign-out 'Sign out' |

**Notes:** AUTH-IDEA-036. Confirmed live 2026-11-25. The admin navigation is out of scope (no admin role in this idea; shared admin credentials are not used). Only the nav-menu name overlaps AUTH-TC-001 step 14.

[Back to overview](#overview)

## <a id="auth-tc-031"></a>AUTH-TC-031: Injection strings in the login form are blocked by the client or rejected with the generic error and never log in

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@security` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/login. \<unknown-email> is a fresh qa+\<yyyymmddhhmmssSSS>@example.com value that is never registered. \<sqli> is the 11-character string ' OR '1'='1 (apostrophe, space, OR, space, apostrophe, 1, apostrophe, equals sign, apostrophe, 1). A page dialog listener records every JavaScript dialog.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Email address \*' (data-test email) | \<sqli> | Textbox 'Email address \*' has value \<sqli> |
| 2 | Type into textbox 'Password \*' (data-test password) | \<sqli> | Textbox 'Password \*' contains 11 characters |
| 3 | Click button 'Login' (data-test login-submit) | - | email-error text is 'Email format is invalid'; no POST /users/login request is sent; URL remains /auth/login |
| 4 | Replace the value of textbox 'Email address \*' (data-test email) | admin'-- (7 characters) | Textbox 'Email address \*' has value admin'-- |
| 5 | Click button 'Login' (data-test login-submit) | - | email-error text is 'Email format is invalid'; no POST /users/login request is sent; URL remains /auth/login |
| 6 | Replace the value of textbox 'Email address \*' (data-test email) | \<unknown-email> | Textbox 'Email address \*' has value \<unknown-email>; email-error is not shown |
| 7 | Click button 'Login' (data-test login-submit) | Password still \<sqli> | POST /users/login returns 401; login-error text is 'Invalid email or password'; URL remains /auth/login; localStorage has no auth-token |
| 8 | Replace the value of textbox 'Password \*' (data-test password) | \<script>alert(1)\</script> (25 characters) | Textbox 'Password \*' contains 25 characters |
| 9 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 401; login-error text is 'Invalid email or password'; URL remains /auth/login; localStorage has no auth-token; no JavaScript dialog was opened |

**Notes:** AUTH-IDEA-037. Confirmed live 2026-11-25: the client rejects both injection emails; the server answers injection payloads with 401 (AUTH-TC-025 steps 7 to 9). Uses an unknown email only, so no account is locked.

[Back to overview](#overview)

## <a id="auth-tc-032"></a>AUTH-TC-032: Password length on the login form: 1 and 2 characters are rejected on the client and 3 characters reach the API

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@negative` `@boundary` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/login. \<unknown-email> is a fresh qa+\<yyyymmddhhmmssSSS>@example.com value that is never registered.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Email address \*' (data-test email) | \<unknown-email> | Textbox 'Email address \*' has value \<unknown-email> |
| 2 | Type into textbox 'Password \*' (data-test password) | One variant per iteration: (a) a (1 character, min-2); (b) ab (2 characters, min-1); (c) abc (3 characters, min) | Textbox 'Password \*' contains (a) 1 (b) 2 (c) 3 characters |
| 3 | Click button 'Login' (data-test login-submit) | - | (a) and (b): password-error text is 'Password length is invalid', no POST /users/login request is sent and URL remains /auth/login; (c): password-error is not shown, POST /users/login returns 401 and login-error text is 'Invalid email or password' |

**Notes:** AUTH-IDEA-038. Confirmed live 2026-11-25. Documents the current client rule: minimum 3 characters at login versus 8 at registration (exploration open question 5 is still open; this case asserts today's rule). \[Automation] tests: (a), (b), (c); failing: none

[Back to overview](#overview)

## <a id="auth-tc-033"></a>AUTH-TC-033: Email format on the login form: malformed addresses are rejected on the client and addresses without a top-level domain are accepted

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/login.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Password \*' (data-test password) | wrongpass1 | Textbox 'Password \*' contains 10 characters |
| 2 | Type into textbox 'Email address \*' (data-test email) | One variant per iteration: (a) plainaddress; (b) @example.com; (c) user@; (d) user@@example.com; (e) a b@example.com; (f) qa+\<yyyymmddhhmmssSSS>@b (no top-level domain, like a@b); (g) qa+\<yyyymmddhhmmssSSS>@b.c (like a@b.c) | Textbox 'Email address \*' has the entered value |
| 3 | Click button 'Login' (data-test login-submit) | - | (a) to (e): email-error text is 'Email format is invalid', no POST /users/login request is sent and URL remains /auth/login; (f) and (g): email-error is not shown, POST /users/login returns 401 and login-error text is 'Invalid email or password' |

**Notes:** AUTH-IDEA-039. Human decision 2026-11-25 (answer 8a): an address without a top-level domain (like a@b) is accepted. All variants confirmed live 2026-11-25 (with a@b and a@b.c for (f) and (g)). (f) and (g) use unique local parts so that a shared account someone else registered (and possibly locked) cannot change the result. \[Automation] tests: (a), (b), (c), (d), (e), (f), (g); failing: none

[Back to overview](#overview)

## <a id="auth-tc-034"></a>AUTH-TC-034: Login accepts the registered email typed in upper case

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/login. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Email address \*' (data-test email) | \<unique-email> converted to upper case (for example QA+20261125011908478@EXAMPLE.COM) | Textbox 'Email address \*' has the upper-case value |
| 2 | Type into textbox 'Password \*' (data-test password) | Abcdef1!x | Textbox 'Password \*' contains 9 characters |
| 3 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 200; URL is /account; heading 'My account' is visible; button nav-menu shows 'Test Customer' |

**Notes:** AUTH-IDEA-040. Confirmed live 2026-11-25. Wait for GET /users/me 200 before asserting nav-menu (conventions section 5, the first call after login returns 401).

[Back to overview](#overview)

## <a id="auth-tc-035"></a>AUTH-TC-035: A stored token that the API rejects before it expires still leaves Sign in in the navigation and is cleared

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. \<token> is body.access_token from POST /users/login with account A's credentials, then invalidated by GET /users/logout with Authorization: Bearer \<token> (200). All steps run within 4 minutes of the login, so \<token> is rejected but not yet expired.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to / | URL: / | Link 'Sign in' (data-test nav-sign-in) is visible with text 'Sign in'; button nav-menu is not present |
| 2 | Store \<token> in localStorage | Key: auth-token; value: \<token> | localStorage auth-token equals \<token> |
| 3 | Navigate to / | URL: / | GET /users/me returns 401; link 'Sign in' (data-test nav-sign-in) is visible; button nav-menu is not present; localStorage has no auth-token |

**Notes:** AUTH-IDEA-041, expected result as written in the idea. Live 2026-11-25 (and exploration defect 2): the nav showed neither nav-sign-in nor nav-menu and auth-token stayed in localStorage until exp, so step 3 fails today - suspected product bug. GET /users/logout is used to get a token the server rejects before exp (confirmed live).

[Back to overview](#overview)

## <a id="auth-tc-036"></a>AUTH-TC-036: Logging in after being redirected from a protected page lands on the account overview

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous. Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /account/invoices | URL: /account/invoices | URL changes to /auth/login; heading 'Login' is visible |
| 2 | Type into textbox 'Email address \*' (data-test email) | \<unique-email> of account A | Textbox 'Email address \*' has value \<unique-email> |
| 3 | Type into textbox 'Password \*' (data-test password) | Abcdef1!x | Textbox 'Password \*' contains 9 characters |
| 4 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 200; URL is /account; heading 'My account' is visible |

**Notes:** AUTH-IDEA-042. Human decision 2026-11-25 (answer 6b): the user always lands on /account; no return to the requested page is expected. Live 2026-11-25: the redirect to /auth/login carries no return parameter and login from there (tried from /account/messages) landed on /account.

[Back to overview](#overview)

## <a id="auth-tc-037"></a>AUTH-TC-037: The Forgot your Password and Register your account links on the login page open their pages

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /auth/login | URL: /auth/login | Heading 'Login' is visible |
| 2 | Click link 'Forgot your Password?' (data-test forgot-password-link) | - | URL changes to /auth/forgot-password; heading 'Forgot Password' is visible; textbox 'Email address \*' (data-test email) is visible; button forgot-password-submit has value 'Set New Password' |
| 3 | Navigate to /auth/login | URL: /auth/login | Heading 'Login' is visible |
| 4 | Click link 'Register your account' (data-test register-link) | - | URL changes to /auth/register; heading 'Customer registration' is visible |

**Notes:** AUTH-IDEA-043. Confirmed live 2026-11-25. The reset form is not submitted (password reset is out of scope).

[Back to overview](#overview)

## <a id="auth-tc-038"></a>AUTH-TC-038: The Sign in with Google button has an accessible name and opens the Google OAuth sign-in in a popup

**Priority:** P4 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /auth/login | URL: /auth/login | Button with accessible name 'Sign in with Google' is visible |
| 2 | Click button 'Sign in with Google' | - | A popup page opens and navigates to a URL on host accounts.google.com whose query contains redirect_uri=https://api.practicesoftwaretesting.com/auth/cb/google/, response_type=code and a scope with openid, profile and email; the original page stays on /auth/login |

**Notes:** AUTH-IDEA-044. Human decision 2026-11-25 (answer 10a): completing the Google sign-in is out of scope (it needs a real Google account and typing credentials on a third-party site). Candidate because only the button and the popup URL are checked; the engineer may abort the popup's requests to Google once the URL is known. Live 2026-11-25: the popup reached accounts.google.com with these parameters; the popup's first URL was not recorded (it may pass through the API first), so confirm in the live page. The button has no data-test (class google-sign-in-button); its accessible name comes from aria-label.

[Back to overview](#overview)

## <a id="auth-tc-039"></a>AUTH-TC-039: The password show/hide button has an accessible name and works by keyboard and the login error is announced

**Priority:** P4 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/login. \<unknown-email> is a fresh qa+\<yyyymmddhhmmssSSS>@example.com value that is never registered.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Password \*' (data-test password) | wrongpass1 | Textbox 'Password \*' has type 'password' |
| 2 | Press key Tab | - | Focus is on the show/hide button next to 'Password \*'; the button has a non-empty accessible name |
| 3 | Press key Enter | - | Textbox 'Password \*' has type 'text' |
| 4 | Press key Enter | - | Textbox 'Password \*' has type 'password' |
| 5 | Type into textbox 'Email address \*' (data-test email) | \<unknown-email> | Textbox 'Email address \*' has value \<unknown-email> |
| 6 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 401; login-error has attribute aria-live 'assertive' and text 'Invalid email or password' |

**Notes:** AUTH-IDEA-045. Same expectation as AUTH-TC-017 on the registration form (human decision 2026-11-19). Live 2026-11-25: Tab reaches the button and Enter toggles password/text (steps 3 and 4 pass); the button has no accessible name, aria-label or title (step 2 fails) - suspected product bug; login-error has aria-live 'assertive' (step 6 passes).

[Back to overview](#overview)

## <a id="auth-tc-040"></a>AUTH-TC-040: Opening /auth/login while logged in redirects to the account area

**Priority:** P4 · **Type:** Functional · **Module/Feature:** AUTH / Login · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Account A created in this run by POST /users/register with the default registration payload (first_name 'Test', last_name 'Customer', dob \<today-30y>, phone '0612345678', NL address 1234AB 42, email \<unique-email>, password 'Abcdef1!x'). Account policy (human decision 2026-11-19): 1 account per run (more with --repeat-each), \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC. Browser logged in as account A by storing the access_token from POST /users/login as localStorage auth-token before the first navigation (not through the login UI).

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /auth/login | URL: /auth/login | URL changes to /account; heading 'My account' is visible; form login-form is not shown |

**Notes:** AUTH-IDEA-046. Human decision 2026-11-25 (answer 7a): a redirect to /account is expected, consistent with AUTH-TC-018. Live 2026-11-25 with a logged-in customer: the login form was shown together with nav-menu and there was no redirect, so this fails today - suspected product bug.

[Back to overview](#overview)

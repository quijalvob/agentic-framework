# Test cases: signup

> Generated from docs/test-cases/csv/signup.csv by tools/csv-to-md.mjs. Don't edit this file; edit the CSV and regenerate.
>
> Regenerate with `npm run cases:md -- signup`.

## Summary

**18 test cases, 88 steps.**

- **Priority:** P1: 3 · P2: 6 · P3: 5 · P4: 4
- **Layer:** UI: 14 · API: 4
- **Automation Status:** Automated: 18
- **Tags:** `@smoke`: 1 · `@regression`: 18 · `@ui`: 14 · `@api`: 4 · `@e2e`: 1 · `@negative`: 10 · `@boundary`: 4 · `@security`: 2

## Overview

| ID | Title | Priority | Layer | Tags | Status | Steps |
|---|---|---|---|---|---|---:|
| [AUTH-TC-001](#auth-tc-001) | Register with valid data redirects to login and the new credentials log in | P1 | UI | `@smoke` `@regression` `@ui` `@e2e` | Automated | 14 |
| [AUTH-TC-002](#auth-tc-002) | Registering with an already registered email shows the duplicate error and creates no second account | P1 | UI | `@regression` `@ui` `@negative` | Automated | 8 |
| [AUTH-TC-003](#auth-tc-003) | POST /users/register ignores privileged fields and creates a plain customer | P1 | API | `@regression` `@api` `@security` | Automated | 4 |
| [AUTH-TC-004](#auth-tc-004) | POST /users/register rejects an existing email in exact, upper-case and space-padded form with 409 | P2 | API | `@regression` `@api` `@negative` | Automated | 4 |
| [AUTH-TC-005](#auth-tc-005) | Date of Birth outside the 18 to 75 age range is rejected by the server | P2 | UI | `@regression` `@ui` `@negative` `@boundary` | Automated | 2 |
| [AUTH-TC-006](#auth-tc-006) | Date of Birth on the 18 and 75 age boundaries inside the range is accepted | P2 | UI | `@regression` `@ui` `@boundary` | Automated | 2 |
| [AUTH-TC-007](#auth-tc-007) | Submitting the empty registration form shows a required message for every field and sends no request | P2 | UI | `@regression` `@ui` `@negative` | Automated | 2 |
| [AUTH-TC-008](#auth-tc-008) | POST /users/register with missing or invalid fields returns 422 with per-field errors and creates nothing | P2 | API | `@regression` `@api` `@negative` | Automated | 4 |
| [AUTH-TC-009](#auth-tc-009) | Script and HTML in name and address fields are rendered as plain text in the nav and at checkout | P2 | UI | `@regression` `@ui` `@security` | Automated | 4 |
| [AUTH-TC-010](#auth-tc-010) | Text fields accept values at their server maximum length | P3 | UI | `@regression` `@ui` `@boundary` | Automated | 8 |
| [AUTH-TC-011](#auth-tc-011) | Values one character over the maximum length are rejected by the server with a message per field | P3 | UI | `@regression` `@ui` `@negative` `@boundary` | Automated | 8 |
| [AUTH-TC-012](#auth-tc-012) | Date of Birth in a wrong format shows the format message | P3 | UI | `@regression` `@ui` `@negative` | Automated | 4 |
| [AUTH-TC-013](#auth-tc-013) | Postal code is validated against the selected country | P3 | UI | `@regression` `@ui` `@negative` | Automated | 5 |
| [AUTH-TC-014](#auth-tc-014) | GET /postcode-lookup returns the address for a valid request and 422 for invalid input | P3 | API | `@regression` `@api` `@negative` | Automated | 4 |
| [AUTH-TC-015](#auth-tc-015) | A server error message is replaced by the new result on the next submit | P4 | UI | `@regression` `@ui` `@negative` | Automated | 5 |
| [AUTH-TC-016](#auth-tc-016) | Password strength meter follows the typed value and resets when the field is cleared | P4 | UI | `@regression` `@ui` | Automated | 4 |
| [AUTH-TC-017](#auth-tc-017) | Password show/hide button has an accessible name and works by keyboard and all required-field labels show an asterisk | P4 | UI | `@regression` `@ui` | Automated | 5 |
| [AUTH-TC-018](#auth-tc-018) | Opening /auth/register while logged in redirects to the account area | P4 | UI | `@regression` `@ui` | Automated | 1 |

## <a id="auth-tc-001"></a>AUTH-TC-001: Register with valid data redirects to login and the new credentials log in

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@smoke` `@regression` `@ui` `@e2e` · **Status:** Automated

**Preconditions:** Browser is anonymous (no auth-token in localStorage). Account policy (human decision 2026-11-19): this case creates 1 account per run (more with --repeat-each) using a unique \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /auth/register | URL: /auth/register | Heading 'Customer registration' is visible and button 'Register' (data-test register-submit) is visible |
| 2 | Type into textbox 'First name' (data-test first-name) | Test | Textbox 'First name' has value 'Test' |
| 3 | Type into textbox 'Last name' (data-test last-name) | Customer | Textbox 'Last name' has value 'Customer' |
| 4 | Type into textbox 'Date of Birth \*' (data-test dob) | \<today-30y> in YYYY-MM-DD (UTC date minus 30 years; for example 1996-11-19) | Textbox 'Date of Birth \*' has the entered value and dob-error is not shown |
| 5 | Select an option in combobox 'Country' (data-test country) | Netherlands (the) | Combobox 'Country' has selected value 'NL' |
| 6 | Type into textbox 'Postal code' (data-test postal_code) | 1234AB | postal_code-error is not shown |
| 7 | Type into textbox 'House number' (data-test house_number) | 42 | GET /postcode-lookup?country=NL&postcode=1234AB&house_number=42 returns 200 and textboxes 'Street' (street), 'City' (city) and 'State' (state) each have a non-empty value |
| 8 | Type into textbox 'Phone' (data-test phone) | 0612345678 | phone-error is not shown |
| 9 | Type into textbox 'Email address' (data-test email) | \<unique-email> | email-error is not shown |
| 10 | Type into textbox 'Password' (data-test password) | Abcdef1!x (fake test password that meets all 4 on-page rules) | password-error is not shown |
| 11 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 201; URL changes to /auth/login; heading 'Login' is visible |
| 12 | Type into textbox 'Email address \*' (data-test email) on /auth/login | \<unique-email> | Textbox 'Email address \*' has value \<unique-email> |
| 13 | Type into textbox 'Password \*' (data-test password) on /auth/login | Abcdef1!x | Textbox 'Password \*' contains 9 characters |
| 14 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 200; URL is /account; heading 'My account' is visible; button nav-menu shows 'Test Customer'; link nav-sign-in is not present |

**Notes:** AUTH-IDEA-001. Written against current behaviour as decided by the human: no assertion on a success message or auto-login (open question 5 is still open; AUTH-IDEA-024 deferred). Creates 1 account per run.

[Back to overview](#overview)

## <a id="auth-tc-002"></a>AUTH-TC-002: Registering with an already registered email shows the duplicate error and creates no second account

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous. Account A exists, created in this run by POST /users/register with first_name 'Original', last_name 'Owner', email \<unique-email>, password 'Abcdef1!x', dob \<today-30y>, phone '0612345678', address {street 'Gerritsenstraat', house_number '42', city 'Oosthuizen', state 'Groningen', country 'NL', postal_code '1234AB'}. On /auth/register the form is filled with: First name 'Second', Last name 'Attempt', Date of Birth \<today-30y>, Country 'Netherlands (the)', Postal code '1234AB', House number '42' (Street, City, State auto-filled by the lookup), Phone '0612345678', Password 'Zyxwvu2@q'. Account policy (human decision 2026-11-19): this case creates 1 account (account A) per run (more with --repeat-each) using a unique \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Email address' (data-test email) | \<unique-email> of account A | email-error is not shown |
| 2 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 409; register-error text is 'A customer with this email address already exists.'; URL remains /auth/register |
| 3 | Navigate to /auth/login | URL: /auth/login | Heading 'Login' is visible |
| 4 | Type into textbox 'Email address \*' (data-test email) | \<unique-email> of account A | Textbox 'Email address \*' has value \<unique-email> |
| 5 | Type into textbox 'Password \*' (data-test password) | Zyxwvu2@q (the password used in the rejected attempt) | Textbox 'Password \*' contains 9 characters |
| 6 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 401; login-error text is 'Invalid email or password'; URL remains /auth/login |
| 7 | Replace the value of textbox 'Password \*' (data-test password) | Abcdef1!x (account A password) | Textbox 'Password \*' contains 9 characters |
| 8 | Click button 'Login' (data-test login-submit) | - | POST /users/login returns 200; URL is /account; button nav-menu shows 'Original Owner' |

**Notes:** AUTH-IDEA-002. Steps 3 to 8 prove that no second account was created and account A was not overwritten. They may be done with POST /users/login (401 then 200) and GET /users/me (first_name 'Original') if the framework prefers API checks over UI login.

[Back to overview](#overview)

## <a id="auth-tc-003"></a>AUTH-TC-003: POST /users/register ignores privileged fields and creates a plain customer

**Priority:** P1 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@api` `@security` · **Status:** Automated

**Preconditions:** No authentication. Account policy (human decision 2026-11-19): this case creates 1 account per run (more with --repeat-each) using a unique \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send POST /users/register | Body: {first_name: 'Mass', last_name: 'Assign', dob: \<today-30y>, phone: '0612345678', email: \<unique-email>, password: 'Abcdef1!x', address: {street: 'Gerritsenstraat', house_number: '42', city: 'Oosthuizen', state: 'Groningen', country: 'NL', postal_code: '1234AB'}, role: 'admin', id: '01aaaaaaaaaaaaaaaaaaaaaaaa', enabled: false, totp_enabled: true, provider: 'google'} | Status 201; body.id is present and is not '01aaaaaaaaaaaaaaaaaaaaaaaa'; body has no key 'role'; body.email equals \<unique-email> |
| 2 | Send POST /users/login | Body: {email: \<unique-email>, password: 'Abcdef1!x'} | Status 200; body.access_token is present; the decoded JWT payload claim 'role' equals 'user' |
| 3 | Send GET /users/me | Header Authorization: Bearer \<access_token from step 2> | Status 200; body.id equals body.id from step 1; body.totp_enabled is false; body.provider is null |
| 4 | Send GET /users (admin-only user list) | Header Authorization: Bearer \<access_token from step 2> | Status 403; body.message is 'Forbidden' |

**Notes:** AUTH-IDEA-004. Creates 1 account per run. Checked live 2026-11-13 with a normal customer token: JWT claim role is 'user' and GET /users returns 403 {message: 'Forbidden'} (401 without a token). Step 2 also shows enabled:false was ignored because login succeeds.

[Back to overview](#overview)

## <a id="auth-tc-004"></a>AUTH-TC-004: POST /users/register rejects an existing email in exact, upper-case and space-padded form with 409

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@api` `@negative` · **Status:** Automated

**Preconditions:** No authentication. Account exists, created in this run by POST /users/register with body {first_name: 'Dup', last_name: 'Check', dob: \<today-30y>, phone: '0612345678', email: \<unique-email> in lower case, password: 'Abcdef1!x', address: {street: 'Gerritsenstraat', house_number: '42', city: 'Oosthuizen', state: 'Groningen', country: 'NL', postal_code: '1234AB'}}. Account policy (human decision 2026-11-19): this case creates 1 account per run (more with --repeat-each) using a unique \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send POST /users/register | The same body as the precondition, email: \<unique-email> (exact match) | Status 409; body.email\[0] is 'A customer with this email address already exists.' |
| 2 | Send POST /users/register | The same body, email: \<unique-email> converted to upper case (for example QA+20261119081500123@EXAMPLE.COM) | Status 409; body.email\[0] is 'A customer with this email address already exists.' |
| 3 | Send POST /users/register | The same body, email: \<unique-email> with one leading and one trailing space | Status 409; body.email\[0] is 'A customer with this email address already exists.' |
| 4 | Send POST /users/login | Body: {email: \<unique-email>, password: 'Abcdef1!x'} | Status 200; body.access_token is present (the original account is intact) |

**Notes:** AUTH-IDEA-005. Login is case-insensitive (login.md), so a case-variant duplicate would collide at login. Variants not probed live because an accepted one creates a second account; a 201 in step 2 or 3 is a product defect and leaves an extra account until the daily reset.

[Back to overview](#overview)

## <a id="auth-tc-005"></a>AUTH-TC-005: Date of Birth outside the 18 to 75 age range is rejected by the server

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@negative` `@boundary` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register. Form filled with all fields except Date of Birth: First name 'Test', Last name 'Customer', Country 'Netherlands (the)', Postal code '1234AB', House number '42' (Street, City, State auto-filled by the lookup), Phone '0612345678', Email \<unique-email>, Password 'Abcdef1!x'. Relative dates are computed from the current UTC date. Do not run within 5 minutes of 00:00 UTC or on 29 February. Account policy (human decision 2026-11-19): use a unique \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com per variant; variant (b) creates 1 account per run while the suspected 75-year defect exists; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Date of Birth \*' (data-test dob) | One variant per iteration: (a) \<today-18y+1d> = the 18th birthday is tomorrow; (b) \<today-75y> = the 75th birthday is today; (c) 2030-01-01 = future date | dob-error is not shown (the format is accepted on the client) |
| 2 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 422; register-error text is (a) 'Customer must be 18 years old.' (b) 'Customer must be younger than 75 years old.' (c) 'Customer must be 18 years old.'; URL remains /auth/register |

**Notes:** AUTH-IDEA-006 (rejected side). Human decision 2026-11-19: at age 75 someone isn't 'younger than 75', so variant (b) must be rejected; the live API probe 2026-11-13 accepted DOB 1951-11-13 with 201, so (b) fails today - suspected product bug. Variant (c) confirmed live 2026-11-13: 422 'Customer must be 18 years old.'. \[Automation] tests: (a), (b), (c); failing: (b) suspected product bug

[Back to overview](#overview)

## <a id="auth-tc-006"></a>AUTH-TC-006: Date of Birth on the 18 and 75 age boundaries inside the range is accepted

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@boundary` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register. Form filled with all fields except Date of Birth: First name 'Test', Last name 'Customer', Country 'Netherlands (the)', Postal code '1234AB', House number '42' (Street, City, State auto-filled by the lookup), Phone '0612345678', Email \<unique-email> (a new one per variant), Password 'Abcdef1!x'. Relative dates are computed from the current UTC date. Do not run within 5 minutes of 00:00 UTC or on 29 February. Account policy (human decision 2026-11-19): each variant creates 1 account per run (2 per run, more with --repeat-each) using a unique qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Date of Birth \*' (data-test dob) | One variant per iteration: (a) \<today-18y> = the 18th birthday is today; (b) \<today-75y+1d> = the 75th birthday is tomorrow (age 74) | dob-error is not shown |
| 2 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 201; URL changes to /auth/login; heading 'Login' is visible |

**Notes:** AUTH-IDEA-006 (accepted side). Human decision 2026-11-19: an 18th birthday today must be accepted; the live API probe 2026-11-13 rejected DOB 2008-11-13 with 422 'Customer must be 18 years old.', so variant (a) fails today - suspected off-by-one product bug. Variant (b) was not probed. \[Automation] tests: (a), (b); failing: (a) suspected product bug

[Back to overview](#overview)

## <a id="auth-tc-007"></a>AUTH-TC-007: Submitting the empty registration form shows a required message for every field and sends no request

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /auth/register | URL: /auth/register | Heading 'Customer registration' is visible |
| 2 | Click button 'Register' (data-test register-submit) | All fields left empty | No POST /users/register request is sent; URL remains /auth/register; first-name-error is 'First name is required'; last-name-error is 'Last name is required'; dob-error contains 'Date of Birth is required'; country-error is 'Country is required'; postal_code-error is 'Postcode is required'; house_number-error is 'House number is required'; street-error is 'Street is required'; city-error is 'City is required'; state-error is 'State is required'; phone-error is 'Phone is required.'; email-error is 'Email is required'; password-error contains 'Password is required' |

**Notes:** AUTH-IDEA-007. Texts confirmed live 2026-11-13. dob-error also shows 'Please enter a valid date in YYYY-MM-DD format.' (suspected defect 3) and password-error also shows the min-length and invalid-characters lines (open question 1), so those two fields are asserted with 'contains', not exact text.

[Back to overview](#overview)

## <a id="auth-tc-008"></a>AUTH-TC-008: POST /users/register with missing or invalid fields returns 422 with per-field errors and creates nothing

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@api` `@negative` · **Status:** Automated

**Preconditions:** No authentication. \<unique-email-b> and \<unique-email-c> are unique qa+\<yyyymmddhhmmssSSS>@example.com values generated per run (c is made invalid in step 4). Base body: {first_name: 'Test', last_name: 'Customer', dob: \<today-30y>, phone: '0612345678', password: 'Abcdef1!x', address: {street: 'Gerritsenstraat', house_number: '42', city: 'Oosthuizen', state: 'Groningen', country: 'NL', postal_code: '1234AB'}}. Account policy (human decision 2026-11-19): step 4 creates 1 account per run (more with --repeat-each) while the suspected email-format defect exists; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send POST /users/register | Body: {} | Status 422; body.first_name\[0] is 'The first name field is required.'; body.last_name\[0] is 'The last name field is required.'; body.email\[0] is 'The email field is required.'; body.password\[0] is 'The password field is required.' |
| 2 | Send POST /users/register | Base body with email: \<unique-email-b> and these invalid values: first_name: 41 x 'A'; address.street: 71 x 'S'; dob: '2000-13-01' | Status 422; body\['first_name']\[0] is 'The first name field must not be greater than 40 characters.'; body\['address.street']\[0] is 'The address.street field must not be greater than 70 characters.'; body.dob contains 'The dob field must be a valid date.' and 'The dob field must match the format Y-m-d.' |
| 3 | Send POST /users/login | Body: {email: \<unique-email-b>, password: 'Abcdef1!x'} | Status 401 (no account was created by step 2) |
| 4 | Send POST /users/register | Base body with email: \<unique-email-c> with only the '@' removed (for example qa+20261119081500123example.com) | Status 422; body has key 'email' |

**Notes:** AUTH-IDEA-010. Steps 1 and 2 confirmed live 2026-11-13. Human decision 2026-11-19 (step 1): keep only the 4 required keys the server reports today; suspected defect / risk recorded: dob, phone and address are optional on the server, so the age rule may be bypassable - check against the API Swagger spec later. Human decision 2026-11-19 (step 4): expect 422 with an 'email' key; a live probe with email 'plain' returned 201 and created an account, so step 4 fails today - suspected product bug (no server-side email format check). \[Automation] tests: (steps 1-3), (step 4); failing: (step 4) suspected product bug

[Back to overview](#overview)

## <a id="auth-tc-009"></a>AUTH-TC-009: Script and HTML in name and address fields are rendered as plain text in the nav and at checkout

**Priority:** P2 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@security` · **Status:** Automated

**Preconditions:** Account registered in this run by POST /users/register with first_name '\<script>alert(1)\</script>', last_name '\<b>x\</b>', address {street '\<img src=x onerror=alert(1)>', city '\<b>x\</b>', state 'Groningen', country 'NL', postal_code '1234AB', house_number '42'}, dob \<today-30y>, phone '0612345678', email \<unique-email>, password 'Abcdef1!x'. Browser logged in as this account by storing the access_token from POST /users/login as localStorage auth-token (not through the login UI). Cart contains 1 in-stock product added while logged in. A page dialog listener records every JavaScript dialog. Account policy (human decision 2026-11-19): this case creates 1 account per run (more with --repeat-each) using a unique \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to / | URL: / | Button nav-menu text is exactly '\<script>alert(1)\</script> \<b>x\</b>'; nav-menu contains no child b or script element; no JavaScript dialog was opened |
| 2 | Navigate to /checkout | URL: /checkout | Button 'Proceed to checkout' (data-test proceed-1) is visible |
| 3 | Click button 'Proceed to checkout' (data-test proceed-1) | - | Text 'Hello \<script>alert(1)\</script> \<b>x\</b>, you are already logged in. You can proceed to checkout.' is visible; no JavaScript dialog was opened |
| 4 | Click button 'Proceed to checkout' (data-test proceed-2) | - | Heading 'Billing Address' is visible; the page contains no img element with src 'x'; no JavaScript dialog was opened |

**Notes:** AUTH-IDEA-011. Creates 1 account per run. Street and City values in the billing form are not asserted because the postcode lookup may overwrite them (open question 4); only absence of script execution is checked on that step.

[Back to overview](#overview)

## <a id="auth-tc-010"></a>AUTH-TC-010: Text fields accept values at their server maximum length

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@boundary` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register. Form filled with: Date of Birth \<today-30y>, Country 'Antarctica' (any postal code is accepted on the client), House number '42', Email \<unique-email>, Password 'Abcdef1!x'. Account policy (human decision 2026-11-19): this case creates 1 account per run (more with --repeat-each) using a unique \<unique-email> = qa+\<yyyymmddhhmmssSSS>@example.com; do not run around the daily data reset at about 06:00 UTC.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'First name' (data-test first-name) | 40 x 'A' | first-name-error is not shown |
| 2 | Type into textbox 'Last name' (data-test last-name) | 20 x 'B' | last-name-error is not shown |
| 3 | Type into textbox 'Postal code' (data-test postal_code) | 10 x 'P' | postal_code-error is not shown |
| 4 | Replace the value of textbox 'Street' (data-test street) | 70 x 'S' | Textbox 'Street' has a 70-character value and street-error is not shown |
| 5 | Replace the value of textbox 'City' (data-test city) | 40 x 'C' | Textbox 'City' has a 40-character value and city-error is not shown |
| 6 | Replace the value of textbox 'State' (data-test state) | 40 x 'T' | Textbox 'State' has a 40-character value and state-error is not shown |
| 7 | Type into textbox 'Phone' (data-test phone) | 24 x '1' | phone-error is not shown |
| 8 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 201; URL changes to /auth/login |

**Notes:** AUTH-IDEA-012 (at max). Limits from the live 422 bodies: first name 40, last name 20, street 70, city 40, state 40, postal code 10, phone 24. Type Street, City and State after Postal code and House number, and wait for any postcode lookup response first, so the lookup cannot overwrite them (open question 4). House number length is excluded (open question 6, AUTH-IDEA-019 deferred). Creates 1 account per run.

[Back to overview](#overview)

## <a id="auth-tc-011"></a>AUTH-TC-011: Values one character over the maximum length are rejected by the server with a message per field

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@negative` `@boundary` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register. Form filled with: Date of Birth \<today-30y>, Country 'Antarctica' (any postal code is accepted on the client), House number '42', Email \<unique-email>, Password 'Abcdef1!x'.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'First name' (data-test first-name) | 41 x 'A' | Textbox 'First name' has a 41-character value |
| 2 | Type into textbox 'Last name' (data-test last-name) | 21 x 'B' | Textbox 'Last name' has a 21-character value |
| 3 | Type into textbox 'Postal code' (data-test postal_code) | 11 x 'P' | Textbox 'Postal code' has an 11-character value |
| 4 | Replace the value of textbox 'Street' (data-test street) | 71 x 'S' | Textbox 'Street' has a 71-character value |
| 5 | Replace the value of textbox 'City' (data-test city) | 41 x 'C' | Textbox 'City' has a 41-character value |
| 6 | Replace the value of textbox 'State' (data-test state) | 41 x 'T' | Textbox 'State' has a 41-character value |
| 7 | Type into textbox 'Phone' (data-test phone) | 25 x '1' | Textbox 'Phone' has a 25-character value |
| 8 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 422; URL remains /auth/register; register-error contains each of: 'The first name field must not be greater than 40 characters.' / 'The last name field must not be greater than 20 characters.' / 'The address.street field must not be greater than 70 characters.' / 'The address.city field must not be greater than 40 characters.' / 'The address.state field must not be greater than 40 characters.' / 'The address.postal code field must not be greater than 10 characters.' / 'The phone field must not be greater than 24 characters.' |

**Notes:** AUTH-IDEA-012 (max+1). Message texts confirmed by a live API probe 2026-11-13. No account is created. Human decision 2026-11-19: today's exact server texts are the expected result; suspected defect 4 (internal paths such as 'address.street' and 'address.postal code' in the messages) stays recorded as a bug; update this case if the wording changes. Same field order and lookup caution as AUTH-TC-010. House number excluded (open question 6).

[Back to overview](#overview)

## <a id="auth-tc-012"></a>AUTH-TC-012: Date of Birth in a wrong format shows the format message

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Date of Birth \*' (data-test dob) | One invalid variant per iteration: 2000-13-01; 2000-02-30; 01-01-2000; 2000/01/01; abc | Textbox 'Date of Birth \*' has the entered value |
| 2 | Click textbox 'Last name' (data-test last-name) to move focus out of Date of Birth | - | dob-error text is 'Please enter a valid date in YYYY-MM-DD format.' |
| 3 | Replace the value of textbox 'Date of Birth \*' (data-test dob) | 2000-01-01 (valid control value) | Textbox 'Date of Birth \*' has value '2000-01-01' |
| 4 | Click textbox 'Last name' (data-test last-name) | - | dob-error is not shown |

**Notes:** AUTH-IDEA-015. Client-side check; no request is sent. Message confirmed live 2026-11-13 for 2000-02-30; the other variants come from the exploration report. \[Automation] tests: (a), (b), (c), (d), (e); failing: (a) suspected product bug, (b) suspected product bug, (c) suspected product bug, (d) suspected product bug, (e) suspected product bug

[Back to overview](#overview)

## <a id="auth-tc-013"></a>AUTH-TC-013: Postal code is validated against the selected country

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register. House number stays empty so no postcode lookup is triggered.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Select an option in combobox 'Country' (data-test country) | One variant per iteration (country: rejected values / accepted values): 'United States of America (the)': 1234 and ABCDE / 12345 and 12345-6789; 'Netherlands (the)': 12345 and AB1234 / 1234AB and '1234 AB'; 'Germany': 1234 and ABCDE / 12345; 'United Kingdom of Great Britain and Northern Ireland (the)': 12345 / 'SW1A 1AA'; 'Belgium': ABCD / 1000; 'Antarctica': none / X and a 256-character string | Combobox 'Country' shows the selected option |
| 2 | Type into textbox 'Postal code' (data-test postal_code) | A rejected value of the variant | Textbox 'Postal code' has the entered value |
| 3 | Click textbox 'Phone' (data-test phone) to move focus out of Postal code | - | postal_code-error text is 'Please enter a valid postal code for the selected country.' |
| 4 | Replace the value of textbox 'Postal code' (data-test postal_code) | An accepted value of the variant | Textbox 'Postal code' has the entered value |
| 5 | Click textbox 'Phone' (data-test phone) | - | postal_code-error is not shown |

**Notes:** AUTH-IDEA-016. For Antarctica skip steps 2 and 3 (no rejected value). For countries with two values per list, repeat steps 2-3 or 4-5 for each value. Message confirmed live 2026-11-13 for US 1234. Behaviour with no country selected is not asserted. \[Automation] tests: (a), (b), (c), (d), (e), (f); failing: none

[Back to overview](#overview)

## <a id="auth-tc-014"></a>AUTH-TC-014: GET /postcode-lookup returns the address for a valid request and 422 for invalid input

**Priority:** P3 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@api` `@negative` · **Status:** Automated

**Preconditions:** No authentication.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=42 | country NL, postcode 1234AB, house_number 42 | Status 200; body has keys street, house_number, city, state, country, postcode; body.house_number is '42'; body.country is 'NL'; body.postcode is '1234AB'; body.street, body.city and body.state are non-empty strings |
| 2 | Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=1234567890 | house_number with 10 characters (max) | Status 200; body.house_number is '1234567890' |
| 3 | Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=12345678901 | house_number with 11 characters (max+1) | Status 422; body.message is 'The house number field must not be greater than 10 characters.'; body.errors.house_number\[0] is 'The house number field must not be greater than 10 characters.' |
| 4 | Send GET /postcode-lookup?country=NL&postcode=ABCDE&house_number=42 | postcode ABCDE (invalid for NL) | Status 422; body.message is 'The postal code format is not valid for the selected country.' |

**Notes:** AUTH-IDEA-018. All 4 steps confirmed live 2026-11-13. Street, city and state are generated by the demo, so only non-empty is asserted. The endpoint is shared with the checkout billing step.

[Back to overview](#overview)

## <a id="auth-tc-015"></a>AUTH-TC-015: A server error message is replaced by the new result on the next submit

**Priority:** P4 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` `@negative` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register. Form filled with all fields except Date of Birth: First name 'Test', Last name 'Customer', Country 'Netherlands (the)', Postal code '1234AB', House number '42' (Street, City, State auto-filled by the lookup), Phone '0612345678', Email \<unique-email>, Password 'Abcdef1!x'.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Date of Birth \*' (data-test dob) | \<today-10y> (under 18) | dob-error is not shown |
| 2 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 422; register-error text is 'Customer must be 18 years old.' |
| 3 | Replace the value of textbox 'Date of Birth \*' (data-test dob) | \<today-30y> | dob-error is not shown |
| 4 | Replace the value of textbox 'First name' (data-test first-name) | 41 x 'A' | Textbox 'First name' has a 41-character value |
| 5 | Click button 'Register' (data-test register-submit) | - | POST /users/register returns 422; register-error text is exactly 'The first name field must not be greater than 40 characters.' and does not contain 'Customer must be 18 years old.'; URL remains /auth/register |

**Notes:** AUTH-IDEA-020. Flow confirmed live 2026-11-13. No account is created. Human decision 2026-11-19: keep this case as it is; clearing the old message as soon as the field is corrected is not asserted (today it stays until the next submit; suspected defect 5 stays recorded).

[Back to overview](#overview)

## <a id="auth-tc-016"></a>AUTH-TC-016: Password strength meter follows the typed value and resets when the field is cleared

**Priority:** P4 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous on a freshly loaded /auth/register.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Password' (data-test password) one key at a time | abc | The strength bar fill (.strength-bar .fill) width is greater than 0% |
| 2 | Clear textbox 'Password' (data-test password) with select-all and Delete | - | Textbox 'Password' is empty and the strength bar fill width is 0% |
| 3 | Type into textbox 'Password' (data-test password) one key at a time | Abcdef1!x (meets all 4 on-page rules) | The strength bar fill width is greater than the width measured in step 1 |
| 4 | Clear textbox 'Password' (data-test password) with select-all and Delete | - | Textbox 'Password' is empty and the strength bar fill width is 0% |

**Notes:** AUTH-IDEA-021. Human decision 2026-11-19: no strength-to-label mapping is defined, so only the fill width is asserted. Live 2026-11-13: the fill stayed 0% for a policy-compliant 9-character and a 15-character password, and the explorer saw 'Excellent' 100% after clearing, so this case fails today - suspected product bug (defect 6). The meter has no data-test (locator decision for test-architect).

[Back to overview](#overview)

## <a id="auth-tc-017"></a>AUTH-TC-017: Password show/hide button has an accessible name and works by keyboard and all required-field labels show an asterisk

**Priority:** P4 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Browser is anonymous on /auth/register.

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Type into textbox 'Password' (data-test password) | Abcdef1!x | Textbox 'Password' has type 'password' |
| 2 | Press key Tab | - | Focus is on the show/hide button next to 'Password'; the button has a non-empty accessible name |
| 3 | Press key Enter | - | Textbox 'Password' has type 'text' |
| 4 | Press key Enter | - | Textbox 'Password' has type 'password' |
| 5 | Read the visible label of each of the 12 registration fields | First name; Last name; Date of Birth; Country; Postal code; House number; Street; City; State; Phone; Email address; Password | Each field is found by its visible label (label for attribute matches the input id); all 12 label texts end with '\*' |

**Notes:** AUTH-IDEA-022. Human decision 2026-11-19: all 12 field labels must show '\*'. Live 2026-11-13: Tab reaches the button and Enter toggles password/text (steps 3 and 4 pass); the button has no accessible name, aria-label or title (step 2 fails); only 'Date of Birth \*' has an asterisk in its label, the other 11 have it only in the placeholder (step 5 fails). Both failures are suspected product bugs.

[Back to overview](#overview)

## <a id="auth-tc-018"></a>AUTH-TC-018: Opening /auth/register while logged in redirects to the account area

**Priority:** P4 · **Type:** Functional · **Module/Feature:** AUTH / Sign up · **Tags:** `@regression` `@ui` · **Status:** Automated

**Preconditions:** Logged in as the demo customer through the saved storageState .auth/customer.json (credentials from .env).

| # | Action | Test data | Expected result |
|---:|---|---|---|
| 1 | Navigate to /auth/register | URL: /auth/register | URL changes to /account; heading 'My account' is visible; form register-form is not shown |

**Notes:** AUTH-IDEA-023. Human decision 2026-11-19: a redirect to /account is expected. Live 2026-11-13 with a logged-in customer: the registration form was shown together with nav-menu and there was no redirect, so this fails today - suspected product bug.

[Back to overview](#overview)

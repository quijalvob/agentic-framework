# Exploration: Sign up / registration (AUTH)

## 1. Scope and run info

| Item | Value |
|---|---|
| Area | Customer registration (sign up) |
| Module | `AUTH` (ideas AUTH-IDEA-001 to AUTH-IDEA-024; login continues from AUTH-IDEA-025 in [login.md](login.md)) |
| Date | 2026-11-12 (run 05:46 to 06:04 UTC) |
| Site / API | https://practicesoftwaretesting.com, https://api.practicesoftwaretesting.com (UI v5.0, footer "v2.5, Built 2026-10-11, Angular 20.0.5") |
| Pages visited | `/auth/register` (several times), `/auth/login` (the redirect after registration) |
| Throwaway account | **Yes**, one: "the throwaway explorer account", created with the site's form (email pattern `explorer+<yyyymmddhhmm>@example.com`, fake name, address and phone). Its password was generated in the browser and isn't recorded anywhere. **Note:** the public environment's data was reset around 06:00 UTC, which deleted this account (see the open questions). |
| Order placed | No |
| Registration submits | 4 POSTs in total: two invalid (422, nothing created), one success (201), one duplicate email (409, nothing created) |

## 2. Site map

| Page | URL / route | Role | Purpose | Key elements (role, name, data-test) |
|---|---|---|---|---|
| Customer registration | `/auth/register` (page title "Register - Practice Software Testing - Toolshop - v5.0") | anonymous | Create a customer account | heading "Customer registration"; form `register-form`; textbox "First name" `first-name` (id `first_name`); textbox "Last name" `last-name`; textbox "Date of Birth *" `dob` (placeholder `YYYY-MM-DD`, type text); combobox "Country" `country` (249 options, first one "Your country *" with an empty value); hint text (no data-test) "Choose your country and enter the postal code and house number. Street, city and state will be filled in automatically."; textbox "Postal code" `postal_code`; textbox "House number" `house_number` (placeholder "e.g. 42 *"); textbox "Street" `street`; textbox "City" `city`; textbox "State" `state`; textbox "Phone" `phone`; textbox "Email address" `email` (**type text**, not email); textbox "Password" `password` (type password) plus a show/hide button (**no accessible name, no data-test**); password rules list; strength meter (`.strength-bar`, labels Weak / Moderate / Strong / Very Strong / Excellent); button "Register" `register-submit`; server error block `register-error`; field errors `<field>-error` |
| Login (after success) | `/auth/login` | anonymous | Where the browser lands after a successful registration | See [login.md](login.md) |

Inputs have no HTML `required` or `maxlength` attributes. All limits are enforced by Angular validators or by the server.

## 3. Observed rules

### Required fields (submitting the empty form)
Clicking **Register** with every field empty shows these messages and doesn't call the API:
- `first-name-error`: "First name is required"
- `last-name-error`: "Last name is required"
- `dob-error`: "Please enter a valid date in YYYY-MM-DD format." **and** "Date of Birth is required" (both at once)
- `country-error`: "Country is required"
- `postal_code-error`: "Postcode is required"
- `house_number-error`: "House number is required"
- `street-error`: "Street is required"
- `city-error`: "City is required"
- `state-error`: "State is required"
- `phone-error`: "Phone is required." (the only message that ends with a period)
- `email-error`: "Email is required"
- `password-error`: "Password is required", "Password must be minimal 6 characters long." and "Password can not include invalid characters." (all three at once on an empty field)

### Password (client side)
- Hint shown on the page: "Your password must:", "Be at least 8 characters long", "Contain both uppercase and lowercase letters", "Include at least one number", "Have at least one special symbol (e.g., @, #, $, etc.)".
- Probes (message in `password-error`):

| Value | Message |
|---|---|
| `a`, `abcde`, `abcdef`, `abcdefg` | "Password must be minimal 6 characters long." + "Password can not include invalid characters." |
| `Abcde1!` (7 chars, all classes) | "Password must be minimal 6 characters long." |
| `abcdefgh`, `ABCDEFGH`, `abcdefg1`, `Abcdefg1`, `Abcdefg!` | "Password can not include invalid characters." |
| `Abcdefg1€` | "Password can not include invalid characters." |
| `Abcdef1!`, `Ab1! Cd2@` (contains a space), `Pässwörd1!` | no error |

- In practice the rule is: at least 8 characters, uppercase and lowercase, a digit and a symbol. The min-length message says 6, and a missing character class is reported as "invalid characters".
- The strength meter is unreliable. On a fresh page, typing `abc` gave 0% and no label. Typing up to `abcdefghA1!` (11 chars, meets every rule) still gave 0%. At 15 chars it jumped to "Excellent" 100%. After the field was cleared it **stayed "Excellent" 100%**. A generated 18-char password showed "Very Strong".

### Date of birth
- Client-side format check, message "Please enter a valid date in YYYY-MM-DD format.": rejects `2000-13-01`, `2000-02-30`, `01-01-2000`, `2000/01/01`, `abc`. Accepts `2000-01-01`, `1899-12-31`, `2030-01-01` (future) and today's date.
- Server side, shown in `register-error`:
  - DOB `2015-06-15` gave 422 "Customer must be 18 years old."
  - DOB `1899-12-31` gave 422 "Customer must be younger than 75 years old."
  - The exact boundary days weren't tried.

### Phone
- Client side, "Only numbers are allowed.": for `abc`, `+31612345678`, `123-456-7890`, `(555) 0100`. Accepts `1`, `0612345678` and 29 digits.
- Server side: "The phone field must not be greater than 24 characters." (256 digits were sent).

### Email
- Client side, "Email format is invalid": for `plain`, `user@@x.com` and `" a@b.com"` (leading space; the field is type text, so the space isn't trimmed). Accepts `a@b`, `a@b.co` and `user@example.com`.
- Duplicate email: 409 with "A customer with this email address already exists." in `register-error`. The browser stays on `/auth/register`.

### Postal code (validated per country, client side)
Message: "Please enter a valid postal code for the selected country."

| Country | Accepted | Rejected |
|---|---|---|
| US | `12345`, `12345-6789` | `1234`, `ABCDE` |
| NL | `1234AB`, `1234 AB` | `12345`, `AB1234` |
| DE | `12345` | `1234`, `ABCDE` |
| GB | `SW1A 1AA` | `12345` |
| BE | `1000` | `ABCD` |
| AQ (Antarctica) | anything (`X`, a 256-char string) | none |

With no country selected, no format message was shown.

### Address lookup
- When country, postal code and house number are all filled in, the app calls `GET /postcode-lookup?country=..&postcode=..&house_number=..` **twice**. It fills Street, City and State and **overwrites values the user already typed** (for example, typed street "SSS…" was replaced by "Gerritsenstraat"). The filled fields stay editable.
- The lookup returns generated data for any well-formed postcode (US `00000` returned a street, city and state).
- Lookup with a house number longer than 10 chars: 422 "The house number field must not be greater than 10 characters." Lookup with an invalid NL postcode (`ABCDE`): 422.

### Maximum lengths (server side only, no client-side limit)
One invalid submit with 256-char values (country AQ) returned 422, and `register-error` showed all of these lines:
- "The first name field must not be greater than 40 characters."
- "The last name field must not be greater than 20 characters."
- "The address.street field must not be greater than 70 characters."
- "The address.city field must not be greater than 40 characters."
- "The address.state field must not be greater than 40 characters."
- "The address.postal code field must not be greater than 10 characters."
- "The phone field must not be greater than 24 characters."
- "Customer must be younger than 75 years old."
- House number (256 chars) was **not** listed. Whether register validates it is unknown.

The client accepted 41, 255 and 256 chars in every text field without a message. Script text (`<script>x</script>`) in First name gave no client-side message (not submitted).

### Server error display
- Server errors appear in a `register-error` block (also matched by `.help-block`). That block **stays on screen after the fields are corrected** and only changes on the next submit. For example, "Customer must be 18 years old." stayed visible after DOB was changed to `1990-01-01`, and "The first name field must not be greater than 40 characters." stayed visible after First name was corrected.

### Success
- Valid submit: `POST /users/register` returned 201 with an empty response body. The browser went to `/auth/login` with no success message or toast.
- The account then worked: logging in succeeded and the billing step was prefilled from it (see [login.md](login.md) and [cart.md](cart.md)).

### Console
- On every page load as anonymous: `GET /users/me` 401 twice, logged as "ERROR {message: Unauthorized}". The Cloudflare beacon and Google Analytics are blocked by the sandbox, so ignore those.

## 4. API calls observed

| Page / action | Method | Path | Status | Notes |
|---|---|---|---|---|
| Any page load (anonymous) | GET | `/users/me` | 401 | Called twice per load |
| Register: country + postcode + house number entered | GET | `/postcode-lookup?country={cc}&postcode={pc}&house_number={hn}` | 200 / 422 | 200 body keys: `street, house_number, city, state, country, postcode`. 422 for house_number > 10 chars and for an invalid postcode. Called twice per change. |
| Register: submit, under-18 DOB | POST | `/users/register` | 422 | `{"dob":["Customer must be 18 years old."]}` |
| Register: submit, over-long fields + DOB 1899 | POST | `/users/register` | 422 | Errors keyed `first_name`, `last_name`, `address.street`, `address.city`, `address.state`, `address.postal_code`, `phone`, `dob` (so the payload nests `address`) |
| Register: valid submit | POST | `/users/register` | 201 | Empty body; the UI then goes to `/auth/login` |
| Register: same email again | POST | `/users/register` | 409 | UI: "A customer with this email address already exists." |

## 5. Potential tests

| Idea ID | Module | Title | Layer | Kind | Priority | Why it matters | Evidence |
|---|---|---|---|---|---|---|---|
| AUTH-IDEA-001 | AUTH | Registering with valid data in every field (NL, postcode `1234AB`, house no. `42`, DOB about 30 years ago, digits-only phone, unique email, password meeting all 4 rules) returns 201, redirects to `/auth/login`, and the new credentials log in | UI | happy path | P1 | Account creation is the entry point for every customer flow | `register-submit`, POST `/users/register` 201, redirect to `/auth/login` |
| AUTH-IDEA-002 | AUTH | Registering with an email that already exists shows "A customer with this email address already exists." in `register-error`, stays on `/auth/register`, and creates no second account | UI | negative | P1 | Duplicate accounts break login and order ownership | 409 response, `register-error` text |
| AUTH-IDEA-003 | AUTH | `POST /users/register` rejects passwords that break the policy even when the client is bypassed. Variants: `abcdefgh` (lowercase only), `Abcdefgh` (no digit or symbol), `Abcdefg1` (no symbol), `Abcde1!` (7 chars) | API | security | P1 | Only client-side enforcement was observed; weak passwords stored on the server are an authentication risk | Section 3, password probes (client side only) |
| AUTH-IDEA-004 | AUTH | `POST /users/register` ignores privileged or extra fields in the payload (for example `role: "admin"`, `enabled`, `id`); the created user is a plain customer | API | security | P1 | Mass assignment would allow self-registering as admin | The JWT has a `role` claim (see login.md); the register payload is JSON with nested `address` |
| AUTH-IDEA-005 | AUTH | `POST /users/register` with an existing email returns 409 and the duplicate message. Variants: the same email in a different case (`EXPLORER+…@EXAMPLE.COM`), the email with surrounding spaces | API | data integrity | P2 | Login is case-insensitive (see login.md), so case-variant duplicates would collide at login | 409 observed for the exact match; case variant not tried |
| AUTH-IDEA-006 | AUTH | Age limits on DOB: the 18th birthday today is accepted, one day short shows "Customer must be 18 years old.", the 75 boundary shows "Customer must be younger than 75 years old." on the side that's too old, and a future date (`2030-01-01`) is rejected by the server | UI | boundary | P2 | Business rule enforced only by the server; the exact boundaries are unknown | 422 messages for `2015-06-15` and `1899-12-31`; the client accepts future dates |
| AUTH-IDEA-007 | AUTH | Submitting the empty form shows all 12 required messages (exact texts in section 3) and makes no `/users/register` call | UI | negative | P2 | Baseline validation coverage | Section 3, required fields |
| AUTH-IDEA-008 | AUTH | Password length boundary: 7 chars that meet every class rule (`Abcde1!`) is rejected and 8 chars (`Abcdef1!`) is accepted; the message should state 8, not "minimal 6" | UI | boundary | P2 | The message contradicts the hint (8) and the actual rule | `password-error` for `Abcde1!` |
| AUTH-IDEA-009 | AUTH | Each missing password class shows a specific message, not "Password can not include invalid characters.". Variants: no uppercase (`abcdefg1!`), no lowercase, no digit (`Abcdefg!`), no symbol (`Abcdefg1`); a non-ASCII symbol (`€`) | UI | negative | P2 | Misleading guidance leads to failed sign-ups | Section 3, password probes |
| AUTH-IDEA-010 | AUTH | `POST /users/register` with missing or invalid fields returns 422 with per-field keys (`first_name`, `address.street`, `dob`, …) and creates nothing | API | negative | P2 | The API contract for clients other than this UI | 422 bodies in section 4 |
| AUTH-IDEA-011 | AUTH | Script or HTML in First name, Last name, Street and City (for example `<script>alert(1)</script>`, `<b>x</b>`) is stored as text and rendered escaped wherever it's shown (nav user menu, billing step prefill) | UI | security | P2 | Stored XSS through profile fields shown in the nav and at checkout | No client filtering observed on `first-name`; the name appears in `nav-menu` and in the checkout greeting |
| AUTH-IDEA-012 | AUTH | Maximum lengths: the 41st char of First name, 21st of Last name, 71st of Street, 41st of City and State, 11th of Postal code and 25th of Phone are rejected with a readable message (ideally client side, before submit) | UI | boundary | P3 | Only server-side limits exist, and the messages show internal paths such as "address.street" | 422 body in section 4 |
| AUTH-IDEA-013 | AUTH | Email format: `plain`, `user@@x.com` and `" a@b.com"` show "Email format is invalid"; `user@example.com` is accepted; confirm whether `a@b` (no TLD) should be accepted | UI | negative | P3 | Bad emails block password reset and invoices | `email-error` probes |
| AUTH-IDEA-014 | AUTH | Phone accepts digits only: `+31612345678`, `123-456-7890`, `(555) 0100` and `abc` show "Only numbers are allowed."; `0612345678` is accepted | UI | negative | P3 | Rejecting the "+" may block international customers (business question) | `phone-error` probes |
| AUTH-IDEA-015 | AUTH | DOB format: `2000-13-01`, `2000-02-30`, `01-01-2000`, `2000/01/01` and `abc` show "Please enter a valid date in YYYY-MM-DD format." | UI | negative | P3 | Date parsing edge cases | `dob-error` probes |
| AUTH-IDEA-016 | AUTH | Postal code is validated against the selected country (data in the section 3 table: US, NL, DE, GB, BE accepted and rejected values; AQ accepts anything) with "Please enter a valid postal code for the selected country." | UI | negative | P3 | Country-specific rules are easy to break | `postal_code-error` probes |
| AUTH-IDEA-017 | AUTH | Address lookup: selecting NL and entering `1234AB` + `42` fills Street, City and State, the fields stay editable, and a manual edit after the lookup is kept on submit | UI | happy path | P3 | Autofill overwrites user input, so it's a data-quality risk | `GET /postcode-lookup` 200, fields overwritten |
| AUTH-IDEA-018 | AUTH | `GET /postcode-lookup` contract: a valid request returns 200 with `street, house_number, city, state, country, postcode`; house_number > 10 chars returns 422 "The house number field must not be greater than 10 characters."; an invalid postcode returns 422 | API | negative | P3 | Shared by registration and the checkout billing step | Section 4 |
| AUTH-IDEA-019 | AUTH | `POST /users/register` with house_number longer than 10 chars (11 and 256) is rejected the same way the lookup rejects it | API | boundary | P3 | Not listed among the errors when 256 chars were sent; a possible missing limit | 422 body without a house_number key |
| AUTH-IDEA-020 | AUTH | After a server error, correcting the fields clears or updates the `register-error` block before or on the next submit | UI | state/flow | P4 | A stale error confuses users | "Customer must be 18 years old." stayed after the DOB was fixed |
| AUTH-IDEA-021 | AUTH | The strength meter follows the typed value (weak for `abc`, strong for a policy-compliant password) and resets to empty when the field is cleared | UI | negative | P4 | The meter shows "Excellent" for an empty field | Section 3, strength meter |
| AUTH-IDEA-022 | AUTH | Accessibility: the password show/hide button has an accessible name and works by keyboard; visible labels mark required fields consistently (the labels say "First name" while the placeholder says "First name *") | UI | accessibility | P4 | The toggle has no name; required markers appear only in placeholders | Snapshot of `register-form` |
| AUTH-IDEA-023 | AUTH | Opening `/auth/register` while logged in redirects to the account area, or the behaviour is defined | UI | role/permission | P4 | Not observed; avoids a second account from an active session | Assumption, see open questions |
| AUTH-IDEA-024 | AUTH | After a successful registration the user sees confirmation feedback on `/auth/login` | UI | happy path | P4 | No message was observed after the 201 | Redirect with no toast or alert |

## 6. Possible defects

1. **Suspected: password min-length message says 6 but the rule is 8.**
   - Steps: open `/auth/register`, type `Abcde1!` in Password, tab out.
   - Expected: a message saying at least 8 characters (the on-page hint says 8).
   - Actual: "Password must be minimal 6 characters long."
2. **Suspected: a missing character class is reported as "invalid characters".**
   - Steps: type `Abcdefg!` (no digit) or `abcdefgh` in Password, tab out.
   - Expected: a message naming the missing rule.
   - Actual: "Password can not include invalid characters." The same message also appears, together with the required and min-length messages, when the field is empty.
3. **Suspected: the empty DOB shows two messages.**
   - Steps: submit the empty form.
   - Expected: "Date of Birth is required" only.
   - Actual: "Please enter a valid date in YYYY-MM-DD format." plus "Date of Birth is required".
4. **Suspected: no client-side length limits, and server messages show internal field paths.**
   - Steps: enter 41+ chars in First name and 71+ in Street with an otherwise valid form (country AQ), then submit.
   - Expected: inline limits or messages naming the field ("Street").
   - Actual: 422 shown as "The address.street field must not be greater than 70 characters." (and "address.postal code", "address.city", "address.state").
5. **Suspected: the stale server error stays after correction.**
   - Steps: submit with DOB `2015-06-15` and see "Customer must be 18 years old.". Change the DOB to `1990-01-01` without submitting.
   - Expected: the error clears or updates.
   - Actual: the error stays until the next submit.
6. **Suspected: the password strength meter is wrong.**
   - Steps (fresh `/auth/register`): type `abcdefghA1!` with the keyboard and see 0% and no label although the password meets every rule. Keep typing to 15 chars and it shows "Excellent". Select all and delete, and it **still shows "Excellent" 100%**.
   - Expected: the meter follows the value and is empty for an empty field.
7. **Suspected (minor): the address lookup is called twice per change.** Every country, postcode or house-number change produced two identical `GET /postcode-lookup` requests.

## 7. Not explored

- **Server-side password policy and mass assignment** (AUTH-IDEA-003, AUTH-IDEA-004). These would need extra `POST /users/register` calls that could create more accounts. The rules allow one throwaway account per run.
- **Registering with a case variant of an existing email** (AUTH-IDEA-005). If accepted, it would create a second account.
- **Exact 18-year and 75-year boundary days.** Each accepted probe would create an account.
- **`/auth/register` while logged in.** When tried, the session token had already been invalidated by the environment reset.
- **"Sign in with Google" from the registration flow.** Out of scope, and the sandbox can't reach Google.
- **Language switcher** (`language-select`, DE/EL/EN/ES/FR/NL/TR) and translated messages. Not in scope.
- Profile editing (`/account/profile`), favourites, invoices and messages are out of scope.

## 8. Open questions

1. What is the intended password policy: 6 or 8 characters minimum? Is the space character allowed (`Ab1! Cd2@` passed)? Which symbols count as "special" (`€` is rejected)?
2. Should a phone number with a leading `+` (international format) be allowed?
3. Should `a@b` (no TLD) be accepted as an email?
4. Is it intended that the address lookup overwrites street, city and state the user already typed? The lookup returns generated (fake) addresses for any postcode. Is that only a property of this demo?
5. Should registration show a success message, or log the user in automatically?
6. Is there a server-side limit for house_number on register (the lookup limits it to 10)?
7. The environment's data was reset around 06:00 UTC during this run: tokens were invalidated, the account and carts were deleted, and product IDs were regenerated. What is the reset schedule? Tests that register and then log in must finish within one reset window, or handle a reset.

# Exploration: Login and logout (AUTH)

## 1. Scope and run info

| Item | Value |
|---|---|
| Area | Login, logout, nav state anonymous vs logged in, forgot-password link (page only) |
| Module | `AUTH` (ideas AUTH-IDEA-025 to AUTH-IDEA-046; registration ideas 001 to 024 are in [signup.md](signup.md)) |
| Date | 2026-11-12 (run 05:46 to 06:04 UTC) |
| Pages visited | `/auth/login`, `/auth/forgot-password`, `/account` (after login), `/account` (anonymous, redirected), `/` (nav states) |
| Throwaway account | Yes, the one created in [signup.md](signup.md) ("the throwaway explorer account"). It was used for 2 successful logins (one on `/auth/login`, one inside checkout) and 1 deliberate wrong-password attempt. The environment data reset around 06:00 UTC deleted it, so a third login failed. |
| Order placed | No |
| Shared demo accounts | Not used |

## 2. Site map

| Page | URL / route | Role | Purpose | Key elements (role, name, data-test) |
|---|---|---|---|---|
| Login | `/auth/login` (title "Login - Practice Software Testing - Toolshop - v5.0") | anonymous | Sign in | heading "Login" (h3); button "Sign in with Google" (class `google-sign-in-button`, **no data-test**); text "or use"; form `login-form` (autocomplete off); textbox "Email address *" `email` (type email, placeholder "Your email"); textbox "Password *" `password` (type password, placeholder "Your password"); show/hide button next to the password (**no accessible name, no data-test**; toggles type password/text); submit input "Login" `login-submit` (aria-label "Login"); link "Register your account" `register-link` (`/auth/register`); link "Forgot your Password?" `forgot-password-link` (`/auth/forgot-password`); error `email-error`, `password-error`, `login-error` (aria-live="assertive") |
| Forgot password | `/auth/forgot-password` (title "Forgot Password - …") | anonymous | Request a password reset | heading "Forgot Password"; form `forgot-password-form`; `email` ("Email address *"); submit `forgot-password-submit` with value "Set New Password". **Not submitted.** |
| Account overview | `/account` (title "Overview - …") | customer | Landing page after login | heading "My account" |
| Nav, anonymous | every page | anonymous | Navigation | `nav-home`, `nav-categories` (dropdown: `nav-hand-tools`, `nav-power-tools`, `nav-other`, `nav-special-tools`, `nav-rentals`), `nav-contact`, **`nav-sign-in`** "Sign in" (`/auth/login`), `language-select` |
| Nav, logged in | every page | customer | Navigation | the same plus **`nav-menu`** (button showing the customer's first and last name) with `nav-my-account` "My account", `nav-my-favorites` "My favorites", `nav-my-profile` "My profile", `nav-my-invoices` "My invoices", `nav-my-messages` "My messages", `nav-sign-out` "Sign out". `nav-sign-in` is gone. |
| Checkout sign-in step | `/checkout` step 2 | anonymous | Inline login during checkout | Same `email` / `password` / `login-submit` data-tests, **no Google button and no show/hide button**. See [cart.md](cart.md). |

## 3. Observed rules

### Client-side validation (no API call is made)
- Submitting the empty form gives `email-error` "Email is required" and `password-error` "Password is required".
- Email format, `email-error` "Email format is invalid":
  - rejected: `not-an-email`, `plainaddress`, `@example.com`, `a b@example.com`, `user@`, `user@@example.com`, and a 262-char address
  - accepted: `a@b`, `a@b.c`, `" user@example.com "` (the browser trims type=email values)
- Password length, `password-error` "Password length is invalid": shown for 1 and 2 characters. 3 or more characters are accepted on the client.

### Server-side results
- Unknown email + `wrongpass1`: `POST /users/login` 401 `{"error":"Unauthorized"}`, UI `login-error` "Invalid email or password".
- Existing account (the throwaway explorer account) + wrong password: **the same** message, "Invalid email or password". No user enumeration from the message.
- 4 consecutive failures with an unknown email: the same message each time, no lockout or throttling message, every response 401.
- Lockout on an existing account: **not observed**. Only 1 failure was made against the real account.
- An uppercase variant of the registered email (`EXPLORER+…@EXAMPLE.COM`) with the correct password **logged in**, so email matching is case-insensitive.

### Successful login
- `POST /users/login` 200, then a full page load to **`/account`**. Heading "My account", title "Overview - …".
- The token is stored in `localStorage` under the key `auth-token`. It is a JWT with claims `iss, iat, exp, nbf, jti, sub, prv, role`, and **exp - iat = 5 minutes**.
- Right after login, `GET /users/me` returned 401 once and then 200 (a race between the call and the token).

### Logout
- `nav-menu` then `nav-sign-out`: the browser goes to `/auth/login`, `auth-token` is removed from localStorage, and `nav-sign-in` is back.
- **No server-side logout request was observed.** After logout the app called `GET /users/refresh`, which returned **500** `{"message": "Server Error"}`.
- Opening `/account` anonymously redirects to `/auth/login`.

### Token invalidated by the server (observed by accident during the data reset)
- With a token in localStorage that wasn't yet past `exp` but that the API rejected (`GET /users/me` 401), the nav on `/`, `/auth/register` and `/auth/login` showed **neither "Sign in" nor the user menu**. Screenshot: `test-results/mcp/login-stale-token-nav-missing-signin.png`.
- After the token's `exp` time passed, "Sign in" appeared again (the stale token was still in localStorage).

### Console
- Every anonymous page load calls `GET /users/me` twice (401 each time), logged as "ERROR {message: Unauthorized}".

## 4. API calls observed

| Page / action | Method | Path | Status | Notes |
|---|---|---|---|---|
| Any page load | GET | `/users/me` | 401 (anonymous) / 200 (logged in) | Called twice per load |
| Login: wrong credentials | POST | `/users/login` | 401 | `{"error":"Unauthorized"}` |
| Login: valid | POST | `/users/login` | 200 | Returns the JWT stored as `auth-token` (value not recorded) |
| Right after login | GET | `/users/me` | 401 then 200 | Race |
| After logout | GET | `/users/refresh` | 500 | `{"message":"Server Error"}` |
| Empty or invalid-format submit | none | none | none | Blocked on the client |

## 5. Potential tests

| Idea ID | Module | Title | Layer | Kind | Priority | Why it matters | Evidence |
|---|---|---|---|---|---|---|---|
| AUTH-IDEA-025 | AUTH | Valid login on `/auth/login` redirects to `/account` (heading "My account"), shows `nav-menu` with the customer's name and removes `nav-sign-in` | UI | happy path | P1 | Core authentication | `login-submit`, POST `/users/login` 200, nav change |
| AUTH-IDEA-026 | AUTH | A wrong password for an existing account and an unknown email both show exactly "Invalid email or password" in `login-error` and stay on `/auth/login` | UI | security | P1 | Prevents account enumeration | Same message seen for both cases |
| AUTH-IDEA-027 | AUTH | Repeated failed logins on one existing account trigger a lockout or throttle with a clear message, and a correct login during the lockout is refused | UI | security | P1 | Brute-force protection; behaviour unknown | Not observed (only 1 failure on a real account); see open questions |
| AUTH-IDEA-028 | AUTH | Logout through `nav-menu` then `nav-sign-out` removes `auth-token`, redirects to `/auth/login`, shows `nav-sign-in`, and the browser Back button doesn't show account data | UI | state/flow | P1 | Session must really end on shared devices | Logout observation |
| AUTH-IDEA-029 | AUTH | Customer routes opened anonymously redirect to `/auth/login`. Variants: `/account`, `/account/profile`, `/account/invoices`, `/account/favorites`, `/account/messages` | UI | role/permission | P1 | Protects personal data | `/account` redirected; the other routes come from the nav links |
| AUTH-IDEA-030 | AUTH | A token captured before logout is rejected by `GET /users/me` after logout | API | security | P1 | No logout request was observed, so the JWT may stay valid until `exp` | Section 3, logout |
| AUTH-IDEA-031 | AUTH | `POST /users/login` contract: valid credentials return 200 with a token; a wrong password or unknown email returns 401 `{"error":"Unauthorized"}`; a missing email or password returns 4xx with field errors | API | negative | P1 | Every authenticated test depends on it | Section 4 |
| AUTH-IDEA-032 | AUTH | `GET /users/me`: 401 without a token, 200 with a valid token (the user's own profile only), 401 with an expired or tampered token | API | security | P2 | Identity endpoint used on every page | Section 4 |
| AUTH-IDEA-033 | AUTH | Rapid repeated `POST /users/login` failures from one client get throttled (for example 429) | API | security | P2 | 4 rapid failures returned 401 with no throttling | Section 3 |
| AUTH-IDEA-034 | AUTH | Submitting the empty login form shows "Email is required" and "Password is required" and sends no `/users/login` request | UI | negative | P2 | Baseline validation | `email-error`, `password-error` |
| AUTH-IDEA-035 | AUTH | Session expiry: after the 5-minute token lifetime, the next action either refreshes the session or sends the user to login with a message; `GET /users/refresh` doesn't return 500 | UI | state/flow | P2 | Short TTL plus a failing refresh endpoint means users may be logged out mid-task | JWT exp - iat = 5 min; `/users/refresh` 500 |
| AUTH-IDEA-036 | AUTH | Nav differs by role: anonymous shows `nav-sign-in`; a customer shows `nav-menu` with My account, My favorites, My profile, My invoices, My messages and Sign out | UI | role/permission | P2 | Visible proof of auth state | Section 2, nav rows |
| AUTH-IDEA-037 | AUTH | Injection strings in Email and Password (for example `' OR '1'='1`, `admin'--`, `<script>`) produce a validation error or the generic 401, never a 500 or a login | UI | security | P2 | Login is the most attacked form (record the idea only) | Assumption based on the form fields |
| AUTH-IDEA-038 | AUTH | Password length boundary on the client: 1 and 2 chars show "Password length is invalid"; 3 chars passes the client and reaches the API | UI | boundary | P3 | Documents the client rule (3) against the registration rule (8) | `password-error` probes |
| AUTH-IDEA-039 | AUTH | Email format on login: `plainaddress`, `@example.com`, `user@`, `user@@example.com`, `a b@example.com` show "Email format is invalid"; confirm whether `a@b` is valid | UI | negative | P3 | Consistent with registration | `email-error` probes |
| AUTH-IDEA-040 | AUTH | Email is case-insensitive at login (an uppercase variant of the registered email logs in) | UI | happy path | P3 | Users type emails inconsistently | Observed login with the uppercase variant |
| AUTH-IDEA-041 | AUTH | When the stored token is rejected by the API (401) but not yet expired, the nav still shows `nav-sign-in` and the stale token is cleared | UI | state/flow | P3 | Users were left with no way to sign in from the nav | Screenshot `login-stale-token-nav-missing-signin.png` |
| AUTH-IDEA-042 | AUTH | After being sent to `/auth/login` from a protected page (for example `/account/invoices`), a successful login returns to that page | UI | state/flow | P3 | Usability; the redirect target wasn't observed for anything other than `/account` | Assumption, see open questions |
| AUTH-IDEA-043 | AUTH | Links on the login page: "Forgot your Password?" opens `/auth/forgot-password` (heading "Forgot Password", `email`, `forgot-password-submit` "Set New Password"); "Register your account" opens `/auth/register` | UI | happy path | P3 | Recovery and sign-up paths | `forgot-password-link`, `register-link` |
| AUTH-IDEA-044 | AUTH | The "Sign in with Google" button is present on `/auth/login` with an accessible name, and starts an OAuth redirect (verify in an environment that can reach Google) | UI | happy path | P4 | Alternative login path; unreachable in the sandbox | `google-sign-in-button` |
| AUTH-IDEA-045 | AUTH | Accessibility: the password show/hide button has an accessible name and toggles type password/text; the `login-error` alert is announced (aria-live assertive) | UI | accessibility | P4 | The toggle has no name; the toggle works | DOM check |
| AUTH-IDEA-046 | AUTH | Opening `/auth/login` while logged in redirects to `/account`, or the behaviour is defined | UI | role/permission | P4 | Not observed | Assumption, see open questions |

## 6. Possible defects

1. **Suspected: logout doesn't end the session on the server, and the refresh endpoint fails.**
   - Steps: log in, open `nav-menu`, click `nav-sign-out`, and watch the network.
   - Expected: a logout or invalidate request, and no 5xx.
   - Actual: no logout request. `GET /users/refresh` returns 500 `{"message":"Server Error"}`.
2. **Suspected: the nav has no "Sign in" when the stored token is rejected by the server.**
   - Steps: log in, then make the server reject the token before its `exp` (seen after the environment reset; it can likely be reproduced by editing the `auth-token` value in your own browser), and reload `/`.
   - Expected: the nav shows "Sign in" (or the session is cleared).
   - Actual: the nav shows neither `nav-sign-in` nor `nav-menu` until the token's `exp` passes. See `test-results/mcp/login-stale-token-nav-missing-signin.png`.
3. **Suspected (minor): duplicate and racing `/users/me` calls.** Every page load calls `GET /users/me` twice. Right after a successful login the first call returns 401 and the second 200, which logs console errors.
4. **Suspected (accessibility): the password show/hide button has no accessible name or data-test** (`<button type="button" class="btn btn-outline-secondary">` with only an eye icon).

## 7. Not explored

- **Lockout on an existing account.** Repeated wrong passwords on the throwaway account were planned for the end of the run, but the environment reset deleted the account first. The rules allow only one throwaway account per run, so no new account was created.
- **Login while already logged in, register while logged in, and the redirect back to the originally requested page.** The token was invalidated by the environment reset before these checks.
- **Submitting "Set New Password"** on `/auth/forgot-password`. Out of scope (only the link and the page were requested).
- **"Sign in with Google".** The sandbox can't reach Google. Not clicked.
- **Admin login and the admin nav.** Out of scope; shared admin credentials are not used.
- `nav-my-favorites`, `nav-my-profile`, `nav-my-invoices` and `nav-my-messages` were seen in the menu but not opened (out of scope).

## 8. Open questions

1. Is there an account lockout after N failed logins (how many, how long, what message)? Is there IP rate limiting on `POST /users/login`?
2. Is the 5-minute JWT lifetime intended for customers? How should the UI behave on expiry, given that `GET /users/refresh` returns 500?
3. Should logout invalidate the token on the server?
4. After login, should the user return to the page they were sent from (for example a protected route), or always land on `/account`?
5. The client accepts a 3-character password at login while registration requires 8. Is that intended (legacy accounts)?
6. When does the public environment reset its data (observed around 06:00 UTC)? Tokens and accounts don't survive it.

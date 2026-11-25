# ADR 013: "Sign in with Google" without contacting Google

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

AUTH-TC-038 checks that the "Sign in with Google" button on `/auth/login` has an accessible name and opens Google's OAuth sign-in in a popup. Human decision of 2026-11-25 (answer 044a): "Leave the full flow out". Only the button's name and the popup URL are checked, and the popup's traffic is blocked. Completing the sign-in would need a real Google account and credentials typed on a third-party site.

Checked live on 2026-11-25:
- The button is `<button aria-label="Sign in with Google" class="google-sign-in-button">` with no data-test. `getByRole('button', { name: 'Sign in with Google' })` finds it.
- The popup first opens `GET {API_URL}/auth/social-login?provider=google`. The API answers **302** with `Location: https://accounts.google.com/o/oauth2/auth?client_id=…&redirect_uri=https%3A%2F%2Fapi.practicesoftwaretesting.com%2Fauth%2Fcb%2Fgoogle%2F&scope=openid+profile+email&response_type=code`. Google then redirects to its own sign-in page.
- Playwright routes only intercept the **first** request of a redirect chain. A route on `accounts.google.com` therefore can't stop the popup from loading Google's page.

## Decision

1. `LoginPage.googleSignInButton` uses `getByRole` with the aria-label name.
2. `LoginPage.openGoogleSignIn()` intercepts the popup's one `GET /auth/social-login` request with a context route (`times: 1`):
   - It asks the API itself with `route.fetch({ maxRedirects: 0 })` and records the status and the `Location` header.
   - It fulfils the popup's request with a blank stand-in page, so the redirect is never followed and **no request reaches Google**. The probe on 2026-11-25 recorded zero requests to a Google host.
   - It returns `{ popup, socialLoginUrl, socialLoginStatus, redirectUrl }`. The test asserts the Expected Result on `redirectUrl`: host `accounts.google.com`, and `redirect_uri`, `response_type` and `scope` from the query. It also asserts that the original page stays on `/auth/login`.
   - It doesn't assert or throw on the status or a missing `Location`. It throws a clear error only when the popup never calls the endpoint, or when the API can't be reached.
3. This is not mocking of the app's behaviour. The API's real answer is used, and only the step to a third-party site is replaced. ADR 006 decision 4 ("no route mocking of the app's own API") still applies to every other case.

## Consequences

- `popup.url()` is the API URL (`/auth/social-login?provider=google`), not Google's. The CSV's "popup navigates to a URL on host accounts.google.com" is asserted on `redirectUrl`: the URL the popup is sent to.
- If the app stops going through the API first (for example a direct `window.open` to Google), `openGoogleSignIn()` fails with "the popup … never requested …/auth/social-login". The page object then needs a new design (test-architect). The test must not be weakened.
- Nothing is typed on Google and no Google cookies are set. The test works with or without access to Google.

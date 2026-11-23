# ADR 006: Asserting API calls made by UI actions

- **Status:** Accepted
- **Date:** 2026-11-19

## Context

Several UI cases assert the status of the API call behind an action: `POST /users/register` 201/409/422, `POST /users/login` 200/401, `GET /postcode-lookup` 200. AUTH-TC-007 asserts that **no** `POST /users/register` is sent. Observed live on 2026-11-19:
- the registration page sends each postcode lookup **twice** (about 16 ms apart, after a debounce of about 300 ms)
- it also looks up for Antarctica, overwriting Street, City and State with generated values

## Decision

`utils/network.ts` provides the only sanctioned patterns. Calls are matched on the API origin, the method, the exact pathname (or a RegExp for paths with IDs) and optionally a subset of query parameters.

1. **Wait for and assert a response:** `waitForApiResponse(page, method, path, { query })` returns a promise for the response. Create it **before** the action and await it **after**. It resolves for any status, so the test asserts the status. (An optional `status` filter for state waits was added on 2026-11-19; see the amendment below.) Page objects wrap the common cases: `registerPage.submitAndWaitForResponse()`, `loginPage.submitAndWaitForResponse()`, `productPage.addToCart()`.
2. **No request was sent:** `trackApiCalls(page, method, path)` records matching requests from that moment on. Assert the visible client-side outcome first (the field errors), then `expect(tracker.requests).toHaveLength(0)`.
3. **Postcode lookup settled:** `registerPage.waitForAddressLookup(query?)` waits for a matching lookup response, then for every lookup in flight to finish, then (for a 200) until the app has written the looked-up street into Street. It returns the last response. Call it before the action that triggers the lookup. After it resolves, typing into Street, City or State is never overwritten. `fillForm()` uses it automatically.
4. No `waitForTimeout`, no `networkidle`, no route mocking of the app's own API in these cases.

## Consequences

- If the lookup stops firing, `waitForAddressLookup` times out with Playwright's normal timeout error. If a 200 lookup never fills Street, it fails after 10 s with "Street was not filled by the postcode lookup". Neither failure is hidden.
- The duplicate lookup (suspected defect 7) is tolerated, not asserted. `registerPage.addressLookups.requests` is available if a future case wants to assert the call count.

## Amendment 2026-11-19: status filter for state waits

**Context.** AUTH-TC-001 step 14 and AUTH-TC-002 step 8 assert `nav-menu` right after a UI login. The engineer observed live:
1. The app's first `GET /users/me` after the Login click returns **401**, because it is sent before the new token is used.
2. One request is aborted.
3. Only then do two `GET /users/me` calls return 200 on `/account` and render the user menu.

`waitForApiResponse` without a filter resolves on the first match of any status. Created before the click it resolved on the 401; created after the redirect it raced with the 200. The reviewer saw `nav-menu` not found within 5 s on the shared demo. The human chose a status filter.

**Decision.** `waitForApiResponse(page, method, path, { query?, status? })`. `status` is a number or a list of numbers.
- When given, matching responses with another status are skipped, and the promise resolves on the first one with a wanted status.
- When omitted, behaviour is unchanged: the first match of any status.

Rules:
- Use `status` only to **wait for a state**, such as "profile loaded after login", before a web-first assertion.
- Never use it on the call whose status is the Expected Result. A wrong status would then show up as a timeout instead of the actual value. Assert those without the filter, for example `loginPage.submitAndWaitForResponse()`.
- As always, create the promise before the action that triggers the call.

**Consequences.**
- If the app never sends a matching call with the wanted status, the wait times out with Playwright's normal error naming the predicate. That is a visible failure: a suspected product bug, or a wrong expectation.
- Existing callers without `status` are unaffected.

# ADR 007: Account-creating tests, unique emails and relative dates

- **Status:** Accepted
- **Date:** 2026-11-19

## Context

Human decisions of 2026-11-19 for signup:
- automated runs may create accounts on the public demo with unique `qa+<yyyymmddhhmmssSSS>@example.com` emails, one per case per run, and one per variant iteration for multi-variant cases
- relative dates of birth are computed from the current UTC date
- cases must not run within 5 minutes of 00:00 UTC or on 29 February
- the daily data reset at about 06:00 UTC deletes accounts and invalidates tokens

Tests run in parallel workers, so two workers can ask for an email in the same millisecond.

## Decision

1. `uniqueEmail()` (`utils/factories.ts`) returns exactly `qa+<yyyymmddhhmmssSSS>@example.com` in UTC. Within a worker, timestamps only move forward. Across workers, each worker uses only milliseconds whose last two digits equal its `TEST_PARALLEL_INDEX` mod 100, so values never collide. A timestamp is at most 99 ms in the future. Call it once per account to create, inside the test (each variant test calls it itself, see ADR 008), never at module level. *Amended by ADR 015:* `uniqueEmail({ domain })` changes only the part after the '@' (AUTH-TC-033 (f)/(g)); the default stays `example.com` and the local part and uniqueness guarantees are unchanged.
2. `buildRegisterPayload(overrides)` (API) and `buildRegistrationForm(overrides)` (UI) build the CSV defaults: Test Customer, DOB today-30y (UTC), NL 1234AB 42 (Gerritsenstraat, Oosthuizen, Groningen), phone 0612345678, a new unique email and the fake password `Abcdef1!x`. Static values live in `test-data/registration.json` (*amended by ADR 015:* read through `utils/test-data.ts`; the country label comes from `test-data/app-texts.json`, the age from `adultAgeYears` via `adultDob()`). In the UI builder an `undefined` override means "leave this field empty".
3. `utcDateYearsAgo(years, plusDays)` (`utils/dates.ts`) computes the relative dates. `relativeDateWindow()` reports whether now is safe. Tests that use relative dates start with `test.skip(!dateWindow.safe, dateWindow.reason)`. This is a conditional skip with a reason, allowed by the conventions. It never skips because of a product result.
4. `stringOfLength(n, char)` builds over-long values (for example `stringOfLength(41, 'A')`).
5. *Replaced by ADR 008:* multi-variant cases get one `test()` per variant, and each variant test creates its own email and dates.
6. Precondition helpers (`usersApi.createAccount`, `usersApi.loginForToken`, `productsApi.findInStockByName`) throw a clear error when the setup call fails. Raw client methods never throw on a status, so assertions stay in tests.

## Consequences

- Accounts created by tests stay until the daily reset. There is no cleanup endpoint, and none is needed under the human's policy.
- Runs near the daily reset (about 06:00 UTC) are avoided by scheduling only. The human decided on 2026-11-19 that there is no code guard (see conventions section 8).
- Products are looked up by name at run time, because the reset regenerates product IDs.

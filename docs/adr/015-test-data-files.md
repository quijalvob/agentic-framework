# ADR 015: Test data and expected app texts live in test-data/, not in specs

- **Status:** Accepted
- **Date:** 2026-12-02
- **Amends:** ADR 007 item 2 (where static values live), ADR 008 item 7 (where variant tables live)

## Context

The human decided on 2026-12-02 that every spec takes its data from data files under `test-data/` instead of literals:
1. **Scope:** both input values and expected app text move.
   - Inputs: names, addresses, phone, passwords (including the wrong password), invalid and valid emails and email domains, invalid and valid dates and ages, countries and postcodes, injection strings, boundary maximum lengths and fill characters, variant tables, customer routes.
   - Expected text: error, required-field and server validation messages, labels, menu item texts, 'Sign in', the checkout greeting, 'Set New Password', the Google OAuth expectations, 'Unauthorized'.
2. **API specs too:** `login.api.spec.ts` and `signup.api.spec.ts` share values with the UI specs, so each value must exist exactly once and be usable from all four specs.

Before this, the login and signup specs held about 300 such literals. Several were duplicated: `WRONG_PASSWORD`, `SQLI`, `ACCOUNT_LOCKED` and others were defined in both login specs, 'Test'/'Customer' and NL/1234AB/42 repeated `registration.json`, and password lengths were magic numbers (`ofLength(9)`).

## Decision

1. **Five JSON files, split by what the data is, not only by feature:**

   | File | Holds |
   |---|---|
   | `test-data/registration.json` | The default throwaway account: person, fake passwords, adult age (30), NL address, unique-email format (`qa+` prefix, default domain), in-stock product name |
   | `test-data/app-texts.json` | Every expected text or value the app shows or returns, **grouped by where the app produces it** (`usersApi`, `postcodeApi`, `registerPage`, `loginPage`, `forgotPasswordPage`, `navMenu`, `checkoutPage`, `countries`), plus `sharedFieldErrors` for texts that several producers show identically |
   | `test-data/injection.json` | Injection payloads used by both features (SQLi, SQL comment email, script tag, bold tag, img onerror) |
   | `test-data/signup.json` | Signup-only inputs: field limits, named dates, per-case data and variant tables |
   | `test-data/login.json` | Login-only inputs and expected values: wrong password, token lifetime, Google OAuth expectations, per-case data and variant tables (routes named by their `CUSTOMER_ROUTES` key) |

   - App texts are grouped by producer, so a text that several features assert exists once. Example: 'Invalid email or password' is `appTexts.loginPage.invalidCredentials` for signup AUTH-TC-002 and every login case. An **identical text is stored once**, even when different producers show it (human decision 2026-12-02, Q2): the register page's and the login page's 'Email is required' and 'Password is required' are stored once each, in `sharedFieldErrors.required`. `utils/test-data.ts` adds them to both `appTexts.registerPage.required` and `appTexts.loginPage.required`, so specs still read the text through the page that shows it. A text stored twice in `app-texts.json` fails at import.
   - Per-case data sits under `cases["<Case ID>"]`, so CSV, data and spec link by ID. A value that more than one case uses sits in a named section (`fieldLimits`, `dobs`) and the cases **refer to it by name**. Routes are referred to by their key in `CUSTOMER_ROUTES` (`pages/routes.ts`, decision 6).
   - Variant tables follow ADR 008. They hold the key and the inputs, with relative dates as descriptors (`{ "yearsAgo": 18, "plusDays": 1 }`), never computed dates or emails. They hold **no label**: `utils/test-data.ts` derives it (`<today-18y+1d>`, `2000/01/01`, `GB`, `/account`, `qa+<yyyymmddhhmmssSSS>@b`), so the test titles stay exactly as before and keep their Allure history.
   - Every file has a `$comment` saying that passwords are fake values for throwaway accounts, never real credentials. `.env` credentials never go into `test-data/`.
2. **Typed access only through `utils/test-data.ts`.** It imports the JSON and exports `appTexts`, `injection`, `registrationData`, `signupData` and `loginData`, plus `displayName()`, `checkoutGreeting()`, `countryLabel()`, `uniqueEmailLabel()` and `stringOfLength()`.
   - Name references are resolved at import (`"error": "under18"` becomes the message text). A reference to an unknown name, a duplicate or malformed variant key, a field limit on a non-registration field, or a missing required-field message, an identical text stored twice in `app-texts.json` throws at import, naming the file and the entry. The whole run then fails at once, never one assertion later.
   - Everything exported is deep-frozen, so a test can't change data that another test in the same worker reads.
   - Specs never import the JSON files.
3. **Generated values stay in `utils/factories.ts`**, now built from the data:
   - `uniqueEmail({ domain })` (default `example.com`; same local part and uniqueness guarantees, ADR 007)
   - `adultDob()`, `atMaxLength(field)`, `overMaxLength(field)`, `payloadName(person)`
   - `registrationData` and `stringOfLength` are re-exported from there so existing imports keep working.
4. **Dates:** `utils/dates.ts` adds `DobDescriptor`, `resolveDob(descriptor)` (call it inside the test, after the `relativeDateWindow()` skip line) and `dobLabel(descriptor)`.
5. **Patterns built from data:** `utils/matchers.ts` provides `ofLength(n)` (use `value.length`, never a number), `urlEndsWith(path)` and `textEndsWith(suffix)`.
6. **Page objects own every route** (human decision 2026-12-02, Q1):
   - `RegisterPage.path` was added, next to the existing `LoginPage.path`, `AccountPage.path`, `ProfilePage.path` and `ForgotPasswordPage.path`.
   - `pages/routes.ts` holds `CUSTOMER_ROUTES` (`account`, `profile`, `invoices`, `favorites`, `messages`). `AccountPage.path` and `ProfilePage.path` are taken from it, so each path exists once.
   - The AUTH-TC-024 variant table and AUTH-TC-036 in `login.json` name **route keys** only (`"route": "invoices"`). `utils/test-data.ts` resolves them from `CUSTOMER_ROUTES` and fails on an unknown key. The resolved tables still give `path`, so the specs are unaffected.
7. **ESLint guard:** `no-restricted-syntax` entries (`noLiteralTestData()` in `eslint.config.mjs`) flag string literals in typed or selected values, value and URL matchers, request bodies, form data, lookups, size helpers and data constants.
   - The guard applies to `tests/generated/` only. The specs promoted before this ADR would fail it, and `npm run lint` lints `tests/ui/` and `tests/api/` in CI.
   - On the current specs it reports about 300 literals and no false positives. It ignores step titles, tags, `caseMeta`, `test.use`, API paths in network waits, status codes, booleans, `typeof` checks, `''`, `'/'` and constants named `*_TITLE`.
   - It doesn't check literals inside `for … of [...]` arrays, because step-title arrays look the same. The reviewer checks those.

## Human decisions on the open questions (2026-12-02)

| # | Question | Human decision |
|---|---|---|
| Q1 | The customer routes `/account` and `/account/profile` existed both in `login.json` and as page-object paths | **(a) Page objects own all routes.** A routes map in `pages/` (`CUSTOMER_ROUTES`). `login.json` names route keys only (decision 6). |
| Q2 | Identical texts from different producers ('Email is required', 'Password is required' on the register and login pages) | **(b) Merge identical texts** into one shared entry (`sharedFieldErrors`, decision 1). An identical text stored twice fails at import. |
| Q3 | Equal values with different meanings ('1234AB' as the default postcode and as an accepted TC-013 NL value; 'ABCDE' in TC-013 and TC-014; 'abc' in TC-012, TC-016 and TC-032) | **(a) One value per meaning.** Values used for the same purpose are shared by name; equal values with different meanings stay separate. |
| Q4 | The exemptions in conventions section 5 (titles, tags, API paths in network waits, response and OAuth parameter keys, status codes, booleans, counts, HTML attribute values, `/\S/`, `'/'`, CSV transformations) | **(a) Confirmed as listed.** |

## Consequences

- When the app changes a text, one line in `app-texts.json` changes, and every spec that asserts it follows. When the CSV changes a value, the engineer edits the JSON, not the spec. The CSV stays the source of truth, and the JSON must match it.
- Specs are less self-explanatory: a reader follows `appTexts.usersApi.accountLocked` to the JSON. The names are chosen to read like the CSV.
- Variant tables are no longer module-level arrays in the spec. They come from `signupData.cases[...]` or `loginData.cases[...]`, already resolved and typed.
- Adding a case that needs new data means adding a `cases["<Case ID>"]` entry and, for a variant table or a name reference, a few lines in `utils/test-data.ts`. That work belongs to the test-architect. The engineer reports "this needs a framework change".
- **After the human promotes the rewritten login and signup specs**, extend the guard's `files` in `eslint.config.mjs` to `tests/ui/**/*.ts` and `tests/api/**/*.ts`, so approved specs stay clean too.

# Review: signup (data-refactored specs, ADR 015)

- **Reviewed:** the data-refactored versions written on 2026-12-02: `tests/generated/signup.spec.ts` (26 UI tests) and `tests/generated/signup.api.spec.ts` (5 API tests). `--list` shows 33 because it also counts the 2 `setup` tests. This review replaces the earlier review (round 2, 2026-11-19) of the originals, which are now in `tests/ui/signup.spec.ts` and `tests/api/signup.api.spec.ts`.
- **Against:**
  - `docs/test-cases/csv/signup.csv` (AUTH-TC-001 to AUTH-TC-018)
  - `docs/conventions.md` sections 4, 5 ("No literal test data or expected app text in specs" and its exemptions), 8 and 9
  - ADR 015, plus ADR 007 and ADR 008 as amended
  - the human decisions of 2026-12-02 (items 1 to 6), plus the two answers to this review's questions (section 6)
  - the originals in `tests/ui/` and `tests/api/`
- **Scope:** a data refactor. I checked that nothing in behaviour changed and that no literal test data or expected app text is left.

## 1. Verdict

**APPROVED**

The data refactor itself is clean, and I found no findings in it:
- No literal test data or expected app text is left outside the confirmed exemptions.
- Every resolved value equals the original literal.
- Titles, tags, step titles and step order are identical to the originals.
- No assertion was weakened or dropped.

The first version of this review was CHANGES REQUESTED for one reason. In my first `--repeat-each=3` run, **AUTH-TC-005 (a)** hit the 30 s test timeout once, during a latency spike on the shared demo (finding 1, then Major). A second full run was clean. **Human decision 2026-12-02 (Q2): "(b) Accept as environmental"**, treated like the host stall in the 2026-11-19 review. Finding 1 is therefore closed as environmental. The verdict is APPROVED, and nothing else in the specs changed.

There are no open Blocker, Major or Minor findings. Every check passes, with run A's single timeout accepted as environmental by the human.

## 2. Check results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **Pass** (exit 0) |
| `npx eslint tests/generated` (including the `noLiteralTestData` guard) | **Pass** (exit 0, no warnings) |
| `npx playwright test <both files> --list` | **Pass**: 33 (26 `ui` + 5 `api` + 2 `setup`). The rendered titles are character-for-character identical to the originals' `--list`. |
| `--repeat-each=3`, run A (config default of 3 workers, ADR 009), about 01:30 UTC | **Pass, with one environmental failure accepted by the human (Q2, 2026-12-02)**: 40 failed, 55 passed, 4.6 min. 39 were the expected product-bug failures. The 40th was **AUTH-TC-005 (a), iteration 2: `Test timeout of 30000ms exceeded`** during a shared-demo latency spike (finding 1, closed as environmental). The same test passed in iterations 1 and 3 (6.7 s, 6.3 s). |
| `--repeat-each=3`, run B (same settings), about 01:40 UTC | **Pass**: 39 failed, 56 passed, 4.0 min. Exactly the 13 expected product-bug tests failed, 3/3 each. No timeouts, the slowest test took 15.8 s, and there were no flaky results. |

**Run A, AUTH-TC-005 (a), from the trace** (accepted as environmental, Q2):
- The test stalled inside the precondition `registerPage.fillForm(...)` (`signup.spec.ts:219`), waiting for the postcode lookup.
- `registerPage.goto()` took about 14 s. The `GET /postcode-lookup?country=NL&postcode=1234AB&house_number=42` response took about 10 s (5.0 s wait + 5.0 s receive), and a second lookup was still pending when the 30 s budget ran out.
- Tests running in parallel in the same iteration were slowed 3 to 7 times as well: AUTH-TC-001 23.8 s (normally 13 to 16 s), AUTH-TC-002 43.1 s (normally 14 to 16 s), and AUTH-TC-005 (b) 28.0 s (normally 7 to 9 s; it reached its known B1 assertion with 2 s to spare).

**Expected product-bug failures.** Both runs had 3/3 of each, at the same spec line, with the same received values as the originals. That matches the engineer's report:

| Bug | Test | Failing CSV step (spec line) | Received |
|---|---|---|---|
| B1 | AUTH-TC-005 (b) | 2 (`signup.spec.ts:229`) | 201 |
| B2 | AUTH-TC-006 (a) | 2 (`:254`) | 422 |
| B3 | AUTH-TC-008 (step 4) | 4 (`signup.api.spec.ts:144`) | 201 |
| B4 | AUTH-TC-016 | 1 (`:590`) | 0 |
| B5 | AUTH-TC-003 | 2 (`signup.api.spec.ts:38`) | 403 |
| B6 | AUTH-TC-004 | 3 (`signup.api.spec.ts:88`) | 201 |
| B7 | AUTH-TC-017 | 2 (`:625`) | accessible name doesn't match `/\S/` |
| B8 | AUTH-TC-018 | 1 (`:654`) | URL stays `/auth/register` |
| B9 | AUTH-TC-012 (a) to (e) | 2 (`:485`) | `dob-error` not shown |

## 3. Findings

Severity counts (open): **Blocker 0 · Major 0 · Minor 0**. Finding 1 below was Major and is closed by human decision Q2 (2026-12-02).

| # | Severity | Case | File:Line | Issue | Suggested fix |
|---|---|---|---|---|---|
| 1 | ~~Major~~ Closed: environmental (human decision Q2, 2026-12-02) | AUTH-TC-005 (a). The same exposure applies to AUTH-TC-005 (b)/(c), AUTH-TC-006, AUTH-TC-010, AUTH-TC-011 and AUTH-TC-015. | `tests/generated/signup.spec.ts:212` (stalled at `:219`); same pattern at `:237`, `:345`, `:407`, `:541` | **Failed 1 of 6 runs** with the 30 s default test timeout. The cause is not a product bug. Each of these tests does a page load, a `fillForm` with a postcode lookup and a register call, all against the shared demo. Under the latency already documented in this file (API calls of up to 17 to 19 s, the reason AUTH-TC-001, 002 and 009 have `test.slow()`), that doesn't fit in 30 s. The same pattern was rated Major in round 1 of the original review. The data refactor didn't introduce it, but the repeated-run check must pass. | Give these register-form tests the same treatment as AUTH-TC-001, 002 and 009: `test.slow()` as the first line, with a one-line reason (shared-demo latency on page load, postcode lookup and register). Change no assertions and no waits. If you'd rather set a larger timeout for the whole file or project, report "this needs a framework change" so the test-architect can decide. Then rerun `--repeat-each=3`. **Not required:** the human accepted the timeout as environmental (Q2), so the specs stay as they are. If this timeout comes back in later runs, raise it again. |

### Checked and found correct (no finding)

- **No literal test data or expected app text left (decision 1, conventions section 5):**
  - I read every line of both files, including the places the lint guard can't see. The only `for … of [...]` arrays are `signup.api.spec.ts:158` (response keys, exempt) and `:164` (values read from the response body).
  - No variant table is declared in either spec. All four tables come from `signupData.cases[...]` (ADR 008 as amended, ADR 015).
  - The remaining literals all fall under the confirmed exemptions:
    - step and test titles, tags, `caseMeta`, `test.use({ role: 'customer' })`
    - API paths in `waitForApiResponse`/`trackApiCalls`, including the `/carts/{id}` regex
    - response keys, status codes, booleans, `null`, counts
    - `'password'`/`'text'` attribute values, `/\S/`, `'/'`
    - `.toUpperCase()`, the one leading and one trailing space, and `.replace('@', '')`
  - Also not data: `''` and `[]` (meaning "empty" and "no dialogs"), the `typeof … 'string'` checks, and one assertion message, `'precondition: add to cart'`.
  - The key names `'Tab'`/`'Enter'` (`signup.spec.ts:623, :629, :634`) are exempt by human decision Q1 (2026-12-02): they are the CSV action itself, not test data.
- **Values are unchanged.** I resolved every data reference against the original literal, and all match. That covers:
  - person, phone, both fake passwords, NL address, country labels, `AQ`/Antarctica, adult age 30
  - all 7 field limits and fill characters (at max and max + 1)
  - all register, login, users-API and postcode-API messages, the checkout greeting, and the `*` label marker
  - the injection payloads and `imgOnerrorSrc` `'x'`
  - the TC-003 privileged fields, the TC-005/006 descriptors and errors, the TC-012 dates and `validDob`, the TC-013 rejected and accepted lists (including the 256-character string), the TC-014 house numbers and invalid postcode, TC-015 age 10, TC-016 `'abc'`
  - lengths: `ofLength(password.length)` is 9, the same as the original `/^.{9}$/`
  - matchers: `textEndsWith('*')` builds the same `/\*\s*$/` as the original, and `urlEndsWith(<Page>.path)` matches the old URL regexes
- **Routes (decision 3):** every URL check uses `urlEndsWith(RegisterPage.path / LoginPage.path / AccountPage.path)`. No route literal is left in the specs.
- **One value per meaning (decisions 4 and 5):**
  - TC-013's accepted NL `1234AB` and TC-014's invalid `ABCDE` stay separate from the default address and from TC-013's values, as decided.
  - TC-010/011 reuse the default house number `nl.houseNumber` for the Antarctica form. Their CSV preconditions give the same default value, '42', so this is the same meaning.
- **Behaviour is identical to the originals:**
  - A script diff of all `test(...)` and `test.step(...)` titles, in order, shows no difference (83 UI steps, 17 API steps). The only source change is the AUTH-TC-012 title template, `${variant.value}` → `${variant.label}`, and both render the same string.
  - Variant keys and labels are unchanged: `<today-18y+1d>`, `<today-75y>`, `2030-01-01`, `<today-18y>`, `<today-75y+1d>`, the five TC-012 values, `US` to `AQ`. Allure history is kept.
  - Every assertion has the same matcher and the same meaning. In AUTH-TC-011 the 7 max-length messages are checked in `fieldLimits` order instead of CSV order. Each is still its own `toContainText`, and `utils/test-data.ts` enforces that `fieldLimits` and `usersApi.register.maxLength` have the same keys. That is equivalent, not weaker.
  - Dates are still computed after the `relativeDateWindow()` skip line (`adultDob()`, `resolveDob()`, `utcDateYearsAgo(underageYears)`).
- **Tags and priorities:** the tags of all 18 cases match the CSV in order. The specs now pass `caseMeta` (the originals didn't), and every priority equals the CSV: P1 for 001 to 003; P2 for 004 to 009; P3 for 010 to 014; P4 for 015 to 018.
- **Imports (section 4):** `test`/`expect` come from `fixtures/`. Data comes from `utils/test-data` and `utils/factories`, and no `test-data/*.json` is imported. No Allure imports.
- **Reliability rules:** no `waitForTimeout`, `test.only`, `test.fixme`, `test.fail`, `expect.soft`, raw locators, XPath, `process.env` or credentials. The only skips are the conditional `relativeDateWindow()` ones.

## 4. Coverage gaps

No case ID or variant is missing. All 18 Automated cases have their tests: 31 tests, including 4 variant cases and 1 step-group split.

These steps are written but don't run today, because a hard `expect` stops at an earlier product-bug failure. The human accepted them as known gaps on 2026-11-19, and nothing about them changed in this refactor:

| Case | Steps not reached | Stopped by |
|---|---|---|
| AUTH-TC-003 | steps 3-4 | B5 at step 2 |
| AUTH-TC-004 | step 4 | B6 at step 3 |
| AUTH-TC-012 (a) to (e) | steps 3-4 | B9 at step 2 |
| AUTH-TC-016 | steps 2-4 | B4 at step 1 |
| AUTH-TC-017 | steps 3-5 | B7 at step 2 |

## 5. Files ready to promote

A human moves these files over the originals; agents never write to `tests/ui/` or `tests/api/`:

- `tests/generated/signup.spec.ts` → `tests/ui/signup.spec.ts`
- `tests/generated/signup.api.spec.ts` → `tests/api/signup.api.spec.ts`

Both files must stay as they are: the 13 suspected product-bug failures (B1 to B9) are intended (conventions section 5, "Expected product bugs").

Follow-ups for the test-architect (no spec change needed):
- Add keyboard key names (`page.keyboard.press('Tab')`, `'Enter'`) to the exemption list in conventions section 5 (human decision Q1, 2026-12-02).
- After promotion, extend the `noLiteralTestData` guard's `files` in `eslint.config.mjs` to `tests/ui/` and `tests/api/` (ADR 015).

## 6. Human decisions on this review's questions (2026-12-02)

| # | Question | Human decision (word for word) | Effect on this review |
|---|---|---|---|
| Q1 | Keyboard key names `'Tab'`/`'Enter'` in `page.keyboard.press` (`signup.spec.ts:623, :629, :634`) aren't in the confirmed exemption list | **"(a) Exempt (Recommended)"**. Key names are the CSV action itself, not test data. | No finding. The test-architect adds key names to the exemption list in conventions section 5 in a later run. |
| Q2 | AUTH-TC-005 (a) hit the 30 s timeout once in run A, during a shared-demo latency spike; run B was clean | **"(b) Accept as environmental"**, treated like the host stall in the 2026-11-19 review | Finding 1 closed as environmental. The verdict changes from CHANGES REQUESTED to APPROVED, with no other changes. |

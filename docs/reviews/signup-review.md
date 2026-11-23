# Review: signup

- **Reviewed:** `tests/generated/signup.spec.ts` (26 UI tests), `tests/generated/signup.api.spec.ts` (5 API tests)
- **Against:** `docs/test-cases/csv/signup.csv` (AUTH-TC-001 to AUTH-TC-018), `docs/conventions.md`, ADR 004 to 009 (including the ADR 006 amendment of 2026-11-19), the human decisions of 2026-11-19
- **Round:** 2 (re-review after fix loop 1). Date 2026-11-19, runs between 04:04 and 04:20 UTC.

## 1. Verdict

**APPROVED**

All first-round findings are resolved, and no assertion was weakened. The new `status` filter is used only for readiness waits, as the ADR 006 amendment requires. I found no regressions. Typecheck, lint, listing and the repeated run with 3 workers all pass. There are no Blocker or Major findings.

## 2. Check results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **Pass** (exit 0) |
| `npx eslint tests/generated pages fixtures utils` | **Pass** (exit 0, no warnings) |
| `npx playwright test tests/generated --list` | **Pass**: 31 tests (26 `ui`, 5 `api`) + 2 setup |
| `npm run cases:md -- --check` | **Pass**: `signup.md` up to date (18 cases, 88 steps) |
| `--repeat-each=3`, config default of 3 workers (ADR 009), run A, 04:05 UTC | Not clean, cause outside the tests (see below) |
| `--repeat-each=3`, config default of 3 workers, run B, 04:15 UTC | **Pass**, 4.6 min. All 18 non-bug tests passed 3/3. All 13 bug tests failed 3/3 at their usual CSV step with the expected received value. No flaky results. |

**Run A (environment, not the tests).** In the second iteration, the three tests running on the three workers all hung for about 6 minutes and then ended at the same moment (04:12:10 UTC):

| Test | Configured timeout | Wall-clock time | Stuck at |
|---|---|---|---|
| AUTH-TC-002 | 90 s | 6.2 min | waiting for the `POST /users/login` response |
| AUTH-TC-005 (a) | 30 s | 6.1 min | the postcode lookup inside `fillForm` |
| AUTH-TC-005 (b) | 30 s | stalled with the others | "timeout while setting up `page`", before any test code ran |

The timeouts didn't fire for minutes, the stalls hit three unrelated wait points at the same time, and one test hung before any of its code ran. That points to the host's processes being paused or its network dropping, not to the tests. The traces are intact. Every other result in run A was as expected, and both tests passed in that run's other two iterations. Run B, on the same code and config, was clean, and so was the engineer's final run.

**Expected product-bug failures (run B, each 3/3), with real assertions using the CSV values:**

| Bug | Test | Failing CSV step | Received |
|---|---|---|---|
| B1 | AUTH-TC-005 (b) | 2 | 201 |
| B2 | AUTH-TC-006 (a) | 2 | 422 |
| B3 | AUTH-TC-008 (step 4) | 4 | 201 |
| B4 | AUTH-TC-016 | 1 | 0 |
| B5 | AUTH-TC-003 | 2 | 403 |
| B6 | AUTH-TC-004 | 3 | 201 |
| B7 | AUTH-TC-017 | 2 | accessible name "" |
| B8 | AUTH-TC-018 | 1 | URL stays `/auth/register` |
| B9 | AUTH-TC-012 (a) to (e) | 2 | `dob-error` not shown on blur |

## 3. Findings (round 2)

Severity counts: **Blocker 0 · Major 0 · Minor 0 · Nit 1**

| # | Severity | Case | File:Line | Issue | Suggested fix |
|---|---|---|---|---|---|
| 1 | Nit | (framework, not a spec) | `utils/network.ts:27` | `const API_ORIGIN =new URL(...)` is missing a space after `=`; it was added in the status-filter change. This is cosmetic and is in a test-architect file, not in the reviewed specs. | test-architect: fix the formatting the next time it touches the file. |

### Checked in round 2 and found correct

- **Status filter (ADR 006 amendment):**
  - `{ status: 200 }` is used only for the readiness wait on `GET /users/me` before the `nav-menu` assertion, in AUTH-TC-001 step 14 (`signup.spec.ts:110`) and AUTH-TC-002 step 8 (`:184`). Each wait is created before the Login click and awaited before the `nav-menu` assertion.
  - The Expected-Result call `POST /users/login` is still asserted without a filter (`:111-112`, `:185-186`).
  - AUTH-TC-002 step 6 (the 401 attempt) has no profile wait.
  - Each wait has a one-line comment saying it is a readiness wait.
- **AUTH-TC-009 waits:** `GET /users/me` before step 1 (`:313`) and `GET /carts/{id}` before step 2 (`:323`) are readiness waits without a filter. That's fine: the token is set before the first load, so an unexpected status would surface right away at the `nav-menu` assertion, with the real value.
- **`test.slow()`:** on AUTH-TC-001 and AUTH-TC-002 (each with a reason), in addition to AUTH-TC-009. No assertions changed.
- **Regressions:** apart from the round-1 fixes, every assertion is identical to round 1. A script confirmed every CSV action text is still used verbatim as a `test.step`; the only extra steps are labelled `Precondition: …`. Titles, tags, variant keys and labels are unchanged and match the CSV and ADR 008. There are still no `waitForTimeout`, `test.only`, `test.fixme`, `test.fail`, `expect.soft`, raw locators in specs, `process.env` or credentials. The only skips are the conditional `relativeDateWindow()` ones.
- **CSV:** the only content change is the AUTH-TC-008 step 4 example email ("with only the '@' removed (for example qa+20261119081500123example.com)"), which the human approved. All 18 cases are `Automated`, all rows have 13 columns, and the `[Automation]` blocks are unchanged and still match the run results.
- **Worker cap:** `playwright.config.ts` has `workers: env.isCI ? 1 : 3` (ADR 009). My runs used it with no `--workers` override.

## 4. History: round 1 (CHANGES REQUESTED) and how each finding was resolved

| # | Severity | Case | Round-1 issue | Resolution | Status |
|---|---|---|---|---|---|
| 1 | Major | AUTH-TC-002 | Failed 2 of 6: a 30 s test timeout, and step 8 `nav-menu` not found within 5 s | `test.slow()` with a reason. Step 8 waits for `GET /users/me` with `{ status: 200 }` (new framework filter) before the `nav-menu` assertion. Login status is still asserted unfiltered. | Resolved |
| 2 | Major | AUTH-TC-001 | Failed 1 of 6: 30 s test timeout; the step 14 `nav-menu` assertion had the same exposure | `test.slow()` with a reason, plus the same readiness wait in step 14 | Resolved |
| 3 | Major | AUTH-TC-009 | Failed 1 of 6: step 1 `nav-menu` not found within 5 s | Readiness waits for `GET /users/me` (step 1) and `GET /carts/{id}` (step 2, same root cause) | Resolved |
| 4 | Minor | AUTH-TC-017 | Step 5 `toHaveText(/\*$/)` isn't whitespace-normalised | Now `toHaveText(/\*\s*$/)` (`signup.spec.ts:672`) | Resolved (still not reached, because of B7) |
| 5 | Nit | AUTH-TC-012, 013, 016, 017 | `goto()` outside a step | Now inside `Precondition:` steps | Resolved |
| 6 | Nit | AUTH-TC-004 | A spread that did nothing | Removed (`signup.api.spec.ts:77`) | Resolved |
| - | Note | AUTH-TC-008 | CSV example email didn't follow its own rule | test-analyst fixed the CSV, human approved | Resolved |
| - | Question 1 | AUTH-TC-003, 004, 012 | Steps that don't run after a product-bug failure | Human answer, word for word: "(a) Accept as known gap (Recommended)" | Closed, recorded below |

Root cause of the round-1 flakiness, as the engineer and test-architect found it: after a UI login, the first `GET /users/me` returns 401, and the user menu renders only from a later 200. The parallel load from 6 workers made this worse; ADR 009 now caps local runs at 3 workers.

## 5. Coverage gaps

No case ID or variant is missing. These steps are written but don't run today, because a hard `expect` stops at an earlier product-bug failure. **The human has accepted all of them as known gaps; none is split** (decision 6 for AUTH-TC-016/017, and the round-1 question 1 answer for the rest):

| Case | Steps not reached | Stopped by |
|---|---|---|
| AUTH-TC-003 | steps 3-4 | B5 at step 2 |
| AUTH-TC-004 | step 4 | B6 at step 3 |
| AUTH-TC-012 (a) to (e) | steps 3-4 | B9 at step 2 |
| AUTH-TC-016 | steps 2-4 | B4 at step 1 |
| AUTH-TC-017 | steps 3-5 | B7 at step 2 |

These steps will run on their own once the bugs are fixed. Their assertions were reviewed and match the CSV.

## 6. Files ready to promote

A human moves these files; agents never write to `tests/ui/` or `tests/api/`.

- `tests/generated/signup.spec.ts` → `tests/ui/signup.spec.ts`
- `tests/generated/signup.api.spec.ts` → `tests/api/signup.api.spec.ts`

Both files must stay as they are: the 13 suspected product-bug failures above are intended (conventions section 5, "Expected product bugs").

# ADR 011: After-run locator triage

- **Status:** Accepted (extends decision 11 of ADR 010: the after-run reporter now runs two tools)
- **Date:** 2026-11-24

## Context

The human asked on 2026-11-24: "Not a run time healer but after run an agent should identify if there are locator issues and an agent must fix it". Their decisions:
- Fixer: "test-automation-engineer (Recommended)", in a 'heal' mode. No new agent.
- Trigger: "Script reports, you say 'heal' (Recommended)". A script reports after every local run, and agents start only when the human says 'heal'.
- The human has said that reporting is already heavy, so this must stay small.

Real Playwright 1.65 error text, checked on 2026-11-24 with a throwaway probe spec and the signup run:

| Situation | `statusDetails.message` (Allure result) |
|---|---|
| Action, element missing | `TimeoutError: locator.click: Timeout …` (or `Test timeout of …` then `Error: locator.fill: Test timeout …`), call log `- waiting for <locator>`, **no** `locator resolved to <…>` line |
| Action or `expect`, several elements | `strict mode violation: <locator> resolved to N elements` |
| Action, element hidden | `locator resolved to <…>`, then `- element is not visible` |
| Action, element disabled / read-only / missing option / re-rendered | `locator resolved to <…>`, then `element is not enabled` / `not editable` / `did not find some options` / `element was detached from the DOM, retrying` |
| `expect(locator)` that finds nothing | `Error: element(s) not found` (toHaveText, toBeVisible, …) or `Received: 0` (toHaveCount) |

The last row is identical for a renamed `data-test` and for an element the product fails to show. Signup B9 (`dob-error` not shown on blur, AUTH-TC-012 (a) to (e)) produces exactly this text.

## Decision

1. **Detection is a script, not an agent:** `tools/locator-triage.mjs`.
2. **What it reads:** `allure/results/*-result.json` from the last run.
   - These files are already masked (ADR 010, decision 8), so no secret reaches the output.
   - They stay on disk until the next run, so the script can also run by hand.
   - With retries, only the last attempt of each test counts.
   - A separate reporter with Playwright's own data was rejected: it would need its own masking and its own file to support the by-hand run.
3. **When a failure is a candidate:** only when Playwright was acting on a locator (`locator.<method>:`), or on any strict mode violation. It is one of:
   - not found (0 elements)
   - more than one element (strict mode, in an action or an `expect`)
   - found but not visible
4. **Never a candidate**, preferring false negatives as the human asked:
   - every other failed `expect`, including `element(s) not found` and `toHaveCount` 0. An `expect` checks that something appears, so a missing element there is usually the product (B9).
   - actions on found elements that are disabled, read-only or re-rendering
   - value, status and URL mismatches
5. **What it records** for each candidate:
   - case ID and variant key, title and project
   - locator, kind and action
   - spec `file:line`, and the page-object call site from the stack
   - where `pages/` defines the locator (best effort, see below)
   - the error's first line
   - the trace (`npx playwright show-trace allure/results/<uuid>-attachment.zip`) and the masked ARIA snapshot (`error-context`)
6. **Finding the definition (best effort):** the script searches `pages/**/*.ts` for:
   1. the whole locator chain
   2. then shorter tails of it
   3. then template literals: `` getByTestId(`${name}-error`) `` matches `getByTestId('dob-error')`.

   It lists up to 3 hits. `getByTestId('email')` gives both `login-page.ts` and `register-page.ts`.
7. **Output:**
   - `allure/triage/locators.md`, overwritten on every run and deleted when there are no results. It is git-ignored, like all of `allure/`.
   - One terminal line after the `Allure:` line: `Locators: N suspected broken (ID, ID …), see allure/triage/locators.md`, or `Locators: none suspected, …`.
8. **Hook:** `utils/allure-run-reporter.ts` runs the Allure tool and then this tool, one after the other, in `onExit`.
   - It runs in the same cases as decision 11 of ADR 010: local only, not with `--list`, not with `--reporter=…`.
   - It never changes the exit code or the test results. Any error becomes one `Locators: triage failed (…)` line.
   - By hand: `npm run triage:locators`.

9. **Follow-up decisions by the human, 2026-11-24** (word for word):
   - Who fixes an outdated locator in `pages/`: "(a) Keep the split (Recommended)". In heal mode the engineer confirms the new locator in the live page and reports "this needs a framework change". test-architect changes `pages/`, then the engineer reruns. A raw locator in a spec stays the engineer's to fix.
   - Stale locators inside an `expect()`: "(a) Keep it (Recommended)". They are not flagged (decision 4), and there is no extra "possible" list.
   - Actions on a found but hidden element: "(a) Keep them (Recommended)". They stay flagged as "found but not visible" (decision 3).

## Consequences

- **A stale locator used only inside an `expect` is not flagged.** That test still fails and goes through the normal "tests are failing" route.
- An environment problem can produce false positives. If the site doesn't load, several tests fail at their first action with "not found". The Markdown header says so.
- An action on a hidden element is flagged. That can also be a test bug (a menu that was never opened) or a product bug. The engineer decides in the live page.
- A locator built at runtime by something other than a template literal, or written raw in a spec, shows "not found in `pages/`".
- The patterns depend on Playwright's error wording (`locator.<method>:`, `waiting for`, `locator resolved to <`, `strict mode violation`, `element is not visible`). Re-check them with a throwaway spec when upgrading Playwright.
- The trace and snapshot paths are valid until the next run clears `allure/results/`.
- The triage adds well under a second to a run (measured on the 33-result signup run).

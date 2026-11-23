# ADR 010: Allure reporting

- **Status:** Accepted (amends decision 6 of ADR 001: reporters; amends decision 3 of ADR 004: how the token refresh logs in)
- **Date:** 2026-11-20 (amended 2026-11-23: decision 11, per-run full-report archive and dashboard; decision 4, lock retry; decision 12, all output under `allure/`; decision 13, on-demand folder report removed)

## Context

The human decided on 2026-11-20:
1. Use **Allure 3**: the npm `allure` CLI (no Java) plus the `allure-playwright` reporter, pinned to exact versions.
2. **Replace** the Playwright `html` reporter. Failure artefacts must stay reachable, both in Allure and in `test-results/` for `npx playwright show-trace`.
3. Metadata is **automatic plus spec annotations**. The automatic part (case ID, tags, project) needs no spec changes. The annotation part must stay traceable to the CSV, so that CSV row, `test()` title and review findings stay linked. Specs keep importing `test` and `expect` from `fixtures/` only.

Findings that shaped the design, all checked with allure-playwright 3.15.0 and Playwright 1.65.0:
- With `detail: true`, a `fill` step title contains the typed value (`Fill "<value>"`). The `setup` project types the `.env` email and password into the login form.
- A test's trace records the request bodies of **every** Playwright request context created during the test, including one created inside a fixture. `freshStorageState()` refreshed an expiring demo token with `request.newContext()` and `POST /users/login`, so the `.env` password could reach the trace of a failing role-based test. That trace was already kept in `test-results/`, and Allure would now copy it.
- allure-playwright never clears its results folder. `playwright test --list` also writes a "skipped" result for every listed test.
- Allure 3 appends a history entry on every `generate`. Without `--clean` on Windows, regenerating over an existing report warned once and failed once with `EPERM`.
- The default Allure `testCaseId` (and so the history) includes the folder relative to `testDir`, so promoting a test from `tests/generated/` would reset its history.

Amendment, 2026-11-23. The human asked: "I want to run commands as normal and then a generated .html file will be generated." Their decisions, word for word:
- what to generate every run, "Dashboard only"; where, "Local only (Recommended)"; history, "A. Separate history (Recommended)"
- then "i want it to keep the last 10 runs", layout "Latest + archive (Recommended)". This first archived the dashboards in `allure-dashboard/runs/`.
- then the correction: "i think we got it wrong. i dont want the dashboards to persist for the past 10 runs. i want the testresults with drilldowns of each test case to stack up for the past 10 runs." Answers: format "Single HTML file (Recommended)" (one self-contained full report per run), dashboard "Keep latest only", and "Yes, launch it".
- then, on 2026-11-23, the answer to the two follow-up questions: "1a, 2a, update CLAUDE.md".
  - 1a: `npm run report` stays as it is (folder report plus server), now with lock retries.
  - 2a: the archived reports may keep traces for the last 10 runs. They stay local and are not shared.
  - 1a was reversed later that day, see decision 13.
- then, on 2026-11-23: "is it possible to re-structure the allure-<folders>, and put inside 'allure' folders?" Answers: layout "Short names (Recommended)", and "Yes, launch it". See decision 12. Paths in this ADR use the new layout, except where they describe what happened before the move.

The folder report (`npm run report`) stays on demand. Checked with allure 3.33.0 and Playwright 1.65.0:
- The awesome plugin with `singleFile: true` writes the full report as one file that opens from disk: every test, step, error and attachment (trace, video, screenshot, error-context).
  - Measured sizes: 1.5 MB for 1-2 API tests; 5.4 MB for 2 failing UI tests plus setup; 36 MB for the 28-test signup run with 10 failures, of which 24 MB are attachments, mostly traces.
  - The dashboard plugin's single file is ~2.5 MB. Neither option has a CLI flag, only the config file.
- One `allure generate` with both plugins writes `awesome/` and `dashboard/` subfolders in 1.9-2.5 s, with one history entry.
- Playwright runs `globalTeardown` inside the task runner, **before** the reporters' `onEnd`. Then it calls every reporter's `onEnd`, then every `onExit`, one after the other in config order. An error thrown by a reporter marks the run as failed.
- With exactly one plugin, Allure moves its output to the top of the output folder ("flatten").
  - That rename (`allure-report/awesome/data` -> `allure-report/data`) failed intermittently with `EPERM` for `npm run report`: 4 logged failures in `~/.allure/logs`, the latest at 2026-11-23T02:16Z. Manual retries succeeded, which fits an antivirus scan of freshly written attachments.
  - With two plugins there is no flatten.
  - The failed rename happens before Allure appends to the history file, so a retry never counts a run twice.
- The CLI prints only "Check logs for more details: <file>" for such errors. An error in `--clean` (for example `EBUSY` on a locked file) is printed directly.
- The dashboard HTML embeds only aggregates: status counts, durations, the epic > feature tree and environment names. The archived full report embeds everything the folder report shows.

## Decision

1. **Packages, pinned:** `allure` 3.33.0, `allure-playwright` 3.15.0, `allure-js-commons` 3.15.0. The last one is the version allure-playwright depends on, used for types only.
2. **Reporters:** `list` plus `allure-playwright`, written to `allure/results/`. The `html` reporter and the `report` script that served it are gone. With `--list`, only `list` runs.
3. **One run, one report:** the config's `globalSetup` (`utils/allure-reporting.ts`) clears `allure/results/` before each run. `--list` doesn't run it.
4. **Report generation** (superseded by decision 13) reads `allurerc.mjs`:
   - output `allure/report/`
   - history in `allure/history/history.jsonl`, limited to 20 entries
   - tree grouped by `parentSuite > suite > subSuite`
   - technical labels hidden
   - Scripts: `report:generate` (`node tools/allure-reports.mjs full`: `allure generate` with `allurerc.mjs` and `--clean`, up to 2 retries after 1 s and 3 s on `EPERM`/`EBUSY`/`EACCES`), `report:open`, and `report` (both). No staging folder is needed here: nothing else lives in `allure/report/`. The human decided on 2026-11-23 ("1a") to keep these scripts as they are next to the per-run archive.
   - History persists between local runs and is git-ignored. Delete the folder to reset it.
5. **Derived labels** come from a lifecycle listener in `utils/allure-reporting.ts`, with no spec changes:
   - `caseId` and `subSuite` = case ID from the title
   - `epic` = module code
   - `suite` and `feature` = spec filename without its suffix, which is the CSV name
   - allure-playwright itself adds `parentSuite` = project and `tag` = tags.
   - `testCaseId` is recomputed from project + filename + title (no folder), so history survives promotion.
6. **Spec annotations:** one helper, `caseMeta({ priority })` in `utils/allure.ts`. It returns plain Playwright annotations (`allure.label.priority`, `allure.label.severity`) for the test's details object.
   - The value is the CSV Priority, verbatim. Severity is mapped from it: P1 critical, P2 normal, P3 minor, P4 trivial.
   - Specs never import allure packages. ESLint enforces this.
   - Static annotations were chosen over runtime `allure.*` calls because they are visible at discovery, need no `await`, and keep specs free of reporter APIs.
7. **Epic, feature and story are not annotations.** Epic and feature are derived (decision 5), so they can't drift from the ID or the filename. The CSV has no column for story, so story is not used.
8. **Masking:** the same listener masks, in every result file and every text attachment:
   - the values of secret-named environment variables (`PASSWORD`, `PASSWD`, `SECRET`, `TOKEN`, `API_KEY`, `PRIVATE_KEY`, `CREDENTIAL`; at least 6 characters)
   - every `*_EMAIL` value
   - JWTs

   This covers the `setup` project's `Fill` steps, error messages, stdout, stderr and error-context.

   The `setup` project stays in the report, because a setup failure explains why every `ui` test was skipped. It still records no trace, video or screenshot.
9. **No `.env` password in traces:** `freshStorageState()` refreshes the token with Node's `fetch`, which Playwright doesn't trace, instead of a Playwright request context. A login-feature test that must type a `.env` password turns its trace off (conventions section 9).
10. `detail: true` stays on: every Playwright action is a step inside the `test.step` it belongs to.
11. **Per-run report archive and dashboard (local only).** After every local `playwright test` run, `utils/allure-run-reporter.ts` runs `node tools/allure-reports.mjs run`. It writes:
    - `allure/runs/<YYYY-MM-DD_HHmmss>.html`: the full report of that run, the same view as `allure/report/` (tree, steps, errors, attachments), as one self-contained file.
      - The timestamp is local time, with `-2`, `-3`, … if that second is already taken.
      - The newest 10 are kept.
    - `allure/dashboard/index.html`: the dashboard of the latest run only. It is not archived.

    How it works:
    - The reporter is listed **after** allure-playwright and works in `onExit`, so everything has been written by then. `globalTeardown` would run too early.
    - `playwright.config.ts` leaves it out with `--list` and when `CI` is set. CI keeps only `allure/results/`. A `--reporter=…` flag on the command line replaces the config reporters, so nothing is generated then.
    - One `allure generate` with `allurerc.runs.mjs` writes into `allure/runs/.staging/`, with `--clean`.
      - The config is `allurerc.mjs` plus awesome `singleFile: true` plus the dashboard plugin.
      - Only the staging folder is wiped, so the archive survives every generation.
      - Two plugins means no flatten rename.
    - On success the tool:
      1. copies `awesome/index.html` to `allure/runs/<timestamp>.html` (a new file, which no lock can block)
      2. replaces `allure/dashboard/index.html`, with one retry on a lock
      3. deletes the oldest archived reports beyond 10, matching only its own naming pattern (`YYYY-MM-DD_HHmmss[-n].html`)
      4. removes the staging folder
    - On a failed generation: no archive entry, no archive file deleted, no history entry. The previous dashboard is removed, so it is not mistaken for this run. That is not possible if the file itself is locked; the message then says so.
    - On `EPERM`/`EBUSY`/`EACCES` (from the CLI output or the Allure log file it names), the generation is retried up to 2 times, after 1 s and 3 s.
    - History: `allure/history/dashboard-history.jsonl` (name kept from the first decision), one entry per generation, the last 20.
      - It feeds the dashboard trend, plus the trend and per-test history of every archived report.
      - The folder report's `history.jsonl` is not read or changed by this, and vice versa, so neither file counts a run twice.
    - Never affects the run: the tool prints one line (`Allure: …`). The reporter catches everything else and prints it as one line. The exit code and test results are unchanged.
    - `npm run report:run` runs the same step by hand: it archives **and** updates the dashboard. Its main use is to recover after a failed automatic generation, and that run has no archive entry yet.
    - Dashboards are no longer archived. Files left in `allure-dashboard/runs/` by the short-lived dashboard archive are not touched; delete them by hand.
12. **All Allure output under `allure/`** (2026-11-23):

    | Before | Now |
    |---|---|
    | `allure-results/` | `allure/results/` |
    | `allure-report/` | `allure/report/` |
    | `allure-runs/` (staging `allure-runs/.staging/`) | `allure/runs/` (staging `allure/runs/.staging/`) |
    | `allure-dashboard/` | `allure/dashboard/` |
    | `allure-history/` | `allure/history/` |

    - The history files keep their names (`history.jsonl`, `dashboard-history.jsonl`). They and the archived reports were moved, so the trends and the archive carry on.
    - The other old folders were left in place for the human to delete. Nothing writes there anymore.
    - `.gitignore`, the ESLint ignores, tsconfig `exclude` and the VS Code excludes list `allure/`. They also keep the old `allure-*` entries, marked "remove once deleted", so the old folders stay ignored until then.
13. **No on-demand folder report** (2026-11-23). The human, word for word: "i will not do "npm run report" anymore. Instead i'll just try to access the generate report with drilldowns per test case", then "Yes, launch test-architect".
    - Removed: the `report`, `report:generate` and `report:open` scripts, the `full` mode of `tools/allure-reports.mjs`, `allure/report/` and `allure/history/history.jsonl`. This replaces decision 4 and the "1a" answer.
    - One config: `allurerc.runs.mjs` became `allurerc.mjs`, with the hidden labels and grouping of decision 4 folded in. Decision 11 is otherwise unchanged, including `dashboard-history.jsonl` (name kept so the trend continues) and the lock retries.
    - Existing `allure/report/` and `allure/history/history.jsonl` were left for the human to delete. `allure/` stays ignored everywhere.
    - The consequences about the folder report's separate trend and about generating it before the next run no longer apply.

## Consequences

- Specs need `annotation: caseMeta({ priority })` on every case-ID test (conventions section 9). Without it, the test shows no priority, and Allure's default severity `normal`.
- Generate the report before starting another run, because the next run clears `allure/results/`. Separate `--project` runs don't merge.
- Generating twice from the same results counts the run twice in the trend.
- `npx playwright show-report` has nothing to show anymore. The `playwright-report/` ignore entries stay in `.gitignore`, ESLint and tsconfig, because an ad-hoc `--reporter=html` still writes there.
- Masking uses value matching. A secret shorter than 6 characters, or one transformed in a way other than JSON escaping or URL encoding, is not caught. Binary attachments are not masked at all. That is why decision 9 and the setup project's artefact settings matter.
- Accepted by the human on 2026-11-23 ("1a, 2a, update CLAUDE.md"; 2a = accept, local only, don't share the files): the trace of a failing role-based test can contain the demo account's email and a short-lived JWT, from the app's own traffic (`GET /users/me`, `Authorization` header). This was already the case in `test-results/`. Verified on 2026-11-20: 0 password hits in `allure-results/`, `allure-report/` and `allure-history/`; 1 customer-email hit, inside AUTH-TC-018's trace. Since decision 11 this also applies to the archived reports in `allure/runs/`, which keep these traces for the last 10 runs.
- `npm audit` now reports 14 moderate advisories instead of 9. The 5 new ones are in the Allure CLI's dev-only dependency tree (`glob`, `minimatch` via `@allurereport/*`), and the only fix offered is a breaking downgrade. Accepted for the same reason as in ADR 001.
- Decision 11 adds about 2-3 s to the end of every local run (measured 1.9-3.0 s for 1-4 tests; 1.9 s of generation for the 28-test signup results). It runs after the `list` summary, so test output is never delayed or hidden.
- **Disk:** every archived report embeds all attachments of its run, from 1.5 MB (a few API tests) to 36 MB (the 28-test signup run with 10 failing UI tests). Ten full signup runs take about 360 MB, more with more failing UI tests. Delete `allure/runs/` to reclaim it.
- **Sensitivity:** the archived reports embed the traces. As accepted above, a failing role-based test's trace can contain the demo customer email and a short-lived JWT.
  - Those traces are now kept for the last 10 runs, not only until the next run. The human accepted this on 2026-11-23 ("2a"): local only, don't share the files.
  - `allure/runs/` is git-ignored. Don't share or attach archived reports outside the team.
  - Text data (step titles, errors, text attachments) is masked as before. Checked: masked markers present, 0 JWTs in the embedded text data.
- Each archived report and the dashboard show one run, whatever its scope. Their trend mixes small and full runs.
- Running `npm run report:run` after a successful automatic generation archives the same run twice, and adds a second per-run history entry.
- The per-run trend (`dashboard-history.jsonl`, every local run) and the folder report's trend (`history.jsonl`, only manual `report:generate` runs) are different on purpose.
- If the staging folder stays locked through both retries, that run has no archived report and no dashboard. If only `allure/dashboard/index.html` is locked, the report is still archived but the dashboard stays at the earlier run. The one-line message says which case happened.
- The archive is sorted by the local time in the filename. During the hour the clocks go back, the newest and oldest can be mixed up once.
- Files in `allure/runs/` that don't match the naming pattern are never deleted, and don't count towards the 10.
- The listener relies on allure-playwright's `fullName` format (`<file> › <titles>`) and on the `parentSuite` label being set before the test stops. Re-check both when upgrading allure-playwright.

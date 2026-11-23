# ADR 009: Cap local runs at 3 workers

- **Status:** Accepted (amends decision 6 of ADR 001 for local runs)
- **Date:** 2026-11-19

## Context

ADR 001 left the local worker count at Playwright's default (half the CPU cores, 6 on the engineer's machine) and set 1 in CI. During signup review fix loop 1, `--repeat-each=3` on both signup specs with 6 workers produced about 21 errors per run:
- test timeouts
- "Tearing down 'context' exceeded the test timeout"
- truncated trace zips

The errors hit unrelated tests too, including client-side-only ones, and runs took 7 to 8 minutes instead of about 4.5. No step assertion failed. With `--workers=3`, the same code ran clean in 3.7 minutes: 18 of 18 non-bug tests passed, and 13 of 13 bug tests failed at their usual step. Disk space and stray processes were ruled out. The suspect is saving traces and videos during teardown, combined with the load on the shared demo.

## Decision

- `workers: env.isCI ? 1 : 3` in `playwright.config.ts`. The human chose "Cap at 3 in config" on 2026-11-19.
- Every local run uses it, including the engineer's flakiness check and the reviewer's runs. Don't pass a higher `--workers`.
- **CI keeps 1.** It is already within the cap. ADR 001 chose it for predictable runs on unknown CI hardware, and it keeps the load on the public demo low. Raising CI is a separate decision.

## Consequences

- Local suites run at most 3 tests in parallel. With the current suite this is faster than 6, because there are no teardown stalls.
- `--workers=N` on the command line still overrides the config. Use it only to go lower, for example `--workers=1` when debugging.
- If teardown timeouts come back at 3, look at the failure artefacts (trace and video) before lowering the cap further.

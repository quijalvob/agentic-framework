# ADR 003: Separate `csv/` and `md/` subfolders for test cases

- **Status:** Accepted (amends the file locations in ADR 002)
- **Date:** 2026-11-19

## Context

ADR 002 put each generated `<feature>.md` next to its `<feature>.csv` in `docs/test-cases/`, so sources and generated views shared one folder. The human decided to split them by file type.

## Decision

1. Layout:
   ```
   docs/test-cases/
   ├── csv/<feature>.csv   source of truth (test-analyst writes it; test-automation-engineer updates Automation Status)
   └── md/<feature>.md     generated view (tools/csv-to-md.mjs)
   ```
2. `tools/csv-to-md.mjs` maps `csv/<name>.csv` to `md/<name>.md` and creates `md/` when needed. A bare feature name resolves to `csv/<feature>.csv`; no argument means every `csv/*.csv`; `--check` compares `md/` against `csv/`.
3. A CSV path argument must point directly inside `docs/test-cases/csv/` (absolute, repo-relative or Git Bash `/c/...`; drive-letter and path casing are ignored on Windows). Anything else, including subfolders of `csv/`, is a usage error with exit code 2 and nothing is written. Guessing an output location for a stray CSV would scatter generated files.
4. The banner names the source as `docs/test-cases/csv/<feature>.csv`. Everything else from ADR 002 (layout, determinism, validation, exit codes) is unchanged.

## Consequences

- The hook that runs the generator must match `docs/test-cases/csv/*.csv` only; a CSV written elsewhere would otherwise get exit 2.
- Existing files moved: `signup.csv` to `csv/` (byte-identical), `signup.md` regenerated into `md/`.
- `docs/test-cases/.gitkeep` stays, so the folder exists before the first feature.

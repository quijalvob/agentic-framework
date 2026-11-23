# ADR 002: Generated Markdown view of test-case CSVs

- **Status:** Accepted (file locations amended by [ADR 003](003-test-case-csv-md-subfolders.md))
- **Date:** 2026-11-19

> **Note (2026-11-19):** the human decided to split CSV and Markdown into `docs/test-cases/csv/` and `docs/test-cases/md/` subfolders. Paths below are updated to that layout; everything else in this ADR still applies. See ADR 003.

## Context

Test cases live in `docs/test-cases/csv/<feature>.csv`, one row per step, with case-level fields repeated on every row. That format imports cleanly into Jira/Azure DevOps but is hard for humans to review in an editor or on GitHub (a single feature is ~90 long rows). The test-automation-engineer later updates the Automation Status column, so any second, hand-maintained copy would drift.

## Decision

1. The CSV stays the single source of truth. `docs/test-cases/md/<feature>.md` is generated from it by `tools/csv-to-md.mjs` and is never edited by hand.
2. Layout: title and "generated" banner, summary counts (by Priority, layer `@ui`/`@api`, Automation Status, tag), an overview table linking to each case, then one `## <ID>: <Title>` section per case in CSV order with a steps table. Notes are shown once when identical on every row, otherwise as a per-step column.
3. The script is plain Node ESM with no dependencies (its own RFC 4180 parser; tolerates CRLF and a UTF-8 BOM). Output is deterministic (LF, no timestamps) and the file is only rewritten when its content changes, so regenerating an unchanged CSV produces no diff.
4. A malformed CSV (wrong header, wrong column count, broken quoting) fails with file and line on stderr and a non-zero exit; nothing is written.
5. Cell text is escaped for GFM (`|`, `<`, `*`, `[`, `` ` ``, `$`, `~`, boundary `_`, entity-like `&`), and line breaks inside cells become `<br>`, so tables never break and test data such as `<script>` shows literally. Case anchors are explicit (`<a id="<lower-case id>">` in the heading) so links behave the same on GitHub and in VS Code.
6. Regeneration runs from a Claude Code hook on CSV writes (owned by the orchestrator) and manually via `npm run cases:md`. `--check` supports a future CI staleness gate.
7. ESLint now applies a small core rule set (`no-undef`, `no-unused-vars`, `prefer-const`, `no-var`, `eqeqeq`) to `tools/**/*.mjs`, which was previously linted with no rules.

## Consequences

- Reviewers read the `.md`; tooling and agents keep working on the CSV only.
- The CSV and its `.md` must be committed together. If someone edits the CSV outside Claude Code, they must run `npm run cases:md` (or CI can run `npm run cases:md -- --check`).
- If case-level fields differ between rows of the same case, the view shows all values joined with " / " and the script prints a warning, which makes CSV inconsistencies visible instead of hiding them.
- Orphaned `.md` files (CSV deleted or renamed) are not removed automatically.

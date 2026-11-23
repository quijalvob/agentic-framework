#!/usr/bin/env node
// Generates docs/test-cases/md/<feature>.md (a read-only, human-friendly view) from
// docs/test-cases/csv/<feature>.csv (the source of truth). See docs/conventions.md, section 1a,
// docs/adr/002-generated-test-case-markdown.md and docs/adr/003-test-case-csv-md-subfolders.md.
//
// Usage:
//   node tools/csv-to-md.mjs                      regenerate every docs/test-cases/csv/*.csv
//   node tools/csv-to-md.mjs signup               one feature by name (or "signup.csv")
//   node tools/csv-to-md.mjs C:\path\to\x.csv     one CSV by path (absolute, or relative to the repo root);
//                                                 it must be directly inside docs/test-cases/csv/
//   node tools/csv-to-md.mjs --check [targets…]   write nothing; exit 1 if any .md is missing or stale
//
// Exit codes: 0 success, 1 malformed/unreadable CSV or stale .md (--check),
//             2 usage error (including a CSV path outside docs/test-cases/csv/).
// No dependencies. Output is deterministic (LF line endings, no timestamps).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CASES_DIR = path.join(REPO_ROOT, 'docs', 'test-cases');
const CSV_DIR = path.join(CASES_DIR, 'csv');
const MD_DIR = path.join(CASES_DIR, 'md');

const COLUMNS = [
  'Test Case ID',
  'Title',
  'Module/Feature',
  'Priority',
  'Type',
  'Preconditions',
  'Step #',
  'Action',
  'Test Data',
  'Expected Result',
  'Tags',
  'Automation Status',
  'Notes',
];

// Display order for the counts. Unknown values follow, sorted alphabetically.
const PRIORITY_ORDER = ['P1', 'P2', 'P3', 'P4'];
const LAYER_ORDER = ['UI', 'API', 'UI + API', '(none)'];
const STATUS_ORDER = ['Automated', 'Candidate', 'Manual'];
const TAG_ORDER = ['@smoke', '@regression', '@ui', '@api', '@e2e', '@negative', '@boundary', '@security'];

// Fields that describe the whole case and are repeated on every step row.
const CASE_FIELDS = ['Title', 'Module/Feature', 'Priority', 'Type', 'Preconditions', 'Automation Status'];

class CsvError extends Error {
  /**
   * @param {string} file
   * @param {number | null} line
   * @param {string} message
   */
  constructor(file, line, message) {
    super(`${displayPath(file)}${line ? `:${line}` : ''}: ${message}`);
    this.name = 'CsvError';
  }
}

class UsageError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

/** @param {string} file */
function displayPath(file) {
  const rel = path.relative(REPO_ROOT, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel.split(path.sep).join('/') : file;
}

// ---------------------------------------------------------------------------
// CSV parsing (RFC 4180, tolerant of CRLF/LF and a UTF-8 BOM)
// ---------------------------------------------------------------------------

/**
 * @param {string} text
 * @param {string} file
 * @returns {{ line: number, fields: string[] }[]}
 */
function parseCsv(text, file) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  /** @type {{ line: number, fields: string[] }[]} */
  const records = [];
  /** @type {string[]} */
  let fields = [];
  let field = '';
  let inQuotes = false;
  let afterClosingQuote = false;
  let line = 1;
  let recordLine = 1;
  let i = 0;

  const endField = () => {
    fields.push(field);
    field = '';
    afterClosingQuote = false;
  };

  while (i < text.length) {
    const c = text[i];

    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          afterClosingQuote = true;
          i += 1;
        }
        continue;
      }
      if (c === '\n' || (c === '\r' && text[i + 1] !== '\n')) line += 1;
      field += c;
      i += 1;
      continue;
    }

    if (c === ',') {
      endField();
      i += 1;
      continue;
    }

    if (c === '\r' || c === '\n') {
      endField();
      records.push({ line: recordLine, fields });
      fields = [];
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
      line += 1;
      recordLine = line;
      continue;
    }

    if (afterClosingQuote) {
      throw new CsvError(
        file,
        line,
        `unexpected character ${JSON.stringify(c)} after the closing quote of field ${fields.length + 1}. ` +
          'A quote inside a quoted field must be doubled ("").',
      );
    }

    if (c === '"') {
      if (field !== '') {
        throw new CsvError(
          file,
          line,
          `unexpected quote inside unquoted field ${fields.length + 1}. Quote the whole field and double inner quotes.`,
        );
      }
      inQuotes = true;
      i += 1;
      continue;
    }

    field += c;
    i += 1;
  }

  if (inQuotes) {
    throw new CsvError(file, recordLine, `field ${fields.length + 1} has an opening quote but no closing quote.`);
  }
  if (field !== '' || fields.length > 0 || afterClosingQuote) {
    endField();
    records.push({ line: recordLine, fields });
  }

  // Blank lines are harmless; drop them.
  return records.filter((r) => !(r.fields.length === 1 && r.fields[0] === ''));
}

// ---------------------------------------------------------------------------
// Validation and grouping
// ---------------------------------------------------------------------------

/**
 * @typedef {Record<string, string>} Row
 * @typedef {{ id: string, line: number, rows: Row[], fields: Record<string, string>, tags: string[] }} TestCase
 */

/**
 * @param {string} text
 * @param {string} file
 * @returns {{ cases: TestCase[], warnings: string[] }}
 */
function loadCases(text, file) {
  const records = parseCsv(text, file);
  if (records.length === 0) {
    throw new CsvError(file, 1, `file is empty. Expected the header row: ${COLUMNS.join(',')}`);
  }

  const [header, ...body] = records;
  const found = header.fields.map((f) => f.trim());
  if (found.length !== COLUMNS.length || found.some((f, idx) => f !== COLUMNS[idx])) {
    const idx = COLUMNS.findIndex((col, k) => found[k] !== col);
    const detail =
      idx === -1
        ? `found ${found.length} columns, expected ${COLUMNS.length}`
        : `column ${idx + 1} should be "${COLUMNS[idx]}" but is ${found[idx] === undefined ? 'missing' : `"${found[idx]}"`}`;
    throw new CsvError(file, header.line, `wrong header: ${detail}. Expected: ${COLUMNS.join(',')}`);
  }

  const errors = [];
  for (const record of body) {
    if (record.fields.length !== COLUMNS.length) {
      errors.push(
        new CsvError(
          file,
          record.line,
          `expected ${COLUMNS.length} columns but found ${record.fields.length}. ` +
            'Check for a missing comma or an unescaped quote.',
        ).message,
      );
    } else if (record.fields[0].trim() === '') {
      errors.push(new CsvError(file, record.line, 'the Test Case ID is empty.').message);
    }
  }
  if (errors.length > 0) {
    const shown = errors.slice(0, 10);
    if (errors.length > shown.length) shown.push(`…and ${errors.length - shown.length} more`);
    throw new Error(shown.join('\n'));
  }

  /** @type {string[]} */
  const warnings = [];
  /** @type {Map<string, { id: string, line: number, rows: Row[] }>} */
  const groups = new Map();
  let previousId = '';
  for (const record of body) {
    /** @type {Row} */
    const row = Object.fromEntries(COLUMNS.map((col, idx) => [col, record.fields[idx]]));
    const id = row['Test Case ID'].trim();
    const group = groups.get(id);
    if (group) {
      if (id !== previousId) {
        warnings.push(`${displayPath(file)}:${record.line}: rows of ${id} are not contiguous; grouped under its first row.`);
      }
      group.rows.push(row);
    } else {
      groups.set(id, { id, line: record.line, rows: [row] });
    }
    previousId = id;
  }

  const cases = [...groups.values()].map((group) => {
    /** @type {Record<string, string>} */
    const fields = {};
    for (const col of CASE_FIELDS) {
      const values = unique(group.rows.map((r) => r[col].trim()));
      if (values.length > 1) {
        warnings.push(
          `${displayPath(file)}:${group.line}: ${group.id} has different "${col}" values on its rows; showing all of them.`,
        );
      }
      fields[col] = values.join(' / ');
    }
    const tagSets = unique(group.rows.map((r) => r.Tags.trim()));
    if (tagSets.length > 1) {
      warnings.push(`${displayPath(file)}:${group.line}: ${group.id} has different Tags on its rows; showing their union.`);
    }
    const tags = unique(group.rows.flatMap((r) => r.Tags.split(/\s+/).filter(Boolean)));
    return { ...group, fields, tags };
  });

  return { cases, warnings };
}

/**
 * @template T
 * @param {T[]} values
 * @returns {T[]}
 */
function unique(values) {
  return [...new Set(values)];
}

// ---------------------------------------------------------------------------
// Markdown rendering
// ---------------------------------------------------------------------------

/**
 * Escapes text for a Markdown table cell or an inline paragraph. Line breaks become <br>, so a
 * cell can never break a table, and characters that Markdown/GFM would interpret are escaped.
 * @param {string} value
 */
function md(value) {
  return value
    .trim()
    .split(/\r\n|\r|\n/)
    .map((part) => escapeInline(part.trim()))
    .filter((part, idx, all) => part !== '' || (idx > 0 && idx < all.length - 1))
    .join('<br>');
}

/** @param {string} text */
function escapeInline(text) {
  return text
    .replace(/[\\`*[<|~$]/g, '\\$&') // backslash, code, emphasis, links, HTML/autolinks, table pipes, strikethrough, math
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_') // intraword underscores can't emphasise; leave them readable
    .replace(/&(?=#?[A-Za-z0-9]+;)/g, '\\&'); // keep literal text that looks like an HTML entity
}

/** @param {string} tag */
function code(tag) {
  return /^[^`|\r\n]+$/.test(tag) ? `\`${tag}\`` : md(tag);
}

/** @param {string[]} tags */
function tagList(tags) {
  return tags.length > 0 ? tags.map(code).join(' ') : '';
}

/** @param {string[]} tags */
function layerOf(tags) {
  const ui = tags.includes('@ui');
  const api = tags.includes('@api');
  if (ui && api) return 'UI + API';
  if (ui) return 'UI';
  if (api) return 'API';
  return '(none)';
}

/**
 * @param {string[]} values
 * @param {string[]} order
 * @returns {[string, number][]}
 */
function countBy(values, order) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const rank = (/** @type {string} */ k) => {
    const idx = order.indexOf(k);
    return idx === -1 ? order.length : idx;
  };
  return [...counts.entries()].sort(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * @param {[string, number][]} counts
 * @param {(key: string) => string} [format]
 */
function countLine(counts, format = md) {
  return counts.length > 0 ? counts.map(([key, n]) => `${format(key)}: ${n}`).join(' · ') : '-';
}

/**
 * Explicit anchors (lower-case ID) so links work the same on GitHub and in VS Code, whatever
 * punctuation the title contains.
 * @param {TestCase[]} cases
 */
function anchorsFor(cases) {
  /** @type {Map<string, string>} */
  const anchors = new Map();
  const used = new Set(['overview', 'summary']);
  for (const tc of cases) {
    const base = tc.id.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'case';
    let anchor = base;
    for (let n = 2; used.has(anchor); n += 1) anchor = `${base}-${n}`;
    used.add(anchor);
    anchors.set(tc.id, anchor);
  }
  return anchors;
}

/**
 * @param {string} feature
 * @param {TestCase[]} cases
 */
function render(feature, cases) {
  const anchors = anchorsFor(cases);
  const totalSteps = cases.reduce((sum, tc) => sum + tc.rows.length, 0);
  const out = [];

  out.push(`# Test cases: ${md(feature)}`, '');
  out.push(
    `> Generated from docs/test-cases/csv/${md(feature)}.csv by tools/csv-to-md.mjs. ` +
      "Don't edit this file; edit the CSV and regenerate.",
    '>',
    `> Regenerate with \`npm run cases:md -- ${feature.replace(/`/g, '')}\`.`,
    '',
  );

  out.push('## Summary', '');
  out.push(`**${cases.length} test ${cases.length === 1 ? 'case' : 'cases'}, ${totalSteps} ${totalSteps === 1 ? 'step' : 'steps'}.**`, '');
  out.push(`- **Priority:** ${countLine(countBy(cases.map((tc) => tc.fields.Priority), PRIORITY_ORDER))}`);
  out.push(`- **Layer:** ${countLine(countBy(cases.map((tc) => layerOf(tc.tags)), LAYER_ORDER))}`);
  out.push(
    `- **Automation Status:** ${countLine(countBy(cases.map((tc) => tc.fields['Automation Status']), STATUS_ORDER))}`,
  );
  out.push(`- **Tags:** ${countLine(countBy(cases.flatMap((tc) => tc.tags), TAG_ORDER), code)}`, '');

  out.push('## Overview', '');
  out.push('| ID | Title | Priority | Layer | Tags | Status | Steps |');
  out.push('|---|---|---|---|---|---|---:|');
  for (const tc of cases) {
    out.push(
      `| [${md(tc.id)}](#${anchors.get(tc.id)}) | ${md(tc.fields.Title)} | ${md(tc.fields.Priority)} | ` +
        `${layerOf(tc.tags)} | ${tagList(tc.tags)} | ${md(tc.fields['Automation Status'])} | ${tc.rows.length} |`,
    );
  }
  out.push('');

  for (const tc of cases) {
    const f = tc.fields;
    out.push(`## <a id="${anchors.get(tc.id)}"></a>${md(tc.id)}: ${md(f.Title)}`, '');
    out.push(
      [
        `**Priority:** ${md(f.Priority) || '-'}`,
        `**Type:** ${md(f.Type) || '-'}`,
        `**Module/Feature:** ${md(f['Module/Feature']) || '-'}`,
        `**Tags:** ${tagList(tc.tags) || '-'}`,
        `**Status:** ${md(f['Automation Status']) || '-'}`,
      ].join(' · '),
      '',
    );
    out.push(`**Preconditions:** ${md(f.Preconditions) || 'None.'}`, '');

    const notes = unique(tc.rows.map((r) => r.Notes.trim()));
    const notesPerStep = notes.length > 1;
    out.push(notesPerStep ? '| # | Action | Test data | Expected result | Notes |' : '| # | Action | Test data | Expected result |');
    out.push(notesPerStep ? '|---:|---|---|---|---|' : '|---:|---|---|---|');
    for (const r of tc.rows) {
      const cells = [r['Step #'], r.Action, r['Test Data'], r['Expected Result']];
      if (notesPerStep) cells.push(r.Notes);
      out.push(`| ${cells.map(md).join(' | ')} |`);
    }
    out.push('');
    if (!notesPerStep && notes[0] !== '') out.push(`**Notes:** ${md(notes[0])}`, '');
    out.push('[Back to overview](#overview)', '');
  }

  return `${out.join('\n').trimEnd()}\n`;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

/** @param {string} arg */
function resolveTarget(arg) {
  let a = arg.trim();
  // Git Bash style /c/Users/… → C:/Users/…
  if (process.platform === 'win32') {
    const m = /^\/([a-zA-Z])\/(.*)$/.exec(a);
    if (m) a = `${m[1]}:/${m[2]}`;
  }

  // A bare feature name ("signup" or "signup.csv") lives in docs/test-cases/csv/.
  if (!/[\\/]/.test(a)) {
    const name = a.replace(/\.csv$/i, '');
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) {
      throw new UsageError(`"${arg}" is not a valid feature name (expected kebab-case, for example "signup").`);
    }
    return path.join(CSV_DIR, `${name}.csv`);
  }

  if (!/\.csv$/i.test(a)) throw new UsageError(`"${arg}" is not a .csv file.`);
  let resolved;
  if (path.isAbsolute(a)) {
    resolved = path.normalize(a);
  } else {
    const fromRoot = path.resolve(REPO_ROOT, a);
    resolved = existsSync(fromRoot) ? fromRoot : path.resolve(process.cwd(), a);
  }

  // Only CSVs directly inside docs/test-cases/csv/ have a defined .md location.
  if (!samePath(path.dirname(resolved), CSV_DIR)) {
    throw new UsageError(
      `"${arg}" is not directly inside ${displayPath(CSV_DIR)}/. Test-case CSVs must live there (no subfolders); ` +
        `their views are written to ${displayPath(MD_DIR)}/.`,
    );
  }
  // Use the canonical folder spelling so output paths don't depend on the caller's casing.
  return path.join(CSV_DIR, path.basename(resolved));
}

/**
 * Windows paths are case-insensitive (the hook may pass "c:\…" or "C:\…").
 * @param {string} a
 * @param {string} b
 */
function samePath(a, b) {
  const norm = (/** @type {string} */ p) => {
    const r = path.resolve(p);
    return process.platform === 'win32' ? r.toLowerCase() : r;
  };
  return norm(a) === norm(b);
}

/** @param {string} csvPath */
function mdPathFor(csvPath) {
  return path.join(MD_DIR, path.basename(csvPath).replace(/\.csv$/i, '.md'));
}

function allCsvFiles() {
  if (!existsSync(CSV_DIR)) return [];
  return readdirSync(CSV_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && /\.csv$/i.test(e.name))
    .map((e) => path.join(CSV_DIR, e.name))
    .sort();
}

/**
 * @param {string} csvPath
 * @param {boolean} check
 * @returns {boolean} true if the .md is (now) up to date
 */
function convert(csvPath, check) {
  if (!existsSync(csvPath)) throw new CsvError(csvPath, null, 'file not found.');
  const text = readFileSync(csvPath, 'utf8');
  const feature = path.basename(csvPath).replace(/\.csv$/i, '');
  const { cases, warnings } = loadCases(text, csvPath);
  for (const w of warnings) console.error(`warning: ${w}`);

  const output = render(feature, cases);
  const mdPath = mdPathFor(csvPath);
  const existing = existsSync(mdPath) ? readFileSync(mdPath, 'utf8').replace(/\r\n/g, '\n') : null;
  const steps = cases.reduce((sum, tc) => sum + tc.rows.length, 0);
  const summary = `${cases.length} cases, ${steps} steps`;

  if (existing === output) {
    console.log(`${displayPath(mdPath)}: up to date (${summary})`);
    return true;
  }
  if (check) {
    console.error(`${displayPath(mdPath)}: ${existing === null ? 'missing' : 'out of date'}. Run: npm run cases:md -- ${feature}`);
    return false;
  }
  mkdirSync(MD_DIR, { recursive: true });
  writeFileSync(mdPath, output, 'utf8');
  console.log(`${displayPath(mdPath)}: written (${summary})`);
  return true;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(
      [
        'Usage: node tools/csv-to-md.mjs [--check] [feature | path/to/file.csv]...',
        '  no target      regenerate every docs/test-cases/csv/*.csv',
        '  feature        docs/test-cases/csv/<feature>.csv  →  docs/test-cases/md/<feature>.md',
        '  path.csv       a CSV path (absolute, or relative to the repo root) directly inside',
        '                 docs/test-cases/csv/; any other location is a usage error (exit 2)',
        '  --check        write nothing; exit 1 if a .md in docs/test-cases/md/ is missing or out of date',
      ].join('\n'),
    );
    return 0;
  }

  const unknown = args.filter((a) => a.startsWith('-') && a !== '--check');
  if (unknown.length > 0) throw new UsageError(`unknown option ${unknown.join(', ')}. Use --help for usage.`);
  const check = args.includes('--check');
  const targets = args.filter((a) => a !== '--check');
  const files = targets.length > 0 ? targets.map(resolveTarget) : allCsvFiles();
  if (files.length === 0) {
    console.log(`No CSV files in ${displayPath(CSV_DIR)}; nothing to do.`);
    return 0;
  }

  let ok = true;
  for (const file of files) {
    try {
      ok = convert(file, check) && ok;
    } catch (err) {
      ok = false;
      console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
      if (!check) console.error(`error: ${displayPath(mdPathFor(file))} was not written.`);
    }
  }
  return ok ? 0 : 1;
}

try {
  process.exitCode = main();
} catch (err) {
  console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = err instanceof UsageError ? 2 : 1;
}

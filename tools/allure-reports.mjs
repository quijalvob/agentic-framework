#!/usr/bin/env node
// Allure report generation with Windows lock handling (ADR 010, decision 11). Prints exactly one line.
// Exit code 0 = written, 1 = not.
//
//   node tools/allure-reports.mjs run    after every local `playwright test` run (utils/allure-run-reporter.ts)
//                                        and `npm run report:run`:
//       allure/runs/<YYYY-MM-DD_HHmmss>.html   full report of this run, one self-contained file; newest 10 kept
//       allure/dashboard/index.html            dashboard of this run (latest only)
//   node tools/allure-reports.mjs full   `npm run report:generate`: the folder report in allure/report/ (allurerc.mjs)
//
// `run` steps:
//   1. One `allure generate` with allurerc.runs.mjs (awesome + dashboard) into allure/runs/.staging/
//      (`--clean` wipes only that folder). Up to 2 retries on a Windows file lock (EPERM / EBUSY / EACCES).
//      Failure: no archive entry, no archive file deleted, and the previous dashboard is removed so it is not
//      mistaken for this run (unless a lock prevents even that).
//   2. Copy the full report to allure/runs/<timestamp>.html (a new file, so no lock can block it).
//   3. Replace allure/dashboard/index.html (one retry on a lock). If that fails, the report is still archived.
//   4. Delete the oldest archived reports beyond 10. Only files matching the archive naming pattern are touched.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = path.resolve(import.meta.dirname, '..');
/** Same folder as ALLURE_RESULTS_DIR in utils/allure-reporting.ts. */
const RESULTS_DIR = path.join(ROOT, 'allure', 'results');

const RUNS_CONFIG = path.join(ROOT, 'allurerc.runs.mjs');
const RUNS_DIR = path.join(ROOT, 'allure', 'runs');
/** Must match `output` in allurerc.runs.mjs. */
const STAGING_DIR = path.join(RUNS_DIR, '.staging');
const STAGED_REPORT = path.join(STAGING_DIR, 'awesome', 'index.html');
const STAGED_DASHBOARD = path.join(STAGING_DIR, 'dashboard', 'index.html');
const DASHBOARD_FILE = path.join(ROOT, 'allure', 'dashboard', 'index.html');

const FULL_CONFIG = path.join(ROOT, 'allurerc.mjs');
/** Must match `output` in allurerc.mjs. */
const FULL_REPORT_DIR = path.join(ROOT, 'allure', 'report');

const KEEP_RUNS = 10;
/** `2026-11-23_084412.html`, or `2026-11-23_084412-2.html` if that second is taken. Local time. */
const ARCHIVE_NAME = /^(\d{4}-\d{2}-\d{2}_\d{6})(?:-(\d+))?\.html$/;

/** `allure` exports only its API; the CLI script sits next to dist/ in the package. */
const ALLURE_CLI = path.join(path.dirname(createRequire(import.meta.url).resolve('allure')), '..', 'cli.js');
/** Generation takes a few seconds; this only stops a hung CLI. */
const TIMEOUT_MS = 300_000;
const LOCK_ERROR = /\b(EPERM|EBUSY|EACCES)\b/;
/** Delays before retry 1 and retry 2. Antivirus scans of freshly written attachments cause most locks. */
const RETRY_DELAYS_MS = [1_000, 3_000];
/** On an unexpected error Allure prints only "… Check logs for more details: <file>". */
const LOG_FILE_HINT = /Check logs for more details:\s*(\S.*\.log)/;

const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/');
const errorText = (error) => (error instanceof Error ? error.message : String(error));
const elapsed = (started) => `${((Date.now() - started) / 1000).toFixed(1)}s`;

function hasResults() {
  try {
    return fs.readdirSync(RESULTS_DIR).some((file) => file.endsWith('-result.json'));
  } catch {
    return false;
  }
}

/** @returns {Promise<{ code: number | null, output: string }>} */
function runAllureGenerate(config) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [ALLURE_CLI, 'generate', RESULTS_DIR, '--config', config, '--clean'], {
      cwd: ROOT,
      windowsHide: true,
      timeout: TIMEOUT_MS,
      env: { ...process.env, NO_COLOR: '1' },
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk.toString()));
    child.stderr.on('data', (chunk) => (output += chunk.toString()));
    child.on('error', (error) => resolve({ code: null, output: `${output}\n${error.message}` }));
    child.on('close', (code) => resolve({ code, output }));
  });
}

/** The CLI output plus the Allure log file it points to, where the actual error (EPERM, …) is written. */
function errorDetails(output) {
  const logFile = LOG_FILE_HINT.exec(output)?.[1]?.trim();
  if (!logFile) return output;
  try {
    return `${output}\n${fs.readFileSync(logFile, 'utf8')}`;
  } catch {
    return output;
  }
}

/** The first error line Allure gave, or the exit code. */
function summarise(code, details) {
  const firstError =
    details
      .split(/\r?\n/)
      .map((line) => line.replace(/^\S+\[ERROR\]\s*/, '').trim())
      .find((line) => /error|EPERM|EBUSY|EACCES|ENOENT|not found|failed/i.test(line)) ?? '';
  const exit = code === null ? 'did not finish' : `exit code ${code}`;
  return firstError ? `${exit}: ${firstError}` : exit;
}

/**
 * `allure generate --clean`, retried on a Windows file lock. A failed flatten rename happens before
 * Allure appends to the history file, so a retry never counts a run twice.
 * @returns {Promise<{ ok: boolean, retries: number, reason: string }>}
 */
async function generate(config, expectedFiles) {
  let retries = 0;
  for (;;) {
    const result = await runAllureGenerate(config);
    const missing = expectedFiles.find((file) => !fs.existsSync(file));
    if (result.code === 0 && !missing) return { ok: true, retries, reason: '' };
    const details = result.code === 0 ? `missing ${rel(missing)}` : errorDetails(result.output);
    if (retries >= RETRY_DELAYS_MS.length || !LOCK_ERROR.test(details)) {
      return { ok: false, retries, reason: result.code === 0 ? details : summarise(result.code, details) };
    }
    await sleep(RETRY_DELAYS_MS[retries]);
    retries++;
  }
}

const retryNote = (retries) => (retries === 0 ? '' : ` after ${retries} ${retries === 1 ? 'retry' : 'retries'}`);

/** Copies a file, once more after 1 s on a Windows file lock. */
async function copyWithLockRetry(from, to) {
  try {
    fs.copyFileSync(from, to);
  } catch (error) {
    if (!LOCK_ERROR.test(errorText(error))) throw error;
    await sleep(RETRY_DELAYS_MS[0]);
    fs.copyFileSync(from, to);
  }
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function localStamp(date) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/** Archived reports written by this tool, oldest first. Anything else in allure/runs/ is left alone. */
function archiveFiles() {
  let names = [];
  try {
    names = fs.readdirSync(RUNS_DIR);
  } catch {
    return [];
  }
  return names
    .map((name) => ({ name, match: ARCHIVE_NAME.exec(name) }))
    .filter(({ name, match }) => match && fs.statSync(path.join(RUNS_DIR, name)).isFile())
    .sort((a, b) => a.match[1].localeCompare(b.match[1]) || Number(a.match[2] ?? 1) - Number(b.match[2] ?? 1))
    .map(({ name }) => name);
}

function archiveName(stamp) {
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${stamp}.html` : `${stamp}-${n}.html`;
    if (!fs.existsSync(path.join(RUNS_DIR, name))) return name;
  }
}

function pruneArchive() {
  const files = archiveFiles();
  for (const name of files.slice(0, Math.max(0, files.length - KEEP_RUNS))) {
    fs.rmSync(path.join(RUNS_DIR, name), { force: true });
  }
}

async function runMode() {
  if (!hasResults()) {
    console.log('Allure: skipped, no results in allure/results/.');
    return 0;
  }
  const started = Date.now();

  // 1. Generate the full report and the dashboard into the staging folder.
  const generated = await generate(RUNS_CONFIG, [STAGED_REPORT, STAGED_DASHBOARD]);
  if (!generated.ok) {
    let stale = '';
    try {
      fs.rmSync(DASHBOARD_FILE, { force: true });
    } catch (error) {
      stale = `; the previous ${rel(DASHBOARD_FILE)} could not be removed (${errorText(error)}) and is out of date`;
    }
    console.log(
      `Allure: report and dashboard not generated${retryNote(generated.retries)} (${generated.reason})${stale}. ` +
        'Test results and the allure/runs/ archive are unaffected; run `npm run report:run` to retry.',
    );
    return 1;
  }

  // 2. Archive the full report.
  fs.mkdirSync(RUNS_DIR, { recursive: true });
  const archived = path.join(RUNS_DIR, archiveName(localStamp(new Date())));
  fs.copyFileSync(STAGED_REPORT, archived);

  // 3. Replace the dashboard.
  let dashboardError = '';
  try {
    fs.mkdirSync(path.dirname(DASHBOARD_FILE), { recursive: true });
    await copyWithLockRetry(STAGED_DASHBOARD, DASHBOARD_FILE);
  } catch (error) {
    dashboardError = errorText(error);
  }

  // 4. Housekeeping only: a lock here must not turn a written report into a failure.
  try {
    pruneArchive();
  } catch {
    // Retried on the next run.
  }
  try {
    fs.rmSync(STAGING_DIR, { recursive: true, force: true });
  } catch {
    // Wiped by `--clean` on the next run.
  }

  const report = `report ${rel(archived)} (${archiveFiles().length} kept)`;
  if (dashboardError) {
    console.log(`Allure: ${report}; dashboard ${rel(DASHBOARD_FILE)} not updated (${dashboardError}) (${elapsed(started)}).`);
    return 1;
  }
  console.log(`Allure: ${report}, dashboard ${rel(DASHBOARD_FILE)} (${elapsed(started)})`);
  return 0;
}

async function fullMode() {
  if (!hasResults()) {
    console.log('Allure report: not generated, no results in allure/results/.');
    return 1;
  }
  const started = Date.now();
  const generated = await generate(FULL_CONFIG, [path.join(FULL_REPORT_DIR, 'index.html')]);
  if (!generated.ok) {
    console.log(`Allure report: not generated${retryNote(generated.retries)} (${generated.reason}).`);
    return 1;
  }
  console.log(`Allure report: ${rel(FULL_REPORT_DIR)}/${retryNote(generated.retries)} (${elapsed(started)})`);
  return 0;
}

const MODES = { run: runMode, full: fullMode };
const mode = process.argv[2] ?? '';
try {
  if (!Object.hasOwn(MODES, mode)) {
    console.log('Usage: node tools/allure-reports.mjs run|full');
    process.exitCode = 1;
  } else {
    process.exitCode = await MODES[mode]();
  }
} catch (error) {
  console.log(`Allure${mode === 'full' ? ' report' : ''}: not generated (${errorText(error)}).`);
  process.exitCode = 1;
}

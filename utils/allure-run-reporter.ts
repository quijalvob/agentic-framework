import { spawn } from 'node:child_process';
import path from 'node:path';
import type { Reporter } from '@playwright/test/reporter';

/**
 * Playwright reporter that writes the Allure outputs of a local run (ADR 010, decision 11):
 *   allure/runs/<YYYY-MM-DD_HHmmss>.html   full report with drill-down, one file per run, newest 10 kept
 *   allure/dashboard/index.html            dashboard of the latest run
 * The work is done by `node tools/allure-reports.mjs run`, which `npm run report:run` also runs.
 *
 * - Listed after allure-playwright in playwright.config.ts. Playwright calls every reporter's onEnd
 *   and then every reporter's onExit, in config order, so allure-playwright has written everything
 *   when onExit runs here. globalTeardown is not used: it runs before the reporters' onEnd.
 * - playwright.config.ts leaves it out with `--list` and in CI. A `--reporter=…` flag on the command
 *   line replaces the config reporters, so it doesn't run then either.
 * - Never fails the run: the tool prints one line, and any error here is caught and printed as one
 *   line. A reporter error would otherwise turn a green run red.
 */

const PROJECT_ROOT = path.resolve(__dirname, '..');
const TOOL = path.join(PROJECT_ROOT, 'tools', 'allure-reports.mjs');
/** The tool needs a few seconds; this only stops a hang from blocking the end of the run. */
const TIMEOUT_MS = 600_000;

function runTool(): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [TOOL, 'run'], { cwd: PROJECT_ROOT, windowsHide: true, timeout: TIMEOUT_MS });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('error', (error) => resolve(`Allure: not generated (${error.message}).`));
    child.on('close', (code) => {
      const last = output.trim().split(/\r?\n/).filter(Boolean).at(-1) ?? '';
      // The tool's own line starts with "Allure:". Anything else means it crashed or was killed.
      resolve(last.startsWith('Allure:') ? last : `Allure: not generated (tool exit code ${code}: ${last || 'no output'}).`);
    });
  });
}

export default class AllureRunReporter implements Reporter {
  printsToStdio(): boolean {
    return false;
  }

  async onExit(): Promise<void> {
    try {
      console.log(await runTool());
    } catch (error) {
      console.log(`Allure: not generated (${error instanceof Error ? error.message : String(error)}).`);
    }
  }
}

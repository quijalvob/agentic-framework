import { spawn } from 'node:child_process';
import path from 'node:path';
import type { Reporter } from '@playwright/test/reporter';

/**
 * Playwright reporter for the after-run steps of a local run. Each step is a tool that prints one line:
 *   1. `node tools/allure-reports.mjs run` (ADR 010, decision 11; also `npm run report:run`):
 *        allure/runs/<YYYY-MM-DD_HHmmss>.html   full report with drill-down, one file per run, newest 10 kept
 *        allure/dashboard/index.html            dashboard of the latest run
 *   2. `node tools/locator-triage.mjs` (ADR 011; also `npm run triage:locators`):
 *        allure/triage/locators.md              failures that look like a broken locator
 *
 * - Listed after allure-playwright in playwright.config.ts. Playwright calls every reporter's onEnd
 *   and then every reporter's onExit, in config order, so allure-playwright has written everything
 *   when onExit runs here. globalTeardown is not used: it runs before the reporters' onEnd.
 * - playwright.config.ts leaves it out with `--list` and in CI. A `--reporter=…` flag on the command
 *   line replaces the config reporters, so it doesn't run then either.
 * - Never fails the run: each tool prints one line, and any error here is caught and printed as one
 *   line. A reporter error would otherwise turn a green run red.
 */

const PROJECT_ROOT = path.resolve(__dirname, '..');
/** The Allure tool needs a few seconds; this only stops a hang from blocking the end of the run. */
const TIMEOUT_MS = 600_000;

type Step = { tool: string; args: string[]; prefix: string; failed: string };

const STEPS: Step[] = [
  { tool: 'allure-reports.mjs', args: ['run'], prefix: 'Allure:', failed: 'Allure: not generated' },
  { tool: 'locator-triage.mjs', args: [], prefix: 'Locators:', failed: 'Locators: triage failed' },
];

function runTool({ tool, args, prefix, failed }: Step): Promise<string> {
  return new Promise((resolve) => {
    const script = path.join(PROJECT_ROOT, 'tools', tool);
    const child = spawn(process.execPath, [script, ...args], { cwd: PROJECT_ROOT, windowsHide: true, timeout: TIMEOUT_MS });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('error', (error) => resolve(`${failed} (${error.message}).`));
    child.on('close', (code) => {
      const last = output.trim().split(/\r?\n/).filter(Boolean).at(-1) ?? '';
      // The tool's own line starts with its prefix. Anything else means it crashed or was killed.
      resolve(last.startsWith(prefix) ? last : `${failed} (tool exit code ${code}: ${last || 'no output'}).`);
    });
  });
}

export default class AllureRunReporter implements Reporter {
  printsToStdio(): boolean {
    return false;
  }

  async onExit(): Promise<void> {
    for (const step of STEPS) {
      try {
        console.log(await runTool(step));
      } catch (error) {
        console.log(`${step.failed} (${error instanceof Error ? error.message : String(error)}).`);
      }
    }
  }
}

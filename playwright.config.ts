import { defineConfig, devices } from '@playwright/test';
// Importing env loads `.env` via dotenv and provides the URL defaults.
import { env } from './utils/env';
import { allureReporter } from './utils/allure-reporting';

/**
 * Project routing (see docs/adr/001-framework-bootstrap.md):
 *   *.setup.ts      -> setup  (logs in once per role, writes .auth/<role>.json)
 *   *.api.spec.ts   -> api    (no browser, baseURL = API_URL)
 *   *.spec.ts       -> ui     (Desktop Chrome, runs after setup)
 * Routing is by filename only, so it is identical in tests/ui, tests/api and tests/generated.
 */
const SETUP_FILES = /.*\.setup\.ts$/;
const API_SPECS = /.*\.api\.spec\.ts$/;
const ALL_SPECS = /.*\.spec\.ts$/;
/** `playwright test --list` only discovers tests. */
const LISTING_ONLY = process.argv.includes('--list');

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: env.isCI,
  retries: env.isCI ? 2 : 0,
  // Local cap of 3 (ADR 009): more workers caused teardown timeouts and truncated traces on the
  // shared demo. CI stays at 1 (ADR 001). A --workers flag on the command line still overrides this.
  workers: env.isCI ? 1 : 3,
  // Allure replaces the html reporter (ADR 010). Full report: npm run report:generate, then npm run report:open.
  // Failure artefacts stay in test-results/ (for npx playwright show-trace) and are attached to Allure.
  // Not with --list: allure-playwright would write a "skipped" result for every listed test into
  // allure/results/, and the next report would show those instead of the last real run.
  // Locally, the run reporter then writes the full report of the run as one file to allure/runs/ (newest 10
  // kept) and the dashboard to allure/dashboard/index.html (ADR 010, decision 11). It must stay after
  // allure-playwright. CI keeps only allure/results/.
  reporter: LISTING_ONLY
    ? [['list']]
    : [['list'], allureReporter(), ...(env.isCI ? [] : [['./utils/allure-run-reporter.ts'] as const])],
  // Clears allure/results/ before each run, so one run gives one report (ADR 010).
  globalSetup: './utils/allure-reporting.ts',

  use: {
    baseURL: env.baseUrl,
    testIdAttribute: 'data-test',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'setup',
      testMatch: SETUP_FILES,
      // No trace, screenshot or video: they would record the credentials typed into the login form.
      // Allure still reports this project; typed values in its step titles are masked (ADR 010).
      use: { ...devices['Desktop Chrome'], trace: 'off', screenshot: 'off', video: 'off' },
    },
    {
      name: 'ui',
      testMatch: ALL_SPECS,
      testIgnore: API_SPECS,
      dependencies: ['setup'],
      // No default storageState: fixtures choose the role (see docs/conventions.md).
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'api',
      testMatch: API_SPECS,
      use: {
        baseURL: env.apiUrl,
        extraHTTPHeaders: { Accept: 'application/json' },
      },
    },
  ],
});

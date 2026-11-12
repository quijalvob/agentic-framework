import { defineConfig, devices } from '@playwright/test';
// Importing env loads `.env` via dotenv and provides the URL defaults.
import { env } from './utils/env';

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

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: env.isCI,
  retries: env.isCI ? 2 : 0,
  workers: env.isCI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],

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
      use: { ...devices['Desktop Chrome'] },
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

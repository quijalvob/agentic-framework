// Allure Report 3 configuration (ADR 010, decisions 4 and 11). Used only by `node tools/allure-reports.mjs run`,
// which runs after every local `playwright test` run and by `npm run report:run`.
import path from 'node:path';
import { defineConfig } from 'allure';

const root = import.meta.dirname;

export default defineConfig({
  name: 'Toolshop tests',
  // Staging folder, wiped by `--clean` on every generation. The tool copies the results out of it:
  //   awesome/index.html   -> allure/runs/<YYYY-MM-DD_HHmmss>.html (full report, newest 10 kept)
  //   dashboard/index.html -> allure/dashboard/index.html          (latest run only)
  // Two plugins means Allure keeps them in subfolders and skips its "flatten" rename, the step that
  // fails with EPERM on Windows.
  output: path.join(root, 'allure', 'runs', '.staging'),
  // One entry per generation: trend of the dashboard and of each archived report, and the per-test
  // history tab. Git-ignored; delete the file to start over.
  historyPath: path.join(root, 'allure', 'history', 'dashboard-history.jsonl'),
  historyLimit: 20,
  // Technical labels that only add noise in the test view.
  hideLabels: ['titlePath', '_fallbackTestCaseId', 'package', 'language', 'framework'],
  plugins: {
    awesome: {
      options: {
        reportName: 'Toolshop tests',
        // Project (setup / ui / api) > feature (CSV name) > test case ID (variants grouped).
        groupBy: ['parentSuite', 'suite', 'subSuite'],
        // One self-contained HTML file with every test, step and attachment. Opens from disk.
        singleFile: true,
      },
    },
    dashboard: {
      options: {
        reportName: 'Toolshop tests',
        singleFile: true,
      },
    },
  },
});

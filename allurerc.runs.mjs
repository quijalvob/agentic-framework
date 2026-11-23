// Allure config for the automatic per-run outputs (ADR 010, decision 11). Used only by
// `node tools/allure-reports.mjs run`, which runs after every local `playwright test` run.
// The on-demand folder report (`npm run report`) keeps using allurerc.mjs; this file reuses its settings.
import path from 'node:path';
import { defineConfig } from 'allure';
import base from './allurerc.mjs';

const root = import.meta.dirname;

export default defineConfig({
  ...base,
  // Staging folder, wiped by `--clean` on every generation. The tool copies the results out of it:
  //   awesome/index.html   -> allure/runs/<YYYY-MM-DD_HHmmss>.html (full report, newest 10 kept)
  //   dashboard/index.html -> allure/dashboard/index.html          (latest run only)
  // Two plugins means Allure keeps them in subfolders and skips its "flatten" rename, the step that
  // fails with EPERM on Windows.
  output: path.join(root, 'allure', 'runs', '.staging'),
  // Per-run history, one entry per generation: trend of the dashboard and of each archived report, and
  // the per-test history tab in the archived reports. The folder report's allure/history/history.jsonl
  // is never read or changed by this config.
  historyPath: path.join(root, 'allure', 'history', 'dashboard-history.jsonl'),
  historyLimit: 20,
  plugins: {
    awesome: {
      options: {
        ...base.plugins.awesome.options,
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

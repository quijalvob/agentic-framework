// Allure Report 3 configuration, read by `npm run report:generate` / `report:open` (ADR 010).
import { defineConfig } from 'allure';

export default defineConfig({
  name: 'Toolshop tests',
  output: './allure/report',
  // Trend and history across local runs. Git-ignored; delete the folder to start over.
  historyPath: './allure/history/history.jsonl',
  historyLimit: 20,
  // Technical labels that only add noise in the test view.
  hideLabels: ['titlePath', '_fallbackTestCaseId', 'package', 'language', 'framework'],
  plugins: {
    awesome: {
      options: {
        reportName: 'Toolshop tests',
        // Project (setup / ui / api) > feature (CSV name) > test case ID (variants grouped).
        groupBy: ['parentSuite', 'suite', 'subSuite'],
      },
    },
  },
});

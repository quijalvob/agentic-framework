import type { TestDetailsAnnotation } from '@playwright/test';

/**
 * Allure metadata that a spec declares per test (docs/conventions.md section 9, ADR 010).
 *
 *   test('AUTH-TC-001 …', { tag: [...], annotation: caseMeta({ priority: 'P1' }) }, async (…) => {…});
 *
 * Specs never import allure packages. This helper returns plain Playwright annotations in the
 * `allure.label.<name>` format, which allure-playwright turns into labels when the test starts.
 * Everything else (case ID, epic, feature, project, tags) is derived by the reporter
 * (utils/allure-reporting.ts), so it cannot drift from the title, filename or `tag:` option.
 */

/** The CSV `Priority` column, copied verbatim. */
export type Priority = 'P1' | 'P2' | 'P3' | 'P4';

/** Allure severity per CSV priority. `blocker` is not used. */
export const SEVERITY_BY_PRIORITY = {
  P1: 'critical',
  P2: 'normal',
  P3: 'minor',
  P4: 'trivial',
} as const satisfies Record<Priority, string>;

export interface CaseMeta {
  /** The case's `Priority` cell in docs/test-cases/csv/<feature>.csv. Variant tests use the case's priority. */
  priority: Priority;
}

export function caseMeta({ priority }: CaseMeta): TestDetailsAnnotation[] {
  return [
    { type: 'allure.label.priority', description: priority },
    { type: 'allure.label.severity', description: SEVERITY_BY_PRIORITY[priority] },
  ];
}

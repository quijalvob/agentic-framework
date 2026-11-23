import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Attachment, Label, StepResult, TestResult } from 'allure-js-commons';
import type { LifecycleListener, ReporterConfig } from 'allure-js-commons/sdk/reporter';
import { env } from './env';

/**
 * Allure reporter setup for playwright.config.ts (ADR 010). Runs in the Playwright runner process
 * only; specs never import this file (they use utils/allure.ts).
 *
 * 1. Derived labels, so specs need no Allure calls for them:
 *      parentSuite = Playwright project (setup / ui / api), set by allure-playwright
 *      tag         = each `tag:` entry without the `@`, set by allure-playwright
 *      suite       = <feature>, the spec filename without .spec.ts / .api.spec.ts / .setup.ts
 *      caseId      = the test case ID at the start of the title (AUTH-TC-005)
 *      subSuite    = caseId, so the variants of one case are grouped
 *      epic        = the module code of the ID (AUTH)
 *      feature     = <feature>, which is also the CSV name: docs/test-cases/csv/<feature>.csv
 * 2. A history ID without the folder, so a test keeps its Allure history when a human promotes it
 *    from tests/generated/ to tests/ui/ or tests/api/.
 * 3. Masking: every value of a secret-named environment variable (passwords, tokens, keys), every
 *    *_EMAIL value and any JWT is replaced in the result JSON (step titles such as `Fill "…"`,
 *    errors, parameters) and in text attachments (error-context, stdout, stderr).
 *    Binary attachments (trace, video, screenshot) cannot be masked: see conventions section 9.
 */

const PROJECT_ROOT = path.resolve(__dirname, '..');

/** Where allure-playwright writes. Cleared at the start of every run (globalSetup below). */
export const ALLURE_RESULTS_DIR = path.join(PROJECT_ROOT, 'allure', 'results');

/** `AUTH-TC-005`, optionally followed by a variant or step-group key: `AUTH-TC-005 (b) …`. */
const CASE_ID = /^(?<module>[A-Z][A-Z0-9]*)-TC-\d{3}(?=\s|$)/;
const SPEC_SUFFIX = /(\.api\.spec|\.spec|\.setup)\.ts$/;
const TITLE_SEPARATOR = ' › ';

// ---------------------------------------------------------------------------------------------
// Masking
// ---------------------------------------------------------------------------------------------

/** Same key names as .claude/hooks/guard-secrets.mjs, minus the bare PASS/PWD that would match PWD (the shell's working directory). */
const SECRET_KEY = /(PASSWORD|PASSWD|SECRET|TOKEN|API_?KEY|PRIVATE_?KEY|CREDENTIAL)/i;
const EMAIL_KEY = /_EMAIL$/i;
/** Shorter values are not masked: they would replace ordinary words and numbers everywhere. */
const MIN_SECRET_LENGTH = 6;
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
/** Attachment types that are text and can be masked in place. */
const TEXT_ATTACHMENT = /^text\/|json|xml|yaml|csv|markdown/i;

/** A value to mask and its replacement, e.g. `[masked ADMIN_PASSWORD/CUSTOMER_PASSWORD]`. */
type Secret = { value: string; marker: string };

/**
 * Read once, in the runner process. playwright.config.ts imports utils/env.ts first, which loads
 * .env into process.env; in CI the same keys come from the environment directly.
 */
function collectSecrets(): Secret[] {
  const keysByValue = new Map<string, string[]>();
  for (const [key, raw] of Object.entries(process.env)) {
    if (!raw || raw.length < MIN_SECRET_LENGTH) continue;
    if (!SECRET_KEY.test(key) && !EMAIL_KEY.test(key)) continue;
    // The raw value plus the forms it takes inside a JSON string and a URL.
    for (const value of new Set([raw, JSON.stringify(raw).slice(1, -1), encodeURIComponent(raw)])) {
      keysByValue.set(value, [...(keysByValue.get(value) ?? []), key]);
    }
  }
  return (
    [...keysByValue]
      .map(([value, keys]) => ({ value, marker: `[masked ${[...new Set(keys)].sort().join('/')}]` }))
      // Longest first, so a secret that contains another one is masked as a whole.
      .sort((a, b) => b.value.length - a.value.length)
  );
}

function maskText(text: string, secrets: Secret[]): string {
  let masked = text;
  for (const { value, marker } of secrets) {
    if (masked.includes(value)) masked = masked.split(value).join(marker);
  }
  return masked.replace(JWT, '[masked JWT]');
}

/** Masks every string in a result object in place (names, statusDetails, parameters, nested steps, …). */
function maskDeep(node: unknown, secrets: Secret[]): unknown {
  if (typeof node === 'string') return maskText(node, secrets);
  if (Array.isArray(node)) {
    node.forEach((item, index) => {
      node[index] = maskDeep(item, secrets);
    });
  } else if (node !== null && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    for (const key of Object.keys(record)) record[key] = maskDeep(record[key], secrets);
  }
  return node;
}

function collectAttachments(result: TestResult | StepResult, into: Attachment[] = []): Attachment[] {
  into.push(...result.attachments);
  for (const step of result.steps) collectAttachments(step, into);
  return into;
}

function maskTextAttachments(result: TestResult, resultsDir: string, secrets: Secret[]): void {
  for (const attachment of collectAttachments(result)) {
    if (!TEXT_ATTACHMENT.test(attachment.type ?? '')) continue;
    const file = path.join(resultsDir, attachment.source);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const masked = maskText(text, secrets);
    if (masked !== text) fs.writeFileSync(file, masked, 'utf8');
  }
}

// ---------------------------------------------------------------------------------------------
// Derived labels and history ID
// ---------------------------------------------------------------------------------------------

function setLabel(labels: Label[], name: string, value: string): Label[] {
  return [...labels.filter((label) => label.name !== name), { name, value }];
}

function deriveMetadata(result: TestResult): void {
  // allure-playwright's fullName: "<file relative to testDir> › <describe titles> › <test title>".
  const [file = '', ...titles] = (result.fullName ?? '').split(TITLE_SEPARATOR);
  const fileName = file.split(/[\\/]/).pop() ?? '';
  const feature = fileName.replace(SPEC_SUFFIX, '');
  const project = result.labels.find((label) => label.name === 'parentSuite')?.value ?? '';

  let labels = result.labels;
  if (feature) labels = setLabel(labels, 'suite', feature);

  const caseId = CASE_ID.exec(result.name ?? '');
  if (caseId?.groups) {
    labels = setLabel(labels, 'caseId', caseId[0]);
    labels = setLabel(labels, 'subSuite', caseId[0]);
    labels = setLabel(labels, 'epic', caseId.groups.module ?? '');
    if (feature) labels = setLabel(labels, 'feature', feature);
  }
  result.labels = labels;

  // Same identity as allure-playwright's default, minus the folder: survives promotion.
  if (fileName && titles.length > 0) {
    const key = [project, fileName, ...titles].join(TITLE_SEPARATOR);
    result.testCaseId = createHash('md5').update(key).digest('hex');
  }
}

function toolshopListener(resultsDir: string): LifecycleListener {
  const secrets = collectSecrets();
  return {
    // Before stop, because the runtime computes historyId from testCaseId when the test stops.
    beforeTestResultStop: (result) => deriveMetadata(result),
    beforeTestResultWrite: (result) => {
      maskDeep(result, secrets);
    },
    afterTestResultWrite: (result) => maskTextAttachments(result, resultsDir, secrets),
  };
}

// ---------------------------------------------------------------------------------------------
// Public API for playwright.config.ts
// ---------------------------------------------------------------------------------------------

/** allure-playwright options (its own type is not exported). */
type AllurePlaywrightOptions = ReporterConfig & {
  detail?: boolean;
  suiteTitle?: boolean;
  reportAnnotations?: boolean;
};

/** The reporter entry for `reporter: [...]` in playwright.config.ts. */
export function allureReporter(): ['allure-playwright', AllurePlaywrightOptions] {
  return [
    'allure-playwright',
    {
      resultsDir: ALLURE_RESULTS_DIR,
      // Playwright actions (click, fill, …) are reported as steps. Typed values are masked above.
      detail: true,
      suiteTitle: true,
      environmentInfo: {
        BASE_URL: env.baseUrl,
        API_URL: env.apiUrl,
        CI: String(env.isCI),
        OS: `${os.platform()} ${os.release()}`,
        Node: process.version,
      },
      listeners: [toolshopListener(ALLURE_RESULTS_DIR)],
    },
  ];
}

/**
 * Playwright globalSetup: one run = one Allure report. allure-playwright never clears its results
 * folder, so results from earlier runs would otherwise show up as retries in the next report.
 * Runs in the runner process before any test; `playwright test --list` does not run it.
 */
export default function cleanAllureResults(): void {
  fs.rmSync(ALLURE_RESULTS_DIR, { recursive: true, force: true });
}

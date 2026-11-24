#!/usr/bin/env node
// Locator triage (ADR 011). Reads the last run's allure/results/*-result.json (already masked, ADR 010),
// lists failures that look like a broken locator in allure/triage/locators.md and prints one line.
// Runs after every local `playwright test` run (utils/allure-run-reporter.ts) and by hand:
// `npm run triage:locators`. Exit code 0 unless the tool itself crashes. Never touches the results.
//
// A failure is a candidate only when Playwright was ACTING on a locator (locator.click/fill/…) and:
//   not found    the call log never shows "locator resolved to <element>" (0 elements until the timeout)
//   strict       "strict mode violation: <locator> resolved to N elements" (also inside an expect)
//   not visible  the locator resolved, and the action kept retrying on "element is not visible"
// Deliberately NOT candidates (false negatives preferred): every other failed expect(), including
// "element(s) not found" (an expect checks that an element appears, so a missing one is usually the
// product, e.g. signup B9), and actions on found elements that are disabled, read-only or re-rendering.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
/** Same folder as ALLURE_RESULTS_DIR in utils/allure-reporting.ts. */
const RESULTS_DIR = path.join(ROOT, 'allure', 'results');
const PAGES_DIR = path.join(ROOT, 'pages');
const OUTPUT = path.join(ROOT, 'allure', 'triage', 'locators.md');

const ACTION = /^(?:TimeoutError|Error): locator\.(\w+):/m;
const WAITING_FOR = /^\s*- waiting for (.+?)(?: to be (?:visible|attached))?$/m;
const RESOLVED = /locator resolved to </;
const STRICT = /strict mode violation: (.+?) resolved to (\d+) elements/;
const NOT_VISIBLE = /- element is not visible$/m;
/** `AUTH-TC-005`, optionally followed by a variant or step-group key: `AUTH-TC-005 (b)`, `(step 4)`. */
const CASE_ID = /^([A-Z][A-Z0-9]*-TC-\d{3})(?:\s+\(([^)]+)\))?/;
/** A stack frame inside the project: `…\tests\generated\signup.spec.ts:499:52`. */
const frameIn = (folder) => new RegExp(`[\\\\/](${folder}[\\\\/][^:()\\s]+\\.ts):(\\d+):\\d+`);

const rel = (file) => path.relative(ROOT, file).split(path.sep).join('/');
const normalise = (code) => code.replace(/"/g, "'").replace(/\s+/g, '');
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const cell = (text) => text.replace(/\r?\n/g, ' ').replace(/`/g, "'");

function readResults() {
  let names = [];
  try {
    names = fs.readdirSync(RESULTS_DIR).filter((name) => name.endsWith('-result.json'));
  } catch {
    return [];
  }
  // One entry per test: with retries Allure writes one file per attempt, keep the last attempt.
  const latest = new Map();
  for (const name of names) {
    let result;
    try {
      result = JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, name), 'utf8'));
    } catch {
      continue; // half-written file of an interrupted run
    }
    const key = result.historyId ?? result.uuid;
    if (!latest.has(key) || (latest.get(key).stop ?? 0) < (result.stop ?? 0)) latest.set(key, result);
  }
  return [...latest.values()];
}

/** @returns {{ kind: string, locator: string, action: string } | undefined} */
function classify(message) {
  const strict = STRICT.exec(message);
  if (strict) return { kind: `more than one element (strict mode, ${strict[2]} found)`, locator: strict[1], action: ACTION.exec(message)?.[1] ?? 'expect' };
  const action = ACTION.exec(message);
  const waiting = WAITING_FOR.exec(message);
  if (!action || !waiting) return undefined;
  if (!RESOLVED.test(message)) return { kind: 'not found (0 elements)', locator: waiting[1], action: action[1] };
  if (NOT_VISIBLE.test(message)) return { kind: 'found but not visible', locator: waiting[1], action: action[1] };
  return undefined;
}

function attachments(node, into = {}) {
  for (const attachment of node.attachments ?? []) into[attachment.name] ??= attachment.source;
  for (const step of node.steps ?? []) attachments(step, into);
  return into;
}

/** Every `pages/**.ts` line, read once. */
function pageLines() {
  const lines = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith('.ts')) {
        fs.readFileSync(file, 'utf8')
          .split(/\r?\n/)
          .forEach((text, index) => lines.push({ where: `${rel(file)}:${index + 1}`, text, flat: normalise(text) }));
      }
    }
  };
  if (fs.existsSync(PAGES_DIR)) walk(PAGES_DIR);
  return lines;
}

/**
 * Best effort: where in pages/ the locator is defined. Tries the whole chain, then shorter tails
 * (`getByTestId('register-form').locator(…)` is built from two fields), then template literals
 * (`getByTestId(\`${name}-error\`)` matches `getByTestId('dob-error')`).
 */
function definitions(locator, lines) {
  const segments = normalise(locator).split(/\)\.(?=(?:getBy\w+|locator|filter|nth|first|last)\()/);
  for (let i = 0; i < segments.length; i++) {
    const tail = segments.slice(i).join(').');
    const hits = lines.filter((line) => line.flat.includes(tail));
    if (hits.length > 0) return hits;
  }
  const last = /^(getBy\w+|locator)\('([^']*)'\)$/.exec(segments.at(-1) ?? '');
  if (!last) return [];
  return lines.filter((line) =>
    [...line.text.matchAll(/(getBy\w+|locator)\(\s*`([^`]*)`\s*\)/g)].some(
      ([, method, template]) =>
        method === last[1] &&
        new RegExp(`^${template.split(/\$\{[^}]*\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`).test(last[2]),
    ),
  );
}

function candidate(result, lines) {
  const message = result.statusDetails?.message ?? '';
  const found = classify(message);
  if (!found) return undefined;
  const stack = result.statusDetails?.trace ?? '';
  const spec = frameIn('tests').exec(stack);
  const pageFrame = frameIn('pages').exec(stack);
  const id = CASE_ID.exec(result.name ?? '');
  const files = attachments(result);
  const project = result.labels?.find((label) => label.name === 'parentSuite')?.value ?? '';
  const errorLine = message.split(/\r?\n/).find((line) => line.trim()) ?? '';
  const detailLine = message.split(/\r?\n/).find((line) => ACTION.test(line) || STRICT.test(line));
  return {
    label: id ? id[0] : shorten(result.name ?? '', 40),
    caseId: id?.[1] ?? '(none)',
    variant: id?.[2] ?? '',
    title: result.name ?? '',
    project,
    ...found,
    defined: definitions(found.locator, lines).slice(0, 3),
    calledAt: pageFrame ? `${pageFrame[1].replace(/\\/g, '/')}:${pageFrame[2]}` : '',
    spec: spec ? `${spec[1].replace(/\\/g, '/')}:${spec[2]}` : '(not in the stack)',
    error: detailLine && detailLine !== errorLine ? `${errorLine} / ${detailLine.trim()}` : errorLine,
    trace: files.trace ? `allure/results/${files.trace}` : '',
    snapshot: files['error-context'] ? `allure/results/${files['error-context']}` : '',
  };
}

function markdown(results, candidates) {
  const lastStop = Math.max(0, ...results.map((result) => result.stop ?? 0));
  const failed = results.filter((result) => !['passed', 'skipped'].includes(result.status)).length;
  const out = [
    '# Suspected locator failures',
    '',
    `Run finished ${lastStop ? new Date(lastStop).toLocaleString('sv-SE') : '(unknown)'}: ${results.length} tests, ${failed} failed, **${candidates.length} suspected locator failures**.`,
    'Generated from `allure/results/` by `tools/locator-triage.mjs` (ADR 011); overwritten after every local run and by `npm run triage:locators`.',
    '',
    'Each entry is a **candidate**, not a verdict: the test was acting on a locator that matched no element, more than one element, or only a hidden one.',
    'Before changing anything, open the page in the browser and decide:',
    '- **Outdated locator**: the element is there under another role, name or `data-test`. Fix the locator in `pages/` (heal), never in the spec.',
    '- **Product bug**: the element is gone or changed in a way the test case does not allow. Leave the test failing and record it.',
    '- **Environment**: the page did not load (many tests fail at their first action in the same run). Rerun later.',
    '',
    'Not listed on purpose: failed `expect()` assertions (wrong text, status, URL, or an element an `expect` did not find), and actions on elements that were found but disabled or read-only.',
  ];
  candidates.forEach((c, index) => {
    out.push('', `## ${index + 1}. ${c.label}`, '');
    out.push(`- **Test:** ${cell(c.title)} (project \`${c.project}\`)`);
    out.push(`- **Case ID:** ${c.caseId}${c.variant ? `, variant/step group (${c.variant})` : ''}`);
    out.push(`- **Locator:** \`${cell(c.locator)}\`, ${c.kind}, during \`${c.action}\``);
    out.push(
      `- **Defined in:** ${
        c.defined.length > 0 ? c.defined.map((d) => `${d.where} \`${cell(d.text.trim()).slice(0, 120)}\``).join('; ') : 'not found in `pages/` (raw locator in a spec, or built at runtime)'
      }`,
    );
    if (c.calledAt) out.push(`- **Page-object call:** ${c.calledAt}`);
    out.push(`- **Spec:** ${c.spec}`);
    out.push(`- **Error:** \`${cell(c.error).slice(0, 300)}\``);
    out.push(`- **Trace:** ${c.trace ? `\`npx playwright show-trace ${c.trace}\`` : 'none (not recorded for this project)'}`);
    if (c.snapshot) out.push(`- **Page at failure (ARIA snapshot):** ${c.snapshot}`);
  });
  out.push('');
  return out.join('\n');
}

function summary(candidates) {
  if (candidates.length === 0) return `Locators: none suspected, see ${rel(OUTPUT)}`;
  const labels = [...new Set(candidates.map((c) => c.label))];
  const shown = labels.slice(0, 5).join(', ') + (labels.length > 5 ? ' …' : '');
  return `Locators: ${candidates.length} suspected broken (${shown}), see ${rel(OUTPUT)}`;
}

try {
  const results = readResults();
  if (results.length === 0) {
    fs.rmSync(OUTPUT, { force: true }); // an older file would be mistaken for this run
    console.log('Locators: skipped, no results in allure/results/.');
  } else {
    const lines = pageLines();
    const candidates = results
      .filter((result) => !['passed', 'skipped'].includes(result.status))
      .map((result) => candidate(result, lines))
      .filter(Boolean)
      .sort((a, b) => a.label.localeCompare(b.label));
    fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
    fs.writeFileSync(OUTPUT, markdown(results, candidates), 'utf8');
    console.log(summary(candidates));
  }
} catch (error) {
  console.log(`Locators: triage failed (${error instanceof Error ? error.message : String(error)}).`);
  process.exitCode = 1;
}

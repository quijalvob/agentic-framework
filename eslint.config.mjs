// @ts-check
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

/**
 * `no-restricted-syntax` entries that flag literal test data and expected app texts in specs
 * (ADR 015). Narrow on purpose, so it has no false positives on the current specs: step titles,
 * tags, caseMeta, test.use options, API paths in network waits, status codes, booleans, `typeof`
 * checks, '' and the app root '/' are not flagged. Constants named *_TITLE (shared test titles)
 * are allowed. Literals inside `for … of [...]` arrays are not checked (the reviewer does that).
 */
function noLiteralTestData(message) {
  const inputMethods = 'fill|selectOption|pressSequentially|typePasswordKeyByKey|fillCredentials|imagesWithSrc';
  const valueMatchers = 'toHaveText|toContainText|toHaveValue|toHaveURL|toEqual|toStrictEqual|toHaveAccessibleName|toHaveAccessibleDescription';
  const dataBuilders = 'buildRegisterPayload|buildRegistrationForm|payloadName';
  const dataMethods = 'fillForm|waitForAddressLookup|register|login|lookup|createAccount|loginForToken';
  const sizeHelpers = 'stringOfLength|utcDateYearsAgo|ofLength';
  const text = 'Literal.arguments[value=/./]';
  const fixedTemplate = 'TemplateLiteral.arguments[expressions.length=0]';
  const notTitle = '[id.name!=/_TITLE$/]';
  return [
    // Typed or selected input values.
    `CallExpression[callee.property.name=/^(${inputMethods})$/] > ${text}`,
    `CallExpression[callee.property.name=/^(${inputMethods})$/] > ${fixedTemplate}`,
    `CallExpression[callee.property.name=/^(${inputMethods})$/] > ObjectExpression.arguments > Property > Literal.value[value=/./]`,
    // Expected texts, values and URLs.
    `CallExpression[callee.property.name=/^(${valueMatchers})$/] > ${text}`,
    `CallExpression[callee.property.name=/^(${valueMatchers})$/] > ${fixedTemplate}`,
    "CallExpression[callee.property.name='toHaveURL'] > Literal.arguments[regex]",
    `CallExpression[callee.property.name='toBe']:not([callee.object.arguments.0.operator='typeof']) > ${text}`,
    // Routes other than the app root.
    "CallExpression[callee.property.name='goto'] > Literal.arguments[value=/../]",
    // Field values in request bodies, form data and lookups (one report per literal).
    `CallExpression:matches([callee.name=/^(${dataBuilders})$/], [callee.property.name=/^(${dataMethods})$/]) Property > Literal.value[value=/./]`,
    // Lengths, fill characters and ages.
    `CallExpression[callee.name=/^(${sizeHelpers})$/] > Literal.arguments`,
    // Constants holding data: local or module-level strings and regexes, and module-level tables.
    `VariableDeclarator${notTitle} > Literal.init[value=/./]`,
    'VariableDeclarator > Literal.init[regex]',
    `Program > VariableDeclaration > VariableDeclarator${notTitle} > :not(Literal, TemplateLiteral) Literal[value=/./]`,
  ].map((selector) => ({ selector, message }));
}

export default defineConfig([
  globalIgnores(['node_modules/', 'test-results/', 'playwright-report/', 'blob-report/', '.auth/', 'allure/']),

  // TypeScript everywhere, with type information so that missing `await`s are caught.
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommended],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // Plain Node ESM helper scripts in tools/ (no type information; core rules only).
  {
    files: ['tools/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { process: 'readonly', console: 'readonly', URL: 'readonly' },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: 'error',
    },
  },

  // Playwright rules for test files and the code they run.
  {
    files: ['tests/**/*.ts', 'pages/**/*.ts', 'fixtures/**/*.ts'],
    extends: [playwright.configs['flat/recommended']],
    rules: {
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-focused-test': 'error',
      'playwright/no-skipped-test': ['error', { allowConditional: true }],
      'playwright/no-page-pause': 'error',
      'playwright/no-raw-locators': 'warn',
    },
  },

  // Tests: no raw locators, and `test`/`expect` must come from fixtures/.
  {
    files: ['tests/**/*.ts'],
    ignores: ['tests/**/*.setup.ts'],
    rules: {
      'playwright/no-raw-locators': 'error',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              message: 'Import `test` and `expect` from fixtures/ instead (see docs/conventions.md).',
              allowTypeImports: true,
            },
          ],
          patterns: [
            {
              group: ['allure-js-commons', 'allure-js-commons/*', 'allure-playwright', 'allure-playwright/*'],
              message: 'No Allure calls in specs. Use caseMeta() from utils/allure.ts (see docs/conventions.md section 9).',
            },
          ],
        },
      ],
    },
  },

  // No literal test data or expected app text in agent-written specs (ADR 015, conventions section 5).
  // Scoped to tests/generated/ until the rewritten login and signup specs are promoted; then extend
  // `files` to tests/ui/ and tests/api/ (the specs promoted before ADR 015 would fail it today).
  {
    files: ['tests/generated/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...noLiteralTestData(
          'Literal test data in a spec. Take it from utils/test-data.ts or utils/factories.ts, routes from page objects (ADR 015).',
        ),
      ],
    },
  },

  // Page objects expose actions and locators only; assertions belong in tests.
  {
    files: ['pages/**/*.ts'],
    rules: {
      'playwright/no-standalone-expect': 'off',
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='expect']",
          message: 'No assertions inside page objects. Return a value or locator and assert in the test.',
        },
      ],
    },
  },
]);

// @ts-check
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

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

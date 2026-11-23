import fs from 'node:fs/promises';
import type { BrowserContextOptions, Page } from '@playwright/test';
import type { LoginResponse } from './api/types';
import { credentialsFor, env, STORAGE_STATE, type Role } from './env';
import { decodeJwtPayload, type ToolshopJwtClaims } from './jwt';

/** localStorage key where the Toolshop app keeps the JWT. */
export const AUTH_TOKEN_KEY = 'auth-token';

/**
 * Log the browser in with an API access_token, without the login UI (AUTH-TC-009 pattern):
 *
 *   const token = await usersApi.loginForToken({ email, password });
 *   await loginWithToken(page, token);
 *   await page.goto('/');
 *
 * The token is written to localStorage before the app's scripts run on every page load of this
 * page, so call it before the first navigation. Don't use it in tests that log out.
 */
export async function loginWithToken(page: Page, accessToken: string): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      window.localStorage.setItem(key, value);
    },
    [AUTH_TOKEN_KEY, accessToken] as const,
  );
}

type StorageState = Exclude<BrowserContextOptions['storageState'], string | undefined>;

/** Refresh when the saved token expires within this many seconds. */
const MIN_TOKEN_LIFETIME_SECONDS = 90;

/**
 * The storageState saved by the setup project for `role`, with a usable token.
 *
 * Toolshop JWTs live only about 5 minutes, so a state saved at the start of a long run can expire
 * before a later test uses it. When the saved token expires within 90 s, this logs the same role in
 * again through the API (credentials from .env) and returns the state with the new token.
 * Nothing is written to disk and nothing is logged.
 *
 * The refresh uses Node's fetch, not a Playwright request context: Playwright records the request
 * bodies of every request context created during a test in that test's trace, and the trace is kept
 * in test-results/ and attached to the Allure report when the test fails (ADR 010).
 */
export async function freshStorageState(role: Role): Promise<StorageState> {
  const file = STORAGE_STATE[role];
  let state: StorageState;
  try {
    state = JSON.parse(await fs.readFile(file, 'utf8')) as StorageState;
  } catch {
    throw new Error(
      `No saved login for "${role}". Run the setup project first: npx playwright test --project=setup`,
    );
  }

  const appOrigin = new URL(env.baseUrl).origin;
  const entry = state.origins
    .find((origin) => origin.origin === appOrigin)
    ?.localStorage.find((item) => item.name === AUTH_TOKEN_KEY);
  if (!entry) {
    throw new Error(`The saved login for "${role}" has no ${AUTH_TOKEN_KEY}. Run the setup project again.`);
  }

  const { exp } = decodeJwtPayload<ToolshopJwtClaims>(entry.value);
  if (exp - Date.now() / 1000 > MIN_TOKEN_LIFETIME_SECONDS) return state;

  entry.value = await loginOutsideTrace(role);
  return state;
}

/** POST /users/login for a demo role, invisible to Playwright tracing. Throws unless the status is 200. */
async function loginOutsideTrace(role: Role): Promise<string> {
  const response = await fetch(new URL('/users/login', env.apiUrl), {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(credentialsFor(role)),
  });
  if (response.status !== 200) {
    // The body is only { error: 'Unauthorized' } or field errors; the request (with the password) is never included.
    throw new Error(
      `Refreshing the saved "${role}" login failed: POST /users/login returned ${response.status} (expected 200). Body: ${await response.text()}`,
    );
  }
  return ((await response.json()) as LoginResponse).access_token;
}

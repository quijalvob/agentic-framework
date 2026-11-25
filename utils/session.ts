import fs from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import type { BrowserContextOptions, Page } from '@playwright/test';
import type { LoginResponse } from './api/types';
import { credentialsFor, env, STORAGE_STATE, type Role } from './env';
import { decodeJwtPayload, type ToolshopJwtClaims } from './jwt';

/** localStorage key where the Toolshop app keeps the JWT. */
export const AUTH_TOKEN_KEY = 'auth-token';

/** sessionStorage flag that marks "the token was planted in this tab" (see loginWithToken). */
const TOKEN_PLANTED_FLAG = 'qa-auth-token-planted';

const APP_ORIGIN = new URL(env.baseUrl).origin;

/**
 * Log the browser in with an API access_token, without the login UI (AUTH-TC-009 pattern):
 *
 *   const token = await usersApi.loginForToken({ email, password });
 *   await loginWithToken(page, token);
 *   await page.goto('/');
 *
 * Call it before the first navigation. The token is written to localStorage before the app's
 * scripts run on the first page load of the app origin in this tab, and only then (ADR 012): a
 * sessionStorage flag stops later loads from writing it again. So after Sign out, an expiry refresh
 * or the app clearing the token, a reload or Back shows the app's real state. Safe in tests that log out.
 */
export async function loginWithToken(page: Page, accessToken: string): Promise<void> {
  await page.addInitScript(
    ([key, value, origin, flag]) => {
      if (window.location.origin !== origin) return;
      if (window.sessionStorage.getItem(flag) !== null) return;
      window.sessionStorage.setItem(flag, '1');
      window.localStorage.setItem(key, value);
    },
    [AUTH_TOKEN_KEY, accessToken, APP_ORIGIN, TOKEN_PLANTED_FLAG] as const,
  );
}

/**
 * Write `accessToken` into localStorage of the page that is open now (AUTH-TC-030 step 2:
 * "Store <token> in localStorage", then reload). The page must already show the app.
 * To log in before the first navigation, use `loginWithToken` instead.
 */
export async function storeAuthToken(page: Page, accessToken: string): Promise<void> {
  requireAppOrigin(page, 'storeAuthToken');
  await page.evaluate(([key, value]) => window.localStorage.setItem(key, value), [AUTH_TOKEN_KEY, accessToken] as const);
}

/**
 * The app's token in localStorage of the page that is open now, or null when there is none.
 * The app writes and removes it asynchronously, so poll it:
 *
 *   await expect.poll(() => readAuthToken(page)).toBeNull();
 *   await expect.poll(() => readAuthToken(page)).toBe(token);
 *
 * A navigation in progress is waited out (up to 3 attempts), because `expect.poll` does not retry
 * when the callback throws. Never log or attach the returned token.
 */
export async function readAuthToken(page: Page): Promise<string | null> {
  for (let attempt = 1; ; attempt++) {
    requireAppOrigin(page, 'readAuthToken');
    try {
      return await page.evaluate((key) => window.localStorage.getItem(key), AUTH_TOKEN_KEY);
    } catch (error) {
      const navigating = error instanceof Error && /Execution context was destroyed|navigat/i.test(error.message);
      if (!navigating || attempt >= 3) throw error;
      await page.waitForLoadState('domcontentloaded');
    }
  }
}

function requireAppOrigin(page: Page, helper: string): void {
  const url = page.url();
  const origin = url.startsWith('http') ? new URL(url).origin : url;
  if (origin !== APP_ORIGIN) {
    throw new Error(
      `${helper}: the page is on "${origin}", not the app (${APP_ORIGIN}). localStorage of the app can only be read or written while the page shows the app; navigate first.`,
    );
  }
}

/**
 * Test timeout for a test that waits out a real token expiry (AUTH-TC-028, ADR 012). Set it as the
 * first line of the test: `test.setTimeout(TOKEN_EXPIRY_TEST_TIMEOUT_MS);`.
 * 8 minutes = 300 s token lifetime + 10 s margin + the test's other steps on a slow shared demo.
 */
export const TOKEN_EXPIRY_TEST_TIMEOUT_MS = 8 * 60_000;

/** Longest wait waitForTokenExpiry accepts: one token lifetime (300 s) plus 60 s of slack. */
const MAX_EXPIRY_WAIT_MS = 360_000;

/**
 * Resolve once the token's `exp` claim plus `marginSeconds` has passed on this machine's clock
 * (AUTH-TC-028 step 2: "Wait until <exp> + 10 seconds"). Toolshop checks `exp` on the server, so the
 * browser clock can't be faked; the test really waits (about 5 minutes for a fresh token).
 *
 * This is the only sanctioned fixed wait (ADR 012). It is not a guess: it ends at a deadline read
 * from the token. Resolves at once when the deadline has already passed. Throws when the deadline is
 * more than 6 minutes away (not a 5-minute Toolshop token, or this machine's clock is wrong).
 * The margin also covers a small difference between this machine's clock and the server's.
 */
export async function waitForTokenExpiry(accessToken: string, { marginSeconds = 10 } = {}): Promise<void> {
  const { exp } = decodeJwtPayload<ToolshopJwtClaims>(accessToken);
  const waitMs = (exp + marginSeconds) * 1000 - Date.now();
  if (waitMs > MAX_EXPIRY_WAIT_MS) {
    throw new Error(
      `waitForTokenExpiry: exp + ${marginSeconds} s is ${Math.round(waitMs / 1000)} s away (at most ${MAX_EXPIRY_WAIT_MS / 1000} s expected). Check the token and this machine's clock.`,
    );
  }
  if (waitMs > 0) await sleep(waitMs);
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

  const entry = state.origins
    .find((origin) => origin.origin === APP_ORIGIN)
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

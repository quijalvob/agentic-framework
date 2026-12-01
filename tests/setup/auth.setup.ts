import { expect, test as setup } from '../../fixtures';
import { credentialsFor, STORAGE_STATE, type Role } from '../../utils/env';
import { trackApiCalls } from '../../utils/network';
import { AUTH_TOKEN_KEY } from '../../utils/session';

/**
 * Logs in once per role through the login page and saves .auth/<role>.json.
 * Credentials come from .env (utils/env.ts). The setup project records no trace,
 * so typed credentials never end up in test-results/.
 */
const ROLES: Role[] = ['customer', 'admin'];

/**
 * How long the app may take to load the user after login (ADR 004, amendment 2026-12-01).
 * Longer than the 5 s expect default because CI runners reach the shared demo over a slower
 * network. It only costs time when the profile is late; a rejection still fails at once with its status.
 */
const PROFILE_LOAD_TIMEOUT_MS = 15_000;

for (const role of ROLES) {
  setup(`authenticate as ${role}`, async ({ page, loginPage, navMenu }) => {
    const { email, password } = credentialsFor(role);

    await loginPage.goto();
    await loginPage.fillCredentials(email, password);
    // Started before the click so no call is missed. The first GET /users/me after login returns 401
    // (sent before the new token is used, ADR 006 amendment); a later 200 renders the user menu.
    const profileCalls = trackApiCalls(page, 'GET', '/users/me');
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status(), `POST /users/login for the ${role} account in .env`).toBe(200);

    // On failure this shows the status of the last finished call (e.g. 403, 429), or null when
    // no call finished (none sent, or every call failed or was aborted).
    await expect
      .poll(async () => (await profileCalls.lastResponse())?.status() ?? null, {
        message: `GET /users/me after login for the ${role} account`,
        timeout: PROFILE_LOAD_TIMEOUT_MS,
      })
      .toBe(200);
    profileCalls.stop();

    await expect(navMenu.userMenuButton).toBeVisible();
    await page.waitForFunction((key) => window.localStorage.getItem(key) !== null, AUTH_TOKEN_KEY);
    await page.context().storageState({ path: STORAGE_STATE[role] });
  });
}

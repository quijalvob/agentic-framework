import { expect, test as setup } from '../../fixtures';
import { credentialsFor, STORAGE_STATE, type Role } from '../../utils/env';
import { AUTH_TOKEN_KEY } from '../../utils/session';

/**
 * Logs in once per role through the login page and saves .auth/<role>.json.
 * Credentials come from .env (utils/env.ts). The setup project records no trace,
 * so typed credentials never end up in test-results/.
 */
const ROLES: Role[] = ['customer', 'admin'];

for (const role of ROLES) {
  setup(`authenticate as ${role}`, async ({ page, loginPage, navMenu }) => {
    const { email, password } = credentialsFor(role);

    await loginPage.goto();
    await loginPage.fillCredentials(email, password);
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status(), `POST /users/login for the ${role} account in .env`).toBe(200);

    await expect(navMenu.userMenuButton).toBeVisible();
    await page.waitForFunction((key) => window.localStorage.getItem(key) !== null, AUTH_TOKEN_KEY);
    await page.context().storageState({ path: STORAGE_STATE[role] });
  });
}

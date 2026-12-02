import { expect, test } from '../../fixtures';
import { AccountPage, ForgotPasswordPage, LoginPage, ProfilePage, RegisterPage } from '../../pages';
import type { ErrorBody, MessageBody } from '../../utils/api';
import { caseMeta } from '../../utils/allure';
import { relativeDateWindow } from '../../utils/dates';
import { recordDialogs } from '../../utils/dialogs';
import { env } from '../../utils/env';
import { buildRegisterPayload, uniqueEmail } from '../../utils/factories';
import { decodeJwtPayload, type ToolshopJwtClaims } from '../../utils/jwt';
import { ofLength, urlEndsWith } from '../../utils/matchers';
import { trackApiCalls, waitForApiResponse } from '../../utils/network';
import {
  loginWithToken,
  readAuthToken,
  storeAuthToken,
  TOKEN_EXPIRY_TEST_TIMEOUT_MS,
  waitForTokenExpiry,
} from '../../utils/session';
import { appTexts, displayName, injection, loginData, registrationData } from '../../utils/test-data';

/**
 * Login, logout and session (/auth/login, nav menu, customer routes), UI cases.
 * Source of truth: docs/test-cases/csv/login.csv. API cases are in login.api.spec.ts.
 * Test data and expected app texts come from test-data/ through utils/ (ADR 015).
 *
 * Every account is a throwaway account created by the test (ADR 007, ADR 012). No case uses the
 * .env demo credentials, so the trace-off rule of conventions section 9 does not apply.
 */

const LOGIN_URL = urlEndsWith(LoginPage.path);
const ACCOUNT_URL = urlEndsWith(AccountPage.path);
const PROFILE_URL = urlEndsWith(ProfilePage.path);
const FORGOT_PASSWORD_URL = urlEndsWith(ForgotPasswordPage.path);
const REGISTER_URL = urlEndsWith(RegisterPage.path);
/** AUTH-TC-038: the redirect_uri is the API's Google callback (host from API_URL). */
const GOOGLE_CALLBACK_URL = new URL(loginData.googleOAuth.callbackPath, env.apiUrl).href;

const { wrongPassword } = loginData;
const loginTexts = appTexts.loginPage;
const userMenuTexts = appTexts.navMenu.userMenu;
const person = registrationData.person;
const userName = displayName(person);
const cases = loginData.cases;

test('AUTH-TC-019 Three consecutive wrong passwords lock the account and the correct password is then refused in the login UI', { tag: ['@regression', '@ui', '@security', '@negative'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, loginPage, usersApi }) => {
  // Register plus four UI login calls on the shared demo; API calls took up to 17 s in parallel runs
  // (signup review), so the 30 s default test timeout is too tight.
  test.slow();
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();

  await test.step('Precondition: account A exists and /auth/login is open', async () => {
    await usersApi.createAccount(account);
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(account.email);
    await expect(loginPage.email).toHaveValue(account.email);
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(wrongPassword);
    await expect(loginPage.password).toHaveValue(ofLength(wrongPassword.length));
  });

  for (const action of [
    "Click button 'Login' (data-test login-submit)",
    "Click button 'Login' (data-test login-submit) again without changing the fields",
    "Click button 'Login' (data-test login-submit) again without changing the fields",
  ]) {
    await test.step(action, async () => {
      const response = await loginPage.submitAndWaitForResponse();
      expect(response.status()).toBe(401);
      await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
      await expect(page).toHaveURL(LOGIN_URL);
    });
  }

  await test.step("Replace the value of textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(account.password);
    await expect(loginPage.password).toHaveValue(ofLength(account.password.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(423);
    const body = (await response.json()) as ErrorBody;
    expect(body.error).toBe(appTexts.usersApi.accountLocked);
    await expect(loginPage.loginError).toHaveText(appTexts.usersApi.accountLocked);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });
});

test('AUTH-TC-021 A wrong password for an existing account and an unknown email show the same login error', { tag: ['@regression', '@ui', '@security', '@negative'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, loginPage, usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  const unknownEmail = uniqueEmail();

  await test.step('Precondition: account A exists and /auth/login is open', async () => {
    await usersApi.createAccount(account);
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(account.email);
    await expect(loginPage.email).toHaveValue(account.email);
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(wrongPassword);
    await expect(loginPage.password).toHaveValue(ofLength(wrongPassword.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });

  await test.step("Replace the value of textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(unknownEmail);
    await expect(loginPage.email).toHaveValue(unknownEmail);
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });
});

test('AUTH-TC-022 Sign out removes the token, returns to login and the Back button shows no account data', { tag: ['@smoke', '@regression', '@ui'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, usersApi, accountPage, loginPage, navMenu }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();

  await test.step('Precondition: account A exists and the browser is logged in with its token (not through the UI)', async () => {
    await usersApi.createAccount(account);
    const token = await usersApi.loginForToken({ email: account.email, password: account.password });
    await loginWithToken(page, token);
  });

  await test.step('Navigate to /account', async () => {
    // Readiness wait only: the user menu renders from GET /users/me (ADR 006 amendment).
    const userLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    await accountPage.goto();
    await expect(accountPage.heading).toBeVisible();
    await userLoaded;
    await expect(navMenu.userMenuButton).toHaveText(userName);
  });

  await test.step('Click button nav-menu (data-test nav-menu)', async () => {
    await navMenu.userMenuButton.click();
    await expect(navMenu.signOutLink).toBeVisible();
  });

  await test.step("Click link 'Sign out' (data-test nav-sign-out)", async () => {
    await navMenu.signOutLink.click();
    await expect(page).toHaveURL(LOGIN_URL);
    await expect(loginPage.heading).toBeVisible();
    await expect(navMenu.signInLink).toBeVisible();
    await expect(navMenu.userMenuButton).toHaveCount(0);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });

  await test.step('Press the browser Back button', async () => {
    // Back opens /account first, which then redirects to /auth/login (confirmed live). Readiness wait only:
    // the redirect follows GET /users/me (401) and GET /users/refresh, which took longer than 5 s on the shared demo.
    const redirectDecided = waitForApiResponse(page, 'GET', '/users/refresh');
    await page.goBack();
    await redirectDecided;
    await expect(page).toHaveURL(LOGIN_URL);
    await expect(loginPage.heading).toBeVisible();
    await expect(accountPage.heading).toBeHidden();
    await expect(page.getByText(userName)).toHaveCount(0);
    await expect(navMenu.signInLink).toBeVisible();
  });
});

test('AUTH-TC-023 A token captured before Sign out is rejected by the API after Sign out', { tag: ['@regression', '@ui', '@security'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, usersApi, accountPage, navMenu }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  let token = '';

  await test.step('Precondition: account A exists and the browser is logged in with its token (not through the UI)', async () => {
    await usersApi.createAccount(account);
    token = await usersApi.loginForToken({ email: account.email, password: account.password });
    await loginWithToken(page, token);
  });

  await test.step('Navigate to /account', async () => {
    await accountPage.goto();
    await expect(accountPage.heading).toBeVisible();
    await expect.poll(() => readAuthToken(page)).toBe(token);
  });

  await test.step('Click button nav-menu (data-test nav-menu)', async () => {
    await navMenu.userMenuButton.click();
    await expect(navMenu.signOutLink).toBeVisible();
  });

  await test.step("Click link 'Sign out' (data-test nav-sign-out)", async () => {
    await navMenu.signOutLink.click();
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me(token);
    expect(response.status()).toBe(401);
    const body = (await response.json()) as MessageBody;
    expect(body.message).toBe(appTexts.usersApi.unauthorized);
  });
});

/**
 * AUTH-TC-024 variants (ADR 008): the CSV letters, one customer route each (login.json, routes from
 * pages/routes.ts). Readiness wait in the test: an anonymous customer route redirects to /auth/login
 * only after GET /users/me (401) and GET /users/refresh (500 today, AUTH-TC-026 step 5) have returned.
 * Both took longer than 5 s on the shared demo (repeat run 2026-12-01), so the URL is asserted after that call.
 */
for (const variant of cases['AUTH-TC-024'].variants) {
  test(`AUTH-TC-024 (${variant.key}) Customer routes opened anonymously redirect to the login page: ${variant.label}`, { tag: ['@regression', '@ui', '@security'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, loginPage, navMenu }) => {
    await test.step('Navigate to the customer route', async () => {
      const redirectDecided = waitForApiResponse(page, 'GET', '/users/refresh');
      await page.goto(variant.path);
      await redirectDecided;
      await expect(page).toHaveURL(LOGIN_URL);
      await expect(loginPage.heading).toBeVisible();
      await expect(navMenu.signInLink).toBeVisible();
      await expect(navMenu.userMenuButton).toHaveCount(0);
    });
  });
}

test('AUTH-TC-028 An expired session token is rejected by the API and refreshed on the next navigation', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, usersApi, accountPage, profilePage, navMenu }) => {
  // Waits out the real 5-minute token lifetime (ADR 012). Run it on its own, never with --repeat-each.
  test.setTimeout(TOKEN_EXPIRY_TEST_TIMEOUT_MS);
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  let token = '';
  let exp = 0;

  await test.step('Precondition: account A exists and the browser is logged in with its token (not through the UI)', async () => {
    await usersApi.createAccount(account);
    token = await usersApi.loginForToken({ email: account.email, password: account.password });
    exp = decodeJwtPayload<ToolshopJwtClaims>(token).exp;
    await loginWithToken(page, token);
  });

  await test.step('Navigate to /account', async () => {
    // Readiness wait only: the user menu renders from GET /users/me (ADR 006 amendment).
    const userLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    await accountPage.goto();
    await expect(accountPage.heading).toBeVisible();
    await userLoaded;
    await expect(navMenu.userMenuButton).toHaveText(userName);
  });

  await test.step('Stay on /account until the current UTC time is past <exp>', async () => {
    await waitForTokenExpiry(token);
    await expect(page).toHaveURL(ACCOUNT_URL);
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me(token);
    expect(response.status()).toBe(401);
    const body = (await response.json()) as MessageBody;
    expect(body.message).toBe(appTexts.usersApi.unauthorized);
  });

  await test.step('Click button nav-menu (data-test nav-menu)', async () => {
    await navMenu.userMenuButton.click();
    await expect(navMenu.myProfileLink).toBeVisible();
  });

  await test.step("Click link 'My profile' (data-test nav-my-profile)", async () => {
    const refresh = waitForApiResponse(page, 'GET', '/users/refresh');
    await navMenu.myProfileLink.click();
    expect((await refresh).status()).toBe(200);
    await expect(page).toHaveURL(PROFILE_URL);
    await expect(profilePage.heading).toBeVisible();
    await expect(profilePage.firstName).toHaveValue(person.firstName);
    await expect
      .poll(async () => {
        const current = await readAuthToken(page);
        return current !== null && current !== token;
      }, { message: 'auth-token is replaced by a new token' })
      .toBe(true);
    const newToken = (await readAuthToken(page)) ?? '';
    expect(decodeJwtPayload<ToolshopJwtClaims>(newToken).exp).toBeGreaterThan(exp);
    await expect(navMenu.signInLink).toHaveCount(0);
  });
});

test('AUTH-TC-029 Submitting the empty login form shows both required messages and sends no request', { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, loginPage }) => {
  await test.step('Navigate to /auth/login', async () => {
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.submitButton).toBeVisible();
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const loginCalls = trackApiCalls(page, 'POST', '/users/login');
    await loginPage.submitButton.click();
    await expect(loginPage.emailError).toHaveText(loginTexts.required.email);
    await expect(loginPage.passwordError).toHaveText(loginTexts.required.password);
    await expect(page).toHaveURL(LOGIN_URL);
    expect(loginCalls.requests).toHaveLength(0);
  });
});

test('AUTH-TC-030 The navigation shows Sign in to anonymous users and the customer menu to a logged-in customer', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, usersApi, navMenu }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  let token = '';

  await test.step('Precondition: account A exists and <token> is its access_token', async () => {
    await usersApi.createAccount(account);
    token = await usersApi.loginForToken({ email: account.email, password: account.password });
  });

  await test.step('Navigate to /', async () => {
    await page.goto('/');
    await expect(navMenu.signInLink).toBeVisible();
    await expect(navMenu.signInLink).toHaveText(appTexts.navMenu.signIn);
    await expect(navMenu.userMenuButton).toHaveCount(0);
  });

  await test.step('Store <token> in localStorage', async () => {
    await storeAuthToken(page, token);
    await expect.poll(() => readAuthToken(page)).toBe(token);
  });

  await test.step('Reload the page', async () => {
    // Readiness wait only: the user menu renders from GET /users/me (ADR 006 amendment).
    const userLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    await page.reload();
    await userLoaded;
    await expect(navMenu.userMenuButton).toHaveText(userName);
    await expect(navMenu.signInLink).toHaveCount(0);
  });

  await test.step('Click button nav-menu (data-test nav-menu)', async () => {
    await navMenu.userMenuButton.click();
    for (const [link, text] of [
      [navMenu.myAccountLink, userMenuTexts.myAccount],
      [navMenu.myFavoritesLink, userMenuTexts.myFavorites],
      [navMenu.myProfileLink, userMenuTexts.myProfile],
      [navMenu.myInvoicesLink, userMenuTexts.myInvoices],
      [navMenu.myMessagesLink, userMenuTexts.myMessages],
      [navMenu.signOutLink, userMenuTexts.signOut],
    ] as const) {
      await expect(link).toBeVisible();
      await expect(link).toHaveText(text);
    }
  });
});

test('AUTH-TC-031 Injection strings in the login form are blocked by the client or rejected with the generic error and never log in', { tag: ['@regression', '@ui', '@security', '@negative'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, loginPage }) => {
  const unknownEmail = uniqueEmail();
  const dialogs = recordDialogs(page);

  await test.step('Precondition: /auth/login is open', async () => {
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(injection.sqli);
    await expect(loginPage.email).toHaveValue(injection.sqli);
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(injection.sqli);
    await expect(loginPage.password).toHaveValue(ofLength(injection.sqli.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const loginCalls = trackApiCalls(page, 'POST', '/users/login');
    await loginPage.submitButton.click();
    await expect(loginPage.emailError).toHaveText(loginTexts.invalidEmailFormat);
    expect(loginCalls.requests).toHaveLength(0);
    await expect(page).toHaveURL(LOGIN_URL);
  });

  await test.step("Replace the value of textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(injection.sqlCommentEmail);
    await expect(loginPage.email).toHaveValue(injection.sqlCommentEmail);
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const loginCalls = trackApiCalls(page, 'POST', '/users/login');
    await loginPage.submitButton.click();
    await expect(loginPage.emailError).toHaveText(loginTexts.invalidEmailFormat);
    expect(loginCalls.requests).toHaveLength(0);
    await expect(page).toHaveURL(LOGIN_URL);
  });

  await test.step("Replace the value of textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(unknownEmail);
    await expect(loginPage.email).toHaveValue(unknownEmail);
    await expect(loginPage.emailError).toBeHidden();
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });

  await test.step("Replace the value of textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(injection.scriptTag);
    await expect(loginPage.password).toHaveValue(ofLength(injection.scriptTag.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
    expect(dialogs.messages).toEqual([]);
  });
});

/** AUTH-TC-032 variants (ADR 008), CSV letters (login.json). (a) and (b) are rejected on the client, (c) reaches the API. */
const TC032_TITLE = 'Password length on the login form: 1 and 2 characters are rejected on the client and 3 characters reach the API';

for (const variant of cases['AUTH-TC-032'].rejected) {
  test(`AUTH-TC-032 (${variant.key}) ${TC032_TITLE}: ${variant.label}`, { tag: ['@regression', '@ui', '@negative', '@boundary'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, loginPage }) => {
    const unknownEmail = uniqueEmail();

    await test.step('Precondition: /auth/login is open', async () => {
      await loginPage.goto();
      await expect(loginPage.heading).toBeVisible();
    });

    await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
      await loginPage.email.fill(unknownEmail);
      await expect(loginPage.email).toHaveValue(unknownEmail);
    });

    await test.step("Type into textbox 'Password *' (data-test password)", async () => {
      await loginPage.password.fill(variant.password);
      await expect(loginPage.password).toHaveValue(ofLength(variant.password.length));
    });

    await test.step("Click button 'Login' (data-test login-submit)", async () => {
      const loginCalls = trackApiCalls(page, 'POST', '/users/login');
      await loginPage.submitButton.click();
      await expect(loginPage.passwordError).toHaveText(loginTexts.passwordLengthInvalid);
      expect(loginCalls.requests).toHaveLength(0);
      await expect(page).toHaveURL(LOGIN_URL);
    });
  });
}

for (const variant of cases['AUTH-TC-032'].accepted) {
  test(`AUTH-TC-032 (${variant.key}) ${TC032_TITLE}: ${variant.label}`, { tag: ['@regression', '@ui', '@negative', '@boundary'], annotation: caseMeta({ priority: 'P3' }) }, async ({ loginPage }) => {
    const unknownEmail = uniqueEmail();

    await test.step('Precondition: /auth/login is open', async () => {
      await loginPage.goto();
      await expect(loginPage.heading).toBeVisible();
    });

    await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
      await loginPage.email.fill(unknownEmail);
      await expect(loginPage.email).toHaveValue(unknownEmail);
    });

    await test.step("Type into textbox 'Password *' (data-test password)", async () => {
      await loginPage.password.fill(variant.password);
      await expect(loginPage.password).toHaveValue(ofLength(variant.password.length));
    });

    await test.step("Click button 'Login' (data-test login-submit)", async () => {
      const response = await loginPage.submitAndWaitForResponse();
      await expect(loginPage.passwordError).toBeHidden();
      expect(response.status()).toBe(401);
      await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
    });
  });
}

/**
 * AUTH-TC-033 variants (ADR 008), CSV letters (login.json). (a) to (e) are rejected on the client.
 * (f) and (g) are accepted: a unique email (computed in the test) with the domain `b` (no top-level
 * domain, like a@b) or `b.c` (like a@b.c).
 */
const TC033_TITLE = 'Email format on the login form: malformed addresses are rejected on the client and addresses without a top-level domain are accepted';

for (const variant of cases['AUTH-TC-033'].rejected) {
  test(`AUTH-TC-033 (${variant.key}) ${TC033_TITLE}: ${variant.label}`, { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, loginPage }) => {
    await test.step('Precondition: /auth/login is open', async () => {
      await loginPage.goto();
      await expect(loginPage.heading).toBeVisible();
    });

    await test.step("Type into textbox 'Password *' (data-test password)", async () => {
      await loginPage.password.fill(wrongPassword);
      await expect(loginPage.password).toHaveValue(ofLength(wrongPassword.length));
    });

    await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
      await loginPage.email.fill(variant.email);
      await expect(loginPage.email).toHaveValue(variant.email);
    });

    await test.step("Click button 'Login' (data-test login-submit)", async () => {
      const loginCalls = trackApiCalls(page, 'POST', '/users/login');
      await loginPage.submitButton.click();
      await expect(loginPage.emailError).toHaveText(loginTexts.invalidEmailFormat);
      expect(loginCalls.requests).toHaveLength(0);
      await expect(page).toHaveURL(LOGIN_URL);
    });
  });
}

for (const variant of cases['AUTH-TC-033'].accepted) {
  test(`AUTH-TC-033 (${variant.key}) ${TC033_TITLE}: ${variant.label}`, { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P3' }) }, async ({ loginPage }) => {
    const email = uniqueEmail({ domain: variant.domain });

    await test.step('Precondition: /auth/login is open', async () => {
      await loginPage.goto();
      await expect(loginPage.heading).toBeVisible();
    });

    await test.step("Type into textbox 'Password *' (data-test password)", async () => {
      await loginPage.password.fill(wrongPassword);
      await expect(loginPage.password).toHaveValue(ofLength(wrongPassword.length));
    });

    await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
      await loginPage.email.fill(email);
      await expect(loginPage.email).toHaveValue(email);
    });

    await test.step("Click button 'Login' (data-test login-submit)", async () => {
      const response = await loginPage.submitAndWaitForResponse();
      await expect(loginPage.emailError).toBeHidden();
      expect(response.status()).toBe(401);
      await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
    });
  });
}

test('AUTH-TC-034 Login accepts the registered email typed in upper case', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, usersApi, loginPage, accountPage, navMenu }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  const upperCaseEmail = account.email.toUpperCase();

  await test.step('Precondition: account A exists and /auth/login is open', async () => {
    await usersApi.createAccount(account);
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(upperCaseEmail);
    await expect(loginPage.email).toHaveValue(upperCaseEmail);
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(account.password);
    await expect(loginPage.password).toHaveValue(ofLength(account.password.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    // Readiness wait only: after a UI login the first GET /users/me returns 401; the 200 renders the menu.
    const userLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(ACCOUNT_URL);
    await expect(accountPage.heading).toBeVisible();
    await userLoaded;
    await expect(navMenu.userMenuButton).toHaveText(userName);
  });
});

test('AUTH-TC-035 A stored token that the API rejects before it expires still leaves Sign in in the navigation and is cleared', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, usersApi, navMenu }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  let token = '';

  await test.step('Precondition: account A exists and <token> is its access_token, invalidated by GET /users/logout', async () => {
    await usersApi.createAccount(account);
    token = await usersApi.loginForToken({ email: account.email, password: account.password });
    const logout = await usersApi.logout(token);
    expect(logout.status(), 'precondition: GET /users/logout').toBe(200);
  });

  await test.step('Navigate to /', async () => {
    await page.goto('/');
    await expect(navMenu.signInLink).toBeVisible();
    await expect(navMenu.signInLink).toHaveText(appTexts.navMenu.signIn);
    await expect(navMenu.userMenuButton).toHaveCount(0);
  });

  await test.step('Store <token> in localStorage', async () => {
    await storeAuthToken(page, token);
    await expect.poll(() => readAuthToken(page)).toBe(token);
  });

  await test.step('Navigate to /', async () => {
    const me = waitForApiResponse(page, 'GET', '/users/me');
    await page.goto('/');
    expect((await me).status()).toBe(401);
    await expect(navMenu.signInLink).toBeVisible();
    await expect(navMenu.userMenuButton).toHaveCount(0);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });
});

test('AUTH-TC-036 Logging in after being redirected from a protected page lands on the account overview', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, usersApi, loginPage, accountPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  const { protectedRoute } = cases['AUTH-TC-036'];

  await test.step('Precondition: account A exists', async () => {
    await usersApi.createAccount(account);
  });

  await test.step('Navigate to /account/invoices', async () => {
    // Readiness wait only, as in AUTH-TC-024.
    const redirectDecided = waitForApiResponse(page, 'GET', '/users/refresh');
    await page.goto(protectedRoute);
    await redirectDecided;
    await expect(page).toHaveURL(LOGIN_URL);
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(account.email);
    await expect(loginPage.email).toHaveValue(account.email);
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(account.password);
    await expect(loginPage.password).toHaveValue(ofLength(account.password.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(ACCOUNT_URL);
    await expect(accountPage.heading).toBeVisible();
  });
});

test('AUTH-TC-037 The Forgot your Password and Register your account links on the login page open their pages', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, loginPage, forgotPasswordPage, registerPage }) => {
  await test.step('Navigate to /auth/login', async () => {
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Click link 'Forgot your Password?' (data-test forgot-password-link)", async () => {
    await loginPage.forgotPasswordLink.click();
    await expect(page).toHaveURL(FORGOT_PASSWORD_URL);
    await expect(forgotPasswordPage.heading).toBeVisible();
    await expect(forgotPasswordPage.email).toBeVisible();
    await expect(forgotPasswordPage.submitButton).toHaveValue(appTexts.forgotPasswordPage.submitValue);
  });

  await test.step('Navigate to /auth/login', async () => {
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Click link 'Register your account' (data-test register-link)", async () => {
    await loginPage.registerLink.click();
    await expect(page).toHaveURL(REGISTER_URL);
    await expect(registerPage.heading).toBeVisible();
  });
});

test('AUTH-TC-038 The Sign in with Google button has an accessible name and opens the Google OAuth sign-in in a popup', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P4' }) }, async ({ page, loginPage }) => {
  const oauth = loginData.googleOAuth;

  await test.step('Navigate to /auth/login', async () => {
    await loginPage.goto();
    await expect(loginPage.googleSignInButton).toBeVisible();
  });

  await test.step("Click button 'Sign in with Google'", async () => {
    // Nothing reaches Google (ADR 013): the popup's redirect target is read from the API's answer.
    const attempt = await loginPage.openGoogleSignIn();
    expect(attempt.redirectUrl).not.toBeNull();
    const redirect = new URL(attempt.redirectUrl ?? '');
    expect(redirect.host).toBe(oauth.host);
    expect(redirect.searchParams.get('redirect_uri')).toBe(GOOGLE_CALLBACK_URL);
    expect(redirect.searchParams.get('response_type')).toBe(oauth.responseType);
    // The OAuth scope parameter is a space-separated list (RFC 6749, section 3.3).
    expect((redirect.searchParams.get('scope') ?? '').split(' ')).toEqual(
      expect.arrayContaining([...oauth.scopes]),
    );
    await expect(page).toHaveURL(LOGIN_URL);
  });
});

test('AUTH-TC-039 The password show/hide button has an accessible name and works by keyboard and the login error is announced', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P4' }) }, async ({ page, loginPage }) => {
  const unknownEmail = uniqueEmail();

  await test.step('Precondition: /auth/login is open', async () => {
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(wrongPassword);
    await expect(loginPage.password).toHaveAttribute('type', 'password');
  });

  await test.step('Press key Tab', async () => {
    await loginPage.password.press('Tab');
    await expect(loginPage.passwordToggle).toBeFocused();
    await expect(loginPage.passwordToggle).toHaveAccessibleName(/\S/);
  });

  await test.step('Press key Enter', async () => {
    await page.keyboard.press('Enter');
    await expect(loginPage.password).toHaveAttribute('type', 'text');
  });

  await test.step('Press key Enter', async () => {
    await page.keyboard.press('Enter');
    await expect(loginPage.password).toHaveAttribute('type', 'password');
  });

  await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(unknownEmail);
    await expect(loginPage.email).toHaveValue(unknownEmail);
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveAttribute('aria-live', 'assertive');
    await expect(loginPage.loginError).toHaveText(loginTexts.invalidCredentials);
  });
});

test('AUTH-TC-040 Opening /auth/login while logged in redirects to the account area', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P4' }) }, async ({ page, usersApi, loginPage, accountPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();

  await test.step('Precondition: account A exists and the browser is logged in with its token (not through the UI)', async () => {
    await usersApi.createAccount(account);
    const token = await usersApi.loginForToken({ email: account.email, password: account.password });
    await loginWithToken(page, token);
  });

  await test.step('Navigate to /auth/login', async () => {
    await loginPage.goto();
    await expect(page).toHaveURL(ACCOUNT_URL);
    await expect(accountPage.heading).toBeVisible();
    await expect(loginPage.form).toBeHidden();
  });
});

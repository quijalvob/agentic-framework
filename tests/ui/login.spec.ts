import { expect, test } from '../../fixtures';
import { AccountPage, ForgotPasswordPage, LoginPage, ProfilePage } from '../../pages';
import type { ErrorBody, MessageBody } from '../../utils/api';
import { caseMeta } from '../../utils/allure';
import { relativeDateWindow } from '../../utils/dates';
import { recordDialogs } from '../../utils/dialogs';
import { env } from '../../utils/env';
import { buildRegisterPayload, registrationData, uniqueEmail } from '../../utils/factories';
import { decodeJwtPayload, type ToolshopJwtClaims } from '../../utils/jwt';
import { trackApiCalls, waitForApiResponse } from '../../utils/network';
import {
  loginWithToken,
  readAuthToken,
  storeAuthToken,
  TOKEN_EXPIRY_TEST_TIMEOUT_MS,
  waitForTokenExpiry,
} from '../../utils/session';

/**
 * Login, logout and session (/auth/login, nav menu, customer routes), UI cases.
 * Source of truth: docs/test-cases/csv/login.csv. API cases are in login.api.spec.ts.
 *
 * Every account is a throwaway account created by the test (ADR 007, ADR 012). No case uses the
 * .env demo credentials, so the trace-off rule of conventions section 9 does not apply.
 */

const LOGIN_URL = new RegExp(`${LoginPage.path}$`);
const ACCOUNT_URL = new RegExp(`${AccountPage.path}$`);
const PROFILE_URL = new RegExp(`${ProfilePage.path}$`);
const FORGOT_PASSWORD_URL = new RegExp(`${ForgotPasswordPage.path}$`);
const REGISTER_URL = /\/auth\/register$/;
/** AUTH-TC-038: redirect_uri=https://api.practicesoftwaretesting.com/auth/cb/google/ (host from API_URL). */
const GOOGLE_CALLBACK_URL = new URL('/auth/cb/google/', env.apiUrl).href;

const WRONG_PASSWORD = 'wrongpass1';
const INVALID_CREDENTIALS = 'Invalid email or password';
const ACCOUNT_LOCKED = 'Account locked, too many failed attempts. Please contact the administrator.';
const INVALID_EMAIL_FORMAT = 'Email format is invalid';
/** <sqli>: the 11-character string ' OR '1'='1 */
const SQLI = "' OR '1'='1";
/** The 7-character string admin'-- */
const SQL_COMMENT_EMAIL = "admin'--";
/** 25 characters */
const SCRIPT_TAG = '<script>alert(1)</script>';
const USER_NAME = `${registrationData.person.firstName} ${registrationData.person.lastName}`;

/** "Textbox 'Password *' contains N characters" */
function ofLength(length: number): RegExp {
  return new RegExp(`^.{${length}}$`);
}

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
    await loginPage.password.fill(WRONG_PASSWORD);
    await expect(loginPage.password).toHaveValue(ofLength(10));
  });

  for (const action of [
    "Click button 'Login' (data-test login-submit)",
    "Click button 'Login' (data-test login-submit) again without changing the fields",
    "Click button 'Login' (data-test login-submit) again without changing the fields",
  ]) {
    await test.step(action, async () => {
      const response = await loginPage.submitAndWaitForResponse();
      expect(response.status()).toBe(401);
      await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
      await expect(page).toHaveURL(LOGIN_URL);
    });
  }

  await test.step("Replace the value of textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(account.password);
    await expect(loginPage.password).toHaveValue(ofLength(9));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(423);
    const body = (await response.json()) as ErrorBody;
    expect(body.error).toBe(ACCOUNT_LOCKED);
    await expect(loginPage.loginError).toHaveText(ACCOUNT_LOCKED);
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
    await loginPage.password.fill(WRONG_PASSWORD);
    await expect(loginPage.password).toHaveValue(ofLength(10));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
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
    await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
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
    await expect(navMenu.userMenuButton).toHaveText(USER_NAME);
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
    await expect(page.getByText(USER_NAME)).toHaveCount(0);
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
    expect(body.message).toBe('Unauthorized');
  });
});

/**
 * AUTH-TC-024 variants (ADR 008): the CSV letters, one customer route each.
 * Readiness wait in the test: an anonymous customer route redirects to /auth/login only after
 * GET /users/me (401) and GET /users/refresh (500 today, AUTH-TC-026 step 5) have returned. Both took
 * longer than 5 s on the shared demo (repeat run 2026-12-01), so the URL is asserted after that call.
 */
const TC024_VARIANTS = [
  { key: 'a', path: '/account' },
  { key: 'b', path: '/account/profile' },
  { key: 'c', path: '/account/invoices' },
  { key: 'd', path: '/account/favorites' },
  { key: 'e', path: '/account/messages' },
] as const;

for (const variant of TC024_VARIANTS) {
  test(`AUTH-TC-024 (${variant.key}) Customer routes opened anonymously redirect to the login page: ${variant.path}`, { tag: ['@regression', '@ui', '@security'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, loginPage, navMenu }) => {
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
    await expect(navMenu.userMenuButton).toHaveText(USER_NAME);
  });

  await test.step('Stay on /account until the current UTC time is past <exp>', async () => {
    await waitForTokenExpiry(token);
    await expect(page).toHaveURL(ACCOUNT_URL);
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me(token);
    expect(response.status()).toBe(401);
    const body = (await response.json()) as MessageBody;
    expect(body.message).toBe('Unauthorized');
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
    await expect(profilePage.firstName).toHaveValue(registrationData.person.firstName);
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
    await expect(loginPage.emailError).toHaveText('Email is required');
    await expect(loginPage.passwordError).toHaveText('Password is required');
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
    await expect(navMenu.signInLink).toHaveText('Sign in');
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
    await expect(navMenu.userMenuButton).toHaveText(USER_NAME);
    await expect(navMenu.signInLink).toHaveCount(0);
  });

  await test.step('Click button nav-menu (data-test nav-menu)', async () => {
    await navMenu.userMenuButton.click();
    for (const [link, text] of [
      [navMenu.myAccountLink, 'My account'],
      [navMenu.myFavoritesLink, 'My favorites'],
      [navMenu.myProfileLink, 'My profile'],
      [navMenu.myInvoicesLink, 'My invoices'],
      [navMenu.myMessagesLink, 'My messages'],
      [navMenu.signOutLink, 'Sign out'],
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
    await loginPage.email.fill(SQLI);
    await expect(loginPage.email).toHaveValue(SQLI);
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(SQLI);
    await expect(loginPage.password).toHaveValue(ofLength(11));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const loginCalls = trackApiCalls(page, 'POST', '/users/login');
    await loginPage.submitButton.click();
    await expect(loginPage.emailError).toHaveText(INVALID_EMAIL_FORMAT);
    expect(loginCalls.requests).toHaveLength(0);
    await expect(page).toHaveURL(LOGIN_URL);
  });

  await test.step("Replace the value of textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(SQL_COMMENT_EMAIL);
    await expect(loginPage.email).toHaveValue(SQL_COMMENT_EMAIL);
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const loginCalls = trackApiCalls(page, 'POST', '/users/login');
    await loginPage.submitButton.click();
    await expect(loginPage.emailError).toHaveText(INVALID_EMAIL_FORMAT);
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
    await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
  });

  await test.step("Replace the value of textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(SCRIPT_TAG);
    await expect(loginPage.password).toHaveValue(ofLength(25));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect.poll(() => readAuthToken(page)).toBeNull();
    expect(dialogs.messages).toEqual([]);
  });
});

/** AUTH-TC-032 variants (ADR 008), CSV letters. (a) and (b) are rejected on the client, (c) reaches the API. */
const TC032_REJECTED_VARIANTS = [
  { key: 'a', password: 'a' },
  { key: 'b', password: 'ab' },
] as const;
const TC032_ACCEPTED_VARIANTS = [{ key: 'c', password: 'abc' }] as const;
const TC032_TITLE = 'Password length on the login form: 1 and 2 characters are rejected on the client and 3 characters reach the API';

for (const variant of TC032_REJECTED_VARIANTS) {
  test(`AUTH-TC-032 (${variant.key}) ${TC032_TITLE}: ${variant.password}`, { tag: ['@regression', '@ui', '@negative', '@boundary'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, loginPage }) => {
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
      await expect(loginPage.passwordError).toHaveText('Password length is invalid');
      expect(loginCalls.requests).toHaveLength(0);
      await expect(page).toHaveURL(LOGIN_URL);
    });
  });
}

for (const variant of TC032_ACCEPTED_VARIANTS) {
  test(`AUTH-TC-032 (${variant.key}) ${TC032_TITLE}: ${variant.password}`, { tag: ['@regression', '@ui', '@negative', '@boundary'], annotation: caseMeta({ priority: 'P3' }) }, async ({ loginPage }) => {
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
      await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
    });
  });
}

/** AUTH-TC-033 variants (ADR 008), CSV letters. (a) to (e) are rejected on the client. */
const TC033_REJECTED_VARIANTS = [
  { key: 'a', email: 'plainaddress' },
  { key: 'b', email: '@example.com' },
  { key: 'c', email: 'user@' },
  { key: 'd', email: 'user@@example.com' },
  { key: 'e', email: 'a b@example.com' },
] as const;
/**
 * (f) and (g) are accepted. They use a unique local part (computed in the test) with the domain
 * `b` (no top-level domain, like a@b) or `b.c` (like a@b.c).
 */
const TC033_ACCEPTED_VARIANTS = [
  { key: 'f', label: 'qa+<yyyymmddhhmmssSSS>@b', domain: 'b' },
  { key: 'g', label: 'qa+<yyyymmddhhmmssSSS>@b.c', domain: 'b.c' },
] as const;
const TC033_TITLE = 'Email format on the login form: malformed addresses are rejected on the client and addresses without a top-level domain are accepted';

for (const variant of TC033_REJECTED_VARIANTS) {
  test(`AUTH-TC-033 (${variant.key}) ${TC033_TITLE}: ${variant.email}`, { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, loginPage }) => {
    await test.step('Precondition: /auth/login is open', async () => {
      await loginPage.goto();
      await expect(loginPage.heading).toBeVisible();
    });

    await test.step("Type into textbox 'Password *' (data-test password)", async () => {
      await loginPage.password.fill(WRONG_PASSWORD);
      await expect(loginPage.password).toHaveValue(ofLength(10));
    });

    await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
      await loginPage.email.fill(variant.email);
      await expect(loginPage.email).toHaveValue(variant.email);
    });

    await test.step("Click button 'Login' (data-test login-submit)", async () => {
      const loginCalls = trackApiCalls(page, 'POST', '/users/login');
      await loginPage.submitButton.click();
      await expect(loginPage.emailError).toHaveText(INVALID_EMAIL_FORMAT);
      expect(loginCalls.requests).toHaveLength(0);
      await expect(page).toHaveURL(LOGIN_URL);
    });
  });
}

for (const variant of TC033_ACCEPTED_VARIANTS) {
  test(`AUTH-TC-033 (${variant.key}) ${TC033_TITLE}: ${variant.label}`, { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P3' }) }, async ({ loginPage }) => {
    const email = uniqueEmail().replace(/@example\.com$/, `@${variant.domain}`);

    await test.step('Precondition: /auth/login is open', async () => {
      await loginPage.goto();
      await expect(loginPage.heading).toBeVisible();
    });

    await test.step("Type into textbox 'Password *' (data-test password)", async () => {
      await loginPage.password.fill(WRONG_PASSWORD);
      await expect(loginPage.password).toHaveValue(ofLength(10));
    });

    await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
      await loginPage.email.fill(email);
      await expect(loginPage.email).toHaveValue(email);
    });

    await test.step("Click button 'Login' (data-test login-submit)", async () => {
      const response = await loginPage.submitAndWaitForResponse();
      await expect(loginPage.emailError).toBeHidden();
      expect(response.status()).toBe(401);
      await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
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
    await expect(loginPage.password).toHaveValue(ofLength(9));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    // Readiness wait only: after a UI login the first GET /users/me returns 401; the 200 renders the menu.
    const userLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(ACCOUNT_URL);
    await expect(accountPage.heading).toBeVisible();
    await userLoaded;
    await expect(navMenu.userMenuButton).toHaveText(USER_NAME);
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
    await expect(navMenu.signInLink).toHaveText('Sign in');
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

  await test.step('Precondition: account A exists', async () => {
    await usersApi.createAccount(account);
  });

  await test.step('Navigate to /account/invoices', async () => {
    // Readiness wait only, as in AUTH-TC-024.
    const redirectDecided = waitForApiResponse(page, 'GET', '/users/refresh');
    await page.goto('/account/invoices');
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
    await expect(loginPage.password).toHaveValue(ofLength(9));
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
    await expect(forgotPasswordPage.submitButton).toHaveValue('Set New Password');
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
  await test.step('Navigate to /auth/login', async () => {
    await loginPage.goto();
    await expect(loginPage.googleSignInButton).toBeVisible();
  });

  await test.step("Click button 'Sign in with Google'", async () => {
    // Nothing reaches Google (ADR 013): the popup's redirect target is read from the API's answer.
    const attempt = await loginPage.openGoogleSignIn();
    expect(attempt.redirectUrl).not.toBeNull();
    const redirect = new URL(attempt.redirectUrl ?? '');
    expect(redirect.host).toBe('accounts.google.com');
    expect(redirect.searchParams.get('redirect_uri')).toBe(GOOGLE_CALLBACK_URL);
    expect(redirect.searchParams.get('response_type')).toBe('code');
    expect((redirect.searchParams.get('scope') ?? '').split(' ')).toEqual(
      expect.arrayContaining(['openid', 'profile', 'email']),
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
    await loginPage.password.fill(WRONG_PASSWORD);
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
    await expect(loginPage.loginError).toHaveText(INVALID_CREDENTIALS);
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

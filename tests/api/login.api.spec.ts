import { expect, test } from '../../fixtures';
import type { ErrorBody, LoginResponse, MessageBody, UserProfile } from '../../utils/api';
import { caseMeta } from '../../utils/allure';
import { relativeDateWindow } from '../../utils/dates';
import { buildRegisterPayload, uniqueEmail } from '../../utils/factories';
import { decodeJwtPayload, tamperJwtSignature, type ToolshopJwtClaims } from '../../utils/jwt';
import { appTexts, injection, loginData, registrationData } from '../../utils/test-data';

/**
 * Login, logout and session (POST /users/login, GET /users/me, /users/logout, /users/refresh), API cases.
 * Source of truth: docs/test-cases/csv/login.csv. UI cases are in login.spec.ts.
 * Test data and expected app texts come from test-data/ through utils/ (ADR 015).
 *
 * Every account is a throwaway account created by the test (ADR 007, ADR 012). Tokens are never logged.
 */

const usersTexts = appTexts.usersApi;
const { wrongPassword } = loginData;
const person = registrationData.person;
const cases = loginData.cases;

test('AUTH-TC-020 POST /users/login locks an account after 3 consecutive failures and a successful login resets the count', { tag: ['@regression', '@api', '@security', '@boundary'], annotation: caseMeta({ priority: 'P1' }) }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  const wrong = { email: account.email, password: wrongPassword };
  const correct = { email: account.email, password: account.password };

  await test.step('Precondition: account A exists', async () => {
    await usersApi.createAccount(account);
  });

  // Steps 1 and 2: two consecutive failures (threshold - 1).
  for (let attempt = 1; attempt <= 2; attempt++) {
    await test.step('Send POST /users/login', async () => {
      const response = await usersApi.login(wrong);
      expect(response.status()).toBe(401);
      expect(((await response.json()) as ErrorBody).error).toBe(usersTexts.unauthorized);
    });
  }

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login(correct);
    expect(response.status()).toBe(200);
    const body = (await response.json()) as LoginResponse;
    expect(typeof body.access_token).toBe('string');
    expect(body.access_token).not.toBe('');
  });

  // Steps 4 to 6: three consecutive failures after the successful login.
  for (let attempt = 1; attempt <= 3; attempt++) {
    await test.step('Send POST /users/login', async () => {
      const response = await usersApi.login(wrong);
      expect(response.status()).toBe(401);
      expect(((await response.json()) as ErrorBody).error).toBe(usersTexts.unauthorized);
    });
  }

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login(correct);
    expect(response.status()).toBe(423);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.error).toBe(usersTexts.accountLocked);
    expect(body).not.toHaveProperty('access_token');
  });
});

test('AUTH-TC-025 POST /users/login returns a token for valid credentials and 401 for wrong, unknown, missing or injected input', { tag: ['@smoke', '@regression', '@api', '@negative'], annotation: caseMeta({ priority: 'P1' }) }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  const unknownEmail = uniqueEmail();

  await test.step('Precondition: account A exists', async () => {
    await usersApi.createAccount(account);
  });

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login({ email: account.email, password: account.password });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as LoginResponse;
    expect(typeof body.access_token).toBe('string');
    expect(body.access_token).not.toBe('');
    const claims = decodeJwtPayload<ToolshopJwtClaims>(body.access_token);
    expect(claims.role).toBe(usersTexts.customerRole);
    expect(claims.exp - claims.iat).toBe(loginData.tokenLifetimeSeconds);
  });

  // Steps 2 and 3: wrong password for account A, then an unknown email.
  for (const email of [account.email, unknownEmail]) {
    await test.step('Send POST /users/login', async () => {
      const response = await usersApi.login({ email, password: wrongPassword });
      expect(response.status()).toBe(401);
      const body = (await response.json()) as Record<string, unknown>;
      expect(body.error).toBe(usersTexts.unauthorized);
      expect(body).not.toHaveProperty('access_token');
    });
  }

  // Steps 4 to 6: {}, no password key, no email key.
  for (const credentials of [{}, { email: unknownEmail }, { password: wrongPassword }]) {
    await test.step('Send POST /users/login', async () => {
      const response = await usersApi.login(credentials);
      expect(response.status()).toBe(401);
      expect(((await response.json()) as ErrorBody).error).toBe(usersTexts.invalidLoginRequest);
    });
  }

  // Steps 7 to 9: injection strings.
  for (const credentials of [
    { email: injection.sqli, password: injection.sqli },
    { email: injection.sqlCommentEmail, password: wrongPassword },
    { email: injection.scriptTag, password: injection.scriptTag },
  ]) {
    await test.step('Send POST /users/login', async () => {
      const response = await usersApi.login(credentials);
      expect(response.status()).toBe(401);
      const body = (await response.json()) as Record<string, unknown>;
      expect(body.error).toBe(usersTexts.unauthorized);
      expect(body).not.toHaveProperty('access_token');
    });
  }
});

const TC026_TITLE = 'GET /users/logout invalidates the token and GET /users/refresh rejects missing or invalid tokens with 401';

test(`AUTH-TC-026 (steps 1-4) ${TC026_TITLE}`, { tag: ['@regression', '@api', '@security'], annotation: caseMeta({ priority: 'P2' }) }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload();
  let token = '';

  await test.step('Precondition: account A exists and <token> is its access_token', async () => {
    await usersApi.createAccount(account);
    token = await usersApi.loginForToken({ email: account.email, password: account.password });
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me(token);
    expect(response.status()).toBe(200);
    expect(((await response.json()) as UserProfile).email).toBe(account.email);
  });

  await test.step('Send GET /users/logout', async () => {
    const response = await usersApi.logout(token);
    expect(response.status()).toBe(200);
    expect(((await response.json()) as MessageBody).message).toBe(usersTexts.loggedOut);
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me(token);
    expect(response.status()).toBe(401);
    expect(((await response.json()) as MessageBody).message).toBe(usersTexts.unauthorized);
  });

  await test.step('Send GET /users/refresh', async () => {
    const response = await usersApi.refresh(token);
    expect(response.status()).toBe(401);
    expect(((await response.json()) as MessageBody).message).toBe(usersTexts.tokenNotValid);
  });
});

test(`AUTH-TC-026 (step 5) ${TC026_TITLE}`, { tag: ['@regression', '@api', '@security'], annotation: caseMeta({ priority: 'P2' }) }, async ({ usersApi }) => {
  await test.step('Send GET /users/refresh', async () => {
    const response = await usersApi.refresh();
    expect(response.status()).toBe(401);
  });
});

test('AUTH-TC-027 GET /users/me returns the own profile for a valid token and 401 without a token or with a tampered or malformed token', { tag: ['@regression', '@api', '@security'], annotation: caseMeta({ priority: 'P2' }) }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  let accountId = '';
  const account = buildRegisterPayload();
  let token = '';

  await test.step('Precondition: account A exists and <token> is its access_token', async () => {
    accountId = (await usersApi.createAccount(account)).id;
    token = await usersApi.loginForToken({ email: account.email, password: account.password });
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me();
    expect(response.status()).toBe(401);
    expect(((await response.json()) as MessageBody).message).toBe(usersTexts.unauthorized);
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me(token);
    expect(response.status()).toBe(200);
    const body = (await response.json()) as UserProfile;
    expect(body.id).toBe(accountId);
    expect(body.email).toBe(account.email);
    expect(body.first_name).toBe(person.firstName);
    expect(body.last_name).toBe(person.lastName);
    expect(body).not.toHaveProperty('password');
  });

  // Steps 3 and 4: a token with a broken signature, then a value that is not a JWT.
  for (const badToken of [tamperJwtSignature(token), cases['AUTH-TC-027'].malformedToken]) {
    await test.step('Send GET /users/me', async () => {
      const response = await usersApi.me(badToken);
      expect(response.status()).toBe(401);
      expect(((await response.json()) as MessageBody).message).toBe(usersTexts.unauthorized);
    });
  }
});

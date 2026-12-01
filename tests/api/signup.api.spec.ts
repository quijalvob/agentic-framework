import { expect, test } from '../../fixtures';
import type { FieldErrors, LoginResponse, MessageBody, PostcodeLookupResult, UserProfile, ValidationErrorBody } from '../../utils/api';
import { relativeDateWindow } from '../../utils/dates';
import { buildRegisterPayload, registrationData, stringOfLength, uniqueEmail } from '../../utils/factories';
import { decodeJwtPayload, type ToolshopJwtClaims } from '../../utils/jwt';

/**
 * Signup (customer registration), API cases. Source of truth: docs/test-cases/csv/signup.csv.
 * UI cases are in signup.spec.ts.
 */

const DUPLICATE_EMAIL = 'A customer with this email address already exists.';

test('AUTH-TC-003 POST /users/register ignores privileged fields and creates a plain customer', { tag: ['@regression', '@api', '@security'] }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const forgedId = '01aaaaaaaaaaaaaaaaaaaaaaaa';
  const payload = buildRegisterPayload({ first_name: 'Mass', last_name: 'Assign' });
  let createdId = '';
  let accessToken = '';

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({
      ...payload,
      role: 'admin',
      id: forgedId,
      enabled: false,
      totp_enabled: true,
      provider: 'google',
    });
    expect(response.status()).toBe(201);
    const body = (await response.json()) as Record<string, unknown>;
    expect(typeof body.id).toBe('string');
    expect(body.id).not.toBe(forgedId);
    expect(body).not.toHaveProperty('role');
    expect(body.email).toBe(payload.email);
    createdId = body.id as string;
  });

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login({ email: payload.email, password: payload.password });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as LoginResponse;
    expect(typeof body.access_token).toBe('string');
    expect(body.access_token).not.toBe('');
    accessToken = body.access_token;
    expect(decodeJwtPayload<ToolshopJwtClaims>(accessToken).role).toBe('user');
  });

  await test.step('Send GET /users/me', async () => {
    const response = await usersApi.me(accessToken);
    expect(response.status()).toBe(200);
    const body = (await response.json()) as UserProfile;
    expect(body.id).toBe(createdId);
    expect(body.totp_enabled).toBe(false);
    expect(body.provider).toBeNull();
  });

  await test.step('Send GET /users (admin-only user list)', async () => {
    const response = await usersApi.list(accessToken);
    expect(response.status()).toBe(403);
    const body = (await response.json()) as MessageBody;
    expect(body.message).toBe('Forbidden');
  });
});

test('AUTH-TC-004 POST /users/register rejects an existing email in exact, upper-case and space-padded form with 409', { tag: ['@regression', '@api', '@negative'] }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const payload = buildRegisterPayload({ first_name: 'Dup', last_name: 'Check' });

  await test.step('Precondition: the account exists', async () => {
    await usersApi.createAccount(payload);
  });

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register(payload);
    expect(response.status()).toBe(409);
    const body = (await response.json()) as FieldErrors;
    expect(body.email?.[0]).toBe(DUPLICATE_EMAIL);
  });

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({ ...payload, email: payload.email.toUpperCase() });
    expect(response.status()).toBe(409);
    const body = (await response.json()) as FieldErrors;
    expect(body.email?.[0]).toBe(DUPLICATE_EMAIL);
  });

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({ ...payload, email: ` ${payload.email} ` });
    expect(response.status()).toBe(409);
    const body = (await response.json()) as FieldErrors;
    expect(body.email?.[0]).toBe(DUPLICATE_EMAIL);
  });

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login({ email: payload.email, password: payload.password });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as LoginResponse;
    expect(typeof body.access_token).toBe('string');
    expect(body.access_token).not.toBe('');
  });
});

test('AUTH-TC-008 (steps 1-3) POST /users/register with missing or invalid fields returns 422 with per-field errors and creates nothing', { tag: ['@regression', '@api', '@negative'] }, async ({ usersApi }) => {
  const emailB = uniqueEmail();

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({});
    expect(response.status()).toBe(422);
    const body = (await response.json()) as FieldErrors;
    expect(body.first_name?.[0]).toBe('The first name field is required.');
    expect(body.last_name?.[0]).toBe('The last name field is required.');
    expect(body.email?.[0]).toBe('The email field is required.');
    expect(body.password?.[0]).toBe('The password field is required.');
  });

  await test.step('Send POST /users/register', async () => {
    const base = buildRegisterPayload({ email: emailB });
    const response = await usersApi.register({
      ...base,
      first_name: stringOfLength(41, 'A'),
      dob: '2000-13-01',
      address: { ...base.address, street: stringOfLength(71, 'S') },
    });
    expect(response.status()).toBe(422);
    const body = (await response.json()) as FieldErrors;
    expect(body['first_name']?.[0]).toBe('The first name field must not be greater than 40 characters.');
    expect(body['address.street']?.[0]).toBe('The address.street field must not be greater than 70 characters.');
    expect(body.dob).toEqual(
      expect.arrayContaining(['The dob field must be a valid date.', 'The dob field must match the format Y-m-d.']),
    );
  });

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login({ email: emailB, password: registrationData.password });
    expect(response.status()).toBe(401);
  });
});

test('AUTH-TC-008 (step 4) POST /users/register with missing or invalid fields returns 422 with per-field errors and creates nothing', { tag: ['@regression', '@api', '@negative'] }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const emailWithoutAt = uniqueEmail().replace('@', '');

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register(buildRegisterPayload({ email: emailWithoutAt }));
    expect(response.status()).toBe(422);
    const body = (await response.json()) as FieldErrors;
    expect(body).toHaveProperty('email');
  });
});

test('AUTH-TC-014 GET /postcode-lookup returns the address for a valid request and 422 for invalid input', { tag: ['@regression', '@api', '@negative'] }, async ({ postcodeApi }) => {
  await test.step('Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=42', async () => {
    const response = await postcodeApi.lookup({ country: 'NL', postcode: '1234AB', house_number: '42' });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as PostcodeLookupResult;
    for (const key of ['street', 'house_number', 'city', 'state', 'country', 'postcode']) {
      expect(body).toHaveProperty(key);
    }
    expect(body.house_number).toBe('42');
    expect(body.country).toBe('NL');
    expect(body.postcode).toBe('1234AB');
    for (const value of [body.street, body.city, body.state]) {
      expect(typeof value).toBe('string');
      expect(value.trim()).not.toBe('');
    }
  });

  await test.step('Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=1234567890', async () => {
    const response = await postcodeApi.lookup({ country: 'NL', postcode: '1234AB', house_number: '1234567890' });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as PostcodeLookupResult;
    expect(body.house_number).toBe('1234567890');
  });

  await test.step('Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=12345678901', async () => {
    const response = await postcodeApi.lookup({ country: 'NL', postcode: '1234AB', house_number: '12345678901' });
    expect(response.status()).toBe(422);
    const body = (await response.json()) as ValidationErrorBody;
    expect(body.message).toBe('The house number field must not be greater than 10 characters.');
    expect(body.errors?.house_number?.[0]).toBe('The house number field must not be greater than 10 characters.');
  });

  await test.step('Send GET /postcode-lookup?country=NL&postcode=ABCDE&house_number=42', async () => {
    const response = await postcodeApi.lookup({ country: 'NL', postcode: 'ABCDE', house_number: '42' });
    expect(response.status()).toBe(422);
    const body = (await response.json()) as ValidationErrorBody;
    expect(body.message).toBe('The postal code format is not valid for the selected country.');
  });
});

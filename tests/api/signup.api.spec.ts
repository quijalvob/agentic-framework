import { expect, test } from '../../fixtures';
import type { FieldErrors, LoginResponse, MessageBody, PostcodeLookupResult, UserProfile, ValidationErrorBody } from '../../utils/api';
import { caseMeta } from '../../utils/allure';
import { relativeDateWindow } from '../../utils/dates';
import { buildRegisterPayload, overMaxLength, payloadName, uniqueEmail } from '../../utils/factories';
import { decodeJwtPayload, type ToolshopJwtClaims } from '../../utils/jwt';
import { appTexts, registrationData, signupData } from '../../utils/test-data';

/**
 * Signup (customer registration), API cases. Source of truth: docs/test-cases/csv/signup.csv.
 * UI cases are in signup.spec.ts. Test data and expected app texts come from test-data/ through utils/ (ADR 015).
 */

const registerTexts = appTexts.usersApi.register;
const cases = signupData.cases;

test('AUTH-TC-003 POST /users/register ignores privileged fields and creates a plain customer', { tag: ['@regression', '@api', '@security'], annotation: caseMeta({ priority: 'P1' }) }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const { name, privilegedFields } = cases['AUTH-TC-003'];
  const payload = buildRegisterPayload(payloadName(name));
  let createdId = '';
  let accessToken = '';

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({ ...payload, ...privilegedFields });
    expect(response.status()).toBe(201);
    const body = (await response.json()) as Record<string, unknown>;
    expect(typeof body.id).toBe('string');
    expect(body.id).not.toBe(privilegedFields.id);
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
    expect(decodeJwtPayload<ToolshopJwtClaims>(accessToken).role).toBe(appTexts.usersApi.customerRole);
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
    expect(body.message).toBe(appTexts.usersApi.forbidden);
  });
});

test('AUTH-TC-004 POST /users/register rejects an existing email in exact, upper-case and space-padded form with 409', { tag: ['@regression', '@api', '@negative'], annotation: caseMeta({ priority: 'P2' }) }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const payload = buildRegisterPayload(payloadName(cases['AUTH-TC-004'].name));

  await test.step('Precondition: the account exists', async () => {
    await usersApi.createAccount(payload);
  });

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register(payload);
    expect(response.status()).toBe(409);
    const body = (await response.json()) as FieldErrors;
    expect(body.email?.[0]).toBe(registerTexts.duplicateEmail);
  });

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({ ...payload, email: payload.email.toUpperCase() });
    expect(response.status()).toBe(409);
    const body = (await response.json()) as FieldErrors;
    expect(body.email?.[0]).toBe(registerTexts.duplicateEmail);
  });

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({ ...payload, email: ` ${payload.email} ` });
    expect(response.status()).toBe(409);
    const body = (await response.json()) as FieldErrors;
    expect(body.email?.[0]).toBe(registerTexts.duplicateEmail);
  });

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login({ email: payload.email, password: payload.password });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as LoginResponse;
    expect(typeof body.access_token).toBe('string');
    expect(body.access_token).not.toBe('');
  });
});

test('AUTH-TC-008 (steps 1-3) POST /users/register with missing or invalid fields returns 422 with per-field errors and creates nothing', { tag: ['@regression', '@api', '@negative'], annotation: caseMeta({ priority: 'P2' }) }, async ({ usersApi }) => {
  const emailB = uniqueEmail();

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register({});
    expect(response.status()).toBe(422);
    const body = (await response.json()) as FieldErrors;
    expect(body.first_name?.[0]).toBe(registerTexts.required.first_name);
    expect(body.last_name?.[0]).toBe(registerTexts.required.last_name);
    expect(body.email?.[0]).toBe(registerTexts.required.email);
    expect(body.password?.[0]).toBe(registerTexts.required.password);
  });

  await test.step('Send POST /users/register', async () => {
    const base = buildRegisterPayload({ email: emailB });
    const response = await usersApi.register({
      ...base,
      first_name: overMaxLength('first-name'),
      dob: cases['AUTH-TC-008'].invalidDob,
      address: { ...base.address, street: overMaxLength('street') },
    });
    expect(response.status()).toBe(422);
    const body = (await response.json()) as FieldErrors;
    expect(body['first_name']?.[0]).toBe(registerTexts.maxLength['first-name']);
    expect(body['address.street']?.[0]).toBe(registerTexts.maxLength.street);
    expect(body.dob).toEqual(expect.arrayContaining([registerTexts.dobInvalidDate, registerTexts.dobInvalidFormat]));
  });

  await test.step('Send POST /users/login', async () => {
    const response = await usersApi.login({ email: emailB, password: registrationData.password });
    expect(response.status()).toBe(401);
  });
});

test('AUTH-TC-008 (step 4) POST /users/register with missing or invalid fields returns 422 with per-field errors and creates nothing', { tag: ['@regression', '@api', '@negative'], annotation: caseMeta({ priority: 'P2' }) }, async ({ usersApi }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  // The CSV step: a unique email with the '@' removed.
  const emailWithoutAt = uniqueEmail().replace('@', '');

  await test.step('Send POST /users/register', async () => {
    const response = await usersApi.register(buildRegisterPayload({ email: emailWithoutAt }));
    expect(response.status()).toBe(422);
    const body = (await response.json()) as FieldErrors;
    expect(body).toHaveProperty('email');
  });
});

test('AUTH-TC-014 GET /postcode-lookup returns the address for a valid request and 422 for invalid input', { tag: ['@regression', '@api', '@negative'], annotation: caseMeta({ priority: 'P3' }) }, async ({ postcodeApi }) => {
  const nl = registrationData.nlAddress;
  const data = cases['AUTH-TC-014'];

  await test.step('Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=42', async () => {
    const response = await postcodeApi.lookup({ country: nl.country, postcode: nl.postalCode, house_number: nl.houseNumber });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as PostcodeLookupResult;
    for (const key of ['street', 'house_number', 'city', 'state', 'country', 'postcode']) {
      expect(body).toHaveProperty(key);
    }
    expect(body.house_number).toBe(nl.houseNumber);
    expect(body.country).toBe(nl.country);
    expect(body.postcode).toBe(nl.postalCode);
    for (const value of [body.street, body.city, body.state]) {
      expect(typeof value).toBe('string');
      expect(value.trim()).not.toBe('');
    }
  });

  await test.step('Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=1234567890', async () => {
    const response = await postcodeApi.lookup({ country: nl.country, postcode: nl.postalCode, house_number: data.houseNumberAtMax });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as PostcodeLookupResult;
    expect(body.house_number).toBe(data.houseNumberAtMax);
  });

  await test.step('Send GET /postcode-lookup?country=NL&postcode=1234AB&house_number=12345678901', async () => {
    const response = await postcodeApi.lookup({ country: nl.country, postcode: nl.postalCode, house_number: data.houseNumberOverMax });
    expect(response.status()).toBe(422);
    const body = (await response.json()) as ValidationErrorBody;
    expect(body.message).toBe(appTexts.postcodeApi.houseNumberTooLong);
    expect(body.errors?.house_number?.[0]).toBe(appTexts.postcodeApi.houseNumberTooLong);
  });

  await test.step('Send GET /postcode-lookup?country=NL&postcode=ABCDE&house_number=42', async () => {
    const response = await postcodeApi.lookup({ country: nl.country, postcode: data.invalidPostcode, house_number: nl.houseNumber });
    expect(response.status()).toBe(422);
    const body = (await response.json()) as ValidationErrorBody;
    expect(body.message).toBe(appTexts.postcodeApi.invalidPostcodeFormat);
  });
});

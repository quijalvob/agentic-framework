import { expect, test } from '../../fixtures';
import { AccountPage, REGISTRATION_FIELDS } from '../../pages';
import { relativeDateWindow, utcDateYearsAgo } from '../../utils/dates';
import { recordDialogs } from '../../utils/dialogs';
import {
  buildRegisterPayload,
  buildRegistrationForm,
  registrationData,
  stringOfLength,
  uniqueEmail,
} from '../../utils/factories';
import { trackApiCalls, waitForApiResponse } from '../../utils/network';
import { loginWithToken } from '../../utils/session';

/**
 * Signup (customer registration, /auth/register), UI cases.
 * Source of truth: docs/test-cases/csv/signup.csv. API cases are in signup.api.spec.ts.
 */

const REGISTER_URL = /\/auth\/register$/;
const LOGIN_URL = /\/auth\/login$/;
const ACCOUNT_URL = new RegExp(`${AccountPage.path}$`);
const nl = registrationData.nlAddress;

test('AUTH-TC-001 Register with valid data redirects to login and the new credentials log in', { tag: ['@smoke', '@regression', '@ui', '@e2e'] }, async ({ page, registerPage, loginPage, accountPage, navMenu }) => {
  // Long flow on the shared demo (UI register plus UI login); API calls took up to 17 s in parallel runs,
  // so the 30 s default test timeout is too tight.
  test.slow();
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const dob = utcDateYearsAgo(30);
  const email = uniqueEmail();
  const { password } = registrationData;

  await test.step('Navigate to /auth/register', async () => {
    await registerPage.goto();
    await expect(registerPage.heading).toBeVisible();
    await expect(registerPage.submitButton).toBeVisible();
  });

  await test.step("Type into textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill('Test');
    await expect(registerPage.firstName).toHaveValue('Test');
  });

  await test.step("Type into textbox 'Last name' (data-test last-name)", async () => {
    await registerPage.lastName.fill('Customer');
    await expect(registerPage.lastName).toHaveValue('Customer');
  });

  await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
    await registerPage.dob.fill(dob);
    await expect(registerPage.dob).toHaveValue(dob);
    await expect(registerPage.fieldError('dob')).toBeHidden();
  });

  await test.step("Select an option in combobox 'Country' (data-test country)", async () => {
    await registerPage.country.selectOption({ label: nl.countryLabel });
    await expect(registerPage.country).toHaveValue('NL');
  });

  await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
    await registerPage.postalCode.fill('1234AB');
    await expect(registerPage.fieldError('postal_code')).toBeHidden();
  });

  await test.step("Type into textbox 'House number' (data-test house_number)", async () => {
    const lookup = registerPage.waitForAddressLookup({ country: 'NL', postcode: '1234AB', house_number: '42' });
    await registerPage.houseNumber.fill('42');
    expect((await lookup).status()).toBe(200);
    await expect(registerPage.street).toHaveValue(/\S/);
    await expect(registerPage.city).toHaveValue(/\S/);
    await expect(registerPage.state).toHaveValue(/\S/);
  });

  await test.step("Type into textbox 'Phone' (data-test phone)", async () => {
    await registerPage.phone.fill('0612345678');
    await expect(registerPage.fieldError('phone')).toBeHidden();
  });

  await test.step("Type into textbox 'Email address' (data-test email)", async () => {
    await registerPage.email.fill(email);
    await expect(registerPage.fieldError('email')).toBeHidden();
  });

  await test.step("Type into textbox 'Password' (data-test password)", async () => {
    await registerPage.password.fill(password);
    await expect(registerPage.fieldError('password')).toBeHidden();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(201);
    await expect(page).toHaveURL(LOGIN_URL);
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Email address *' (data-test email) on /auth/login", async () => {
    await loginPage.email.fill(email);
    await expect(loginPage.email).toHaveValue(email);
  });

  await test.step("Type into textbox 'Password *' (data-test password) on /auth/login", async () => {
    await loginPage.password.fill(password);
    await expect(loginPage.password).toHaveValue(/^.{9}$/);
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    // Readiness wait only: the user menu renders from the GET /users/me that returns 200 (ADR 006 amendment).
    const profileLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(ACCOUNT_URL);
    await expect(accountPage.heading).toBeVisible();
    await profileLoaded;
    await expect(navMenu.userMenuButton).toHaveText('Test Customer');
    await expect(navMenu.signInLink).toHaveCount(0);
  });
});

test('AUTH-TC-002 Registering with an already registered email shows the duplicate error and creates no second account', { tag: ['@regression', '@ui', '@negative'] }, async ({ page, registerPage, loginPage, navMenu, usersApi }) => {
  // Long flow on the shared demo (API register, UI register and two UI logins); API calls took up to 17 s in parallel runs,
  // so the 30 s default test timeout is too tight.
  test.slow();
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const accountA = buildRegisterPayload({ first_name: 'Original', last_name: 'Owner' });

  await test.step('Precondition: account A exists and the form is filled except Email address', async () => {
    await usersApi.createAccount(accountA);
    await registerPage.goto();
    await registerPage.fillForm(
      buildRegistrationForm({
        firstName: 'Second',
        lastName: 'Attempt',
        country: nl.countryLabel,
        email: undefined,
        password: registrationData.otherPassword,
      }),
    );
  });

  await test.step("Type into textbox 'Email address' (data-test email)", async () => {
    await registerPage.email.fill(accountA.email);
    await expect(registerPage.fieldError('email')).toBeHidden();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(409);
    await expect(registerPage.registerError).toHaveText('A customer with this email address already exists.');
    await expect(page).toHaveURL(REGISTER_URL);
  });

  await test.step('Navigate to /auth/login', async () => {
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  await test.step("Type into textbox 'Email address *' (data-test email)", async () => {
    await loginPage.email.fill(accountA.email);
    await expect(loginPage.email).toHaveValue(accountA.email);
  });

  await test.step("Type into textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(registrationData.otherPassword);
    await expect(loginPage.password).toHaveValue(/^.{9}$/);
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText('Invalid email or password');
    await expect(page).toHaveURL(LOGIN_URL);
  });

  await test.step("Replace the value of textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(accountA.password);
    await expect(loginPage.password).toHaveValue(/^.{9}$/);
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    // Readiness wait only: the user menu renders from the GET /users/me that returns 200 (ADR 006 amendment).
    const profileLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(ACCOUNT_URL);
    await profileLoaded;
    await expect(navMenu.userMenuButton).toHaveText('Original Owner');
  });
});

/** AUTH-TC-005 variants (ADR 008). Dates are computed inside the test. */
const TC005_VARIANTS = [
  { key: 'a', label: '<today-18y+1d>', dob: { years: 18, plusDays: 1 }, error: 'Customer must be 18 years old.' },
  { key: 'b', label: '<today-75y>', dob: { years: 75, plusDays: 0 }, error: 'Customer must be younger than 75 years old.' },
  { key: 'c', label: '2030-01-01', dob: { fixed: '2030-01-01' }, error: 'Customer must be 18 years old.' },
] as const;

/** Resolve a TC-005 date descriptor. Call it inside the test, after the relativeDateWindow() skip line. */
function tc005Dob(dob: (typeof TC005_VARIANTS)[number]['dob']): string {
  return 'fixed' in dob ? dob.fixed : utcDateYearsAgo(dob.years, dob.plusDays);
}

for (const variant of TC005_VARIANTS) {
  test(`AUTH-TC-005 (${variant.key}) Date of Birth outside the 18 to 75 age range is rejected by the server: ${variant.label}`, { tag: ['@regression', '@ui', '@negative', '@boundary'] }, async ({ page, registerPage }) => {
    const dateWindow = relativeDateWindow();
    test.skip(!dateWindow.safe, dateWindow.reason);
    const dob = tc005Dob(variant.dob);

    await test.step('Precondition: the form is filled with all fields except Date of Birth', async () => {
      await registerPage.goto();
      await registerPage.fillForm(buildRegistrationForm({ dob: undefined, country: nl.countryLabel }));
    });

    await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
      await registerPage.dob.fill(dob);
      await expect(registerPage.fieldError('dob')).toBeHidden();
    });

    await test.step("Click button 'Register' (data-test register-submit)", async () => {
      const response = await registerPage.submitAndWaitForResponse();
      expect(response.status()).toBe(422);
      await expect(registerPage.registerError).toHaveText(variant.error);
      await expect(page).toHaveURL(REGISTER_URL);
    });
  });
}

/** AUTH-TC-006 variants (ADR 008). Dates are computed inside the test. */
const TC006_VARIANTS = [
  { key: 'a', label: '<today-18y>', years: 18, plusDays: 0 },
  { key: 'b', label: '<today-75y+1d>', years: 75, plusDays: 1 },
] as const;

for (const variant of TC006_VARIANTS) {
  test(`AUTH-TC-006 (${variant.key}) Date of Birth on the 18 and 75 age boundaries inside the range is accepted: ${variant.label}`, { tag: ['@regression', '@ui', '@boundary'] }, async ({ page, registerPage, loginPage }) => {
    const dateWindow = relativeDateWindow();
    test.skip(!dateWindow.safe, dateWindow.reason);
    const dob = utcDateYearsAgo(variant.years, variant.plusDays);

    await test.step('Precondition: the form is filled with all fields except Date of Birth', async () => {
      await registerPage.goto();
      await registerPage.fillForm(buildRegistrationForm({ dob: undefined, country: nl.countryLabel }));
    });

    await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
      await registerPage.dob.fill(dob);
      await expect(registerPage.fieldError('dob')).toBeHidden();
    });

    await test.step("Click button 'Register' (data-test register-submit)", async () => {
      const response = await registerPage.submitAndWaitForResponse();
      expect(response.status()).toBe(201);
      await expect(page).toHaveURL(LOGIN_URL);
      await expect(loginPage.heading).toBeVisible();
    });
  });
}

test('AUTH-TC-007 Submitting the empty registration form shows a required message for every field and sends no request', { tag: ['@regression', '@ui', '@negative'] }, async ({ page, registerPage }) => {
  await test.step('Navigate to /auth/register', async () => {
    await registerPage.goto();
    await expect(registerPage.heading).toBeVisible();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const registerCalls = trackApiCalls(page, 'POST', '/users/register');
    await registerPage.submitButton.click();

    await expect(registerPage.fieldError('first-name')).toHaveText('First name is required');
    await expect(registerPage.fieldError('last-name')).toHaveText('Last name is required');
    await expect(registerPage.fieldError('dob')).toContainText('Date of Birth is required');
    await expect(registerPage.fieldError('country')).toHaveText('Country is required');
    await expect(registerPage.fieldError('postal_code')).toHaveText('Postcode is required');
    await expect(registerPage.fieldError('house_number')).toHaveText('House number is required');
    await expect(registerPage.fieldError('street')).toHaveText('Street is required');
    await expect(registerPage.fieldError('city')).toHaveText('City is required');
    await expect(registerPage.fieldError('state')).toHaveText('State is required');
    await expect(registerPage.fieldError('phone')).toHaveText('Phone is required.');
    await expect(registerPage.fieldError('email')).toHaveText('Email is required');
    await expect(registerPage.fieldError('password')).toContainText('Password is required');
    await expect(page).toHaveURL(REGISTER_URL);
    expect(registerCalls.requests).toHaveLength(0);
  });
});

test('AUTH-TC-009 Script and HTML in name and address fields are rendered as plain text in the nav and at checkout', { tag: ['@regression', '@ui', '@security'] }, async ({ page, usersApi, productsApi, productPage, navMenu, checkoutPage }) => {
  // Longest flow in this file (register, login, add to cart, 3 checkout pages). On the shared demo
  // the add-to-cart call alone took about 19 s in a parallel run, so the 30 s default is too tight.
  test.slow();
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const account = buildRegisterPayload({
    first_name: '<script>alert(1)</script>',
    last_name: '<b>x</b>',
    address: { street: '<img src=x onerror=alert(1)>', city: '<b>x</b>' },
  });
  const dialogs = recordDialogs(page);

  await test.step('Precondition: the account is registered, logged in by token, and 1 in-stock product is in the cart', async () => {
    await usersApi.createAccount(account);
    const token = await usersApi.loginForToken({ email: account.email, password: account.password });
    await loginWithToken(page, token);
    const product = await productsApi.findInStockByName(registrationData.inStockProductName);
    await productPage.goto(product.id);
    const addToCart = await productPage.addToCart();
    expect(addToCart.ok(), 'precondition: add to cart').toBe(true);
  });

  await test.step('Navigate to /', async () => {
    // The user menu renders from GET /users/me (the token is already set, so this call is the 200 one).
    const userLoaded = waitForApiResponse(page, 'GET', '/users/me');
    await page.goto('/');
    await userLoaded;
    await expect(navMenu.userMenuButton).toHaveText('<script>alert(1)</script> <b>x</b>');
    await expect(navMenu.markupInUserMenu).toHaveCount(0);
    expect(dialogs.messages).toEqual([]);
  });

  await test.step('Navigate to /checkout', async () => {
    // The cart step renders from GET /carts/{id}; on the shared demo it can take longer than 5 s.
    const cartLoaded = waitForApiResponse(page, 'GET', /^\/carts\/[^/]+$/);
    await checkoutPage.goto();
    await cartLoaded;
    await expect(checkoutPage.proceedFromCart).toBeVisible();
  });

  await test.step("Click button 'Proceed to checkout' (data-test proceed-1)", async () => {
    await checkoutPage.proceedFromCart.click();
    await expect(checkoutPage.signedInGreeting).toHaveText(
      'Hello <script>alert(1)</script> <b>x</b>, you are already logged in. You can proceed to checkout.',
    );
    expect(dialogs.messages).toEqual([]);
  });

  await test.step("Click button 'Proceed to checkout' (data-test proceed-2)", async () => {
    await checkoutPage.proceedFromSignIn.click();
    await expect(checkoutPage.billingHeading).toBeVisible();
    await expect(checkoutPage.imagesWithSrc('x')).toHaveCount(0);
    expect(dialogs.messages).toEqual([]);
  });
});

test('AUTH-TC-010 Text fields accept values at their server maximum length', { tag: ['@regression', '@ui', '@boundary'] }, async ({ page, registerPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);

  await test.step('Precondition: the form is filled with Date of Birth, Country Antarctica, House number, Email and Password', async () => {
    await registerPage.goto();
    await registerPage.fillForm({
      dob: utcDateYearsAgo(30),
      country: 'Antarctica',
      houseNumber: '42',
      email: uniqueEmail(),
      password: registrationData.password,
    });
  });

  await test.step("Type into textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill(stringOfLength(40, 'A'));
    await expect(registerPage.fieldError('first-name')).toBeHidden();
  });

  await test.step("Type into textbox 'Last name' (data-test last-name)", async () => {
    await registerPage.lastName.fill(stringOfLength(20, 'B'));
    await expect(registerPage.fieldError('last-name')).toBeHidden();
  });

  await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
    const lookup = registerPage.waitForAddressLookup({ country: 'AQ', postcode: stringOfLength(10, 'P') });
    await registerPage.postalCode.fill(stringOfLength(10, 'P'));
    await lookup;
    await expect(registerPage.fieldError('postal_code')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'Street' (data-test street)", async () => {
    await registerPage.street.fill(stringOfLength(70, 'S'));
    await expect(registerPage.street).toHaveValue(stringOfLength(70, 'S'));
    await expect(registerPage.fieldError('street')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'City' (data-test city)", async () => {
    await registerPage.city.fill(stringOfLength(40, 'C'));
    await expect(registerPage.city).toHaveValue(stringOfLength(40, 'C'));
    await expect(registerPage.fieldError('city')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'State' (data-test state)", async () => {
    await registerPage.state.fill(stringOfLength(40, 'T'));
    await expect(registerPage.state).toHaveValue(stringOfLength(40, 'T'));
    await expect(registerPage.fieldError('state')).toBeHidden();
  });

  await test.step("Type into textbox 'Phone' (data-test phone)", async () => {
    await registerPage.phone.fill(stringOfLength(24, '1'));
    await expect(registerPage.fieldError('phone')).toBeHidden();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(201);
    await expect(page).toHaveURL(LOGIN_URL);
  });
});

test('AUTH-TC-011 Values one character over the maximum length are rejected by the server with a message per field', { tag: ['@regression', '@ui', '@negative', '@boundary'] }, async ({ page, registerPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);

  await test.step('Precondition: the form is filled with Date of Birth, Country Antarctica, House number, Email and Password', async () => {
    await registerPage.goto();
    await registerPage.fillForm({
      dob: utcDateYearsAgo(30),
      country: 'Antarctica',
      houseNumber: '42',
      email: uniqueEmail(),
      password: registrationData.password,
    });
  });

  await test.step("Type into textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill(stringOfLength(41, 'A'));
    await expect(registerPage.firstName).toHaveValue(stringOfLength(41, 'A'));
  });

  await test.step("Type into textbox 'Last name' (data-test last-name)", async () => {
    await registerPage.lastName.fill(stringOfLength(21, 'B'));
    await expect(registerPage.lastName).toHaveValue(stringOfLength(21, 'B'));
  });

  await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
    const lookup = registerPage.waitForAddressLookup({ country: 'AQ', postcode: stringOfLength(11, 'P') });
    await registerPage.postalCode.fill(stringOfLength(11, 'P'));
    await lookup;
    await expect(registerPage.postalCode).toHaveValue(stringOfLength(11, 'P'));
  });

  await test.step("Replace the value of textbox 'Street' (data-test street)", async () => {
    await registerPage.street.fill(stringOfLength(71, 'S'));
    await expect(registerPage.street).toHaveValue(stringOfLength(71, 'S'));
  });

  await test.step("Replace the value of textbox 'City' (data-test city)", async () => {
    await registerPage.city.fill(stringOfLength(41, 'C'));
    await expect(registerPage.city).toHaveValue(stringOfLength(41, 'C'));
  });

  await test.step("Replace the value of textbox 'State' (data-test state)", async () => {
    await registerPage.state.fill(stringOfLength(41, 'T'));
    await expect(registerPage.state).toHaveValue(stringOfLength(41, 'T'));
  });

  await test.step("Type into textbox 'Phone' (data-test phone)", async () => {
    await registerPage.phone.fill(stringOfLength(25, '1'));
    await expect(registerPage.phone).toHaveValue(stringOfLength(25, '1'));
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(422);
    await expect(page).toHaveURL(REGISTER_URL);
    for (const message of [
      'The first name field must not be greater than 40 characters.',
      'The last name field must not be greater than 20 characters.',
      'The address.street field must not be greater than 70 characters.',
      'The address.city field must not be greater than 40 characters.',
      'The address.state field must not be greater than 40 characters.',
      'The address.postal code field must not be greater than 10 characters.',
      'The phone field must not be greater than 24 characters.',
    ]) {
      await expect(registerPage.registerError).toContainText(message);
    }
  });
});

/** AUTH-TC-012 variants (ADR 008): letters in CSV order. */
const TC012_VARIANTS = [
  { key: 'a', value: '2000-13-01' },
  { key: 'b', value: '2000-02-30' },
  { key: 'c', value: '01-01-2000' },
  { key: 'd', value: '2000/01/01' },
  { key: 'e', value: 'abc' },
] as const;

for (const variant of TC012_VARIANTS) {
  test(`AUTH-TC-012 (${variant.key}) Date of Birth in a wrong format shows the format message: ${variant.value}`, { tag: ['@regression', '@ui', '@negative'] }, async ({ registerPage }) => {
    await test.step('Precondition: /auth/register is open', async () => {
      await registerPage.goto();
    });

    await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
      await registerPage.dob.fill(variant.value);
      await expect(registerPage.dob).toHaveValue(variant.value);
    });

    await test.step("Click textbox 'Last name' (data-test last-name) to move focus out of Date of Birth", async () => {
      await registerPage.lastName.click();
      await expect(registerPage.fieldError('dob')).toHaveText('Please enter a valid date in YYYY-MM-DD format.');
    });

    await test.step("Replace the value of textbox 'Date of Birth *' (data-test dob)", async () => {
      await registerPage.dob.fill('2000-01-01');
      await expect(registerPage.dob).toHaveValue('2000-01-01');
    });

    await test.step("Click textbox 'Last name' (data-test last-name)", async () => {
      await registerPage.lastName.click();
      await expect(registerPage.fieldError('dob')).toBeHidden();
    });
  });
}

/**
 * AUTH-TC-013 variants (ADR 008): one per country, in CSV order. Antarctica has no rejected
 * value, so its steps 2 and 3 do not run (the loop over `rejected` is empty).
 */
const TC013_VARIANTS: ReadonlyArray<{
  key: string;
  label: string;
  countryLabel: string;
  rejected: readonly string[];
  accepted: readonly string[];
}> = [
  { key: 'a', label: 'US', countryLabel: 'United States of America (the)', rejected: ['1234', 'ABCDE'], accepted: ['12345', '12345-6789'] },
  { key: 'b', label: 'NL', countryLabel: 'Netherlands (the)', rejected: ['12345', 'AB1234'], accepted: ['1234AB', '1234 AB'] },
  { key: 'c', label: 'DE', countryLabel: 'Germany', rejected: ['1234', 'ABCDE'], accepted: ['12345'] },
  { key: 'd', label: 'GB', countryLabel: 'United Kingdom of Great Britain and Northern Ireland (the)', rejected: ['12345'], accepted: ['SW1A 1AA'] },
  { key: 'e', label: 'BE', countryLabel: 'Belgium', rejected: ['ABCD'], accepted: ['1000'] },
  { key: 'f', label: 'AQ', countryLabel: 'Antarctica', rejected: [], accepted: ['X', stringOfLength(256, 'P')] },
];

for (const variant of TC013_VARIANTS) {
  test(`AUTH-TC-013 (${variant.key}) Postal code is validated against the selected country: ${variant.label}`, { tag: ['@regression', '@ui', '@negative'] }, async ({ registerPage }) => {
    await test.step('Precondition: /auth/register is open', async () => {
      await registerPage.goto();
    });

    await test.step("Select an option in combobox 'Country' (data-test country)", async () => {
      await registerPage.country.selectOption({ label: variant.countryLabel });
      await expect(registerPage.country).toHaveValue(variant.label);
    });

    for (const rejected of variant.rejected) {
      await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
        await registerPage.postalCode.fill(rejected);
        await expect(registerPage.postalCode).toHaveValue(rejected);
      });

      await test.step("Click textbox 'Phone' (data-test phone) to move focus out of Postal code", async () => {
        await registerPage.phone.click();
        await expect(registerPage.fieldError('postal_code')).toHaveText(
          'Please enter a valid postal code for the selected country.',
        );
      });
    }

    for (const value of variant.accepted) {
      await test.step("Replace the value of textbox 'Postal code' (data-test postal_code)", async () => {
        await registerPage.postalCode.fill(value);
        await expect(registerPage.postalCode).toHaveValue(value);
      });

      await test.step("Click textbox 'Phone' (data-test phone)", async () => {
        await registerPage.phone.click();
        await expect(registerPage.fieldError('postal_code')).toBeHidden();
      });
    }
  });
}

test('AUTH-TC-015 A server error message is replaced by the new result on the next submit', { tag: ['@regression', '@ui', '@negative'] }, async ({ page, registerPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);

  await test.step('Precondition: the form is filled with all fields except Date of Birth', async () => {
    await registerPage.goto();
    await registerPage.fillForm(buildRegistrationForm({ dob: undefined, country: nl.countryLabel }));
  });

  await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
    await registerPage.dob.fill(utcDateYearsAgo(10));
    await expect(registerPage.fieldError('dob')).toBeHidden();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(422);
    await expect(registerPage.registerError).toHaveText('Customer must be 18 years old.');
  });

  await test.step("Replace the value of textbox 'Date of Birth *' (data-test dob)", async () => {
    await registerPage.dob.fill(utcDateYearsAgo(30));
    await expect(registerPage.fieldError('dob')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill(stringOfLength(41, 'A'));
    await expect(registerPage.firstName).toHaveValue(stringOfLength(41, 'A'));
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(422);
    await expect(registerPage.registerError).toHaveText('The first name field must not be greater than 40 characters.');
    await expect(registerPage.registerError).not.toContainText('Customer must be 18 years old.');
    await expect(page).toHaveURL(REGISTER_URL);
  });
});

test('AUTH-TC-016 Password strength meter follows the typed value and resets when the field is cleared', { tag: ['@regression', '@ui'] }, async ({ registerPage }) => {
  let widthAfterStep1 = 0;

  await test.step('Precondition: /auth/register is freshly loaded', async () => {
    await registerPage.goto();
  });

  await test.step("Type into textbox 'Password' (data-test password) one key at a time", async () => {
    await registerPage.typePasswordKeyByKey('abc');
    await expect.poll(() => registerPage.passwordStrengthPercent()).toBeGreaterThan(0);
    widthAfterStep1 = await registerPage.passwordStrengthPercent();
  });

  await test.step("Clear textbox 'Password' (data-test password) with select-all and Delete", async () => {
    await registerPage.clearPasswordWithKeyboard();
    await expect(registerPage.password).toHaveValue('');
    await expect.poll(() => registerPage.passwordStrengthPercent()).toBe(0);
  });

  await test.step("Type into textbox 'Password' (data-test password) one key at a time", async () => {
    await registerPage.typePasswordKeyByKey(registrationData.password);
    await expect.poll(() => registerPage.passwordStrengthPercent()).toBeGreaterThan(widthAfterStep1);
  });

  await test.step("Clear textbox 'Password' (data-test password) with select-all and Delete", async () => {
    await registerPage.clearPasswordWithKeyboard();
    await expect(registerPage.password).toHaveValue('');
    await expect.poll(() => registerPage.passwordStrengthPercent()).toBe(0);
  });
});

test('AUTH-TC-017 Password show/hide button has an accessible name and works by keyboard and all required-field labels show an asterisk', { tag: ['@regression', '@ui'] }, async ({ page, registerPage }) => {
  await test.step('Precondition: /auth/register is open', async () => {
    await registerPage.goto();
  });

  await test.step("Type into textbox 'Password' (data-test password)", async () => {
    await registerPage.password.fill(registrationData.password);
    await expect(registerPage.password).toHaveAttribute('type', 'password');
  });

  await test.step('Press key Tab', async () => {
    await page.keyboard.press('Tab');
    await expect(registerPage.passwordToggle).toBeFocused();
    await expect(registerPage.passwordToggle).toHaveAccessibleName(/\S/);
  });

  await test.step('Press key Enter', async () => {
    await page.keyboard.press('Enter');
    await expect(registerPage.password).toHaveAttribute('type', 'text');
  });

  await test.step('Press key Enter', async () => {
    await page.keyboard.press('Enter');
    await expect(registerPage.password).toHaveAttribute('type', 'password');
  });

  await test.step('Read the visible label of each of the 12 registration fields', async () => {
    for (const field of REGISTRATION_FIELDS) {
      const label = await registerPage.labelFor(field);
      await expect(label, `label of ${field}`).toBeVisible();
      await expect(label, `label of ${field} ends with '*'`).toHaveText(/\*\s*$/);
    }
  });
});

test.describe('logged in as the demo customer', () => {
  test.use({ role: 'customer' });

  test('AUTH-TC-018 Opening /auth/register while logged in redirects to the account area', { tag: ['@regression', '@ui'] }, async ({ page, registerPage, accountPage }) => {
    await test.step('Navigate to /auth/register', async () => {
      await registerPage.goto();
      await expect(page).toHaveURL(ACCOUNT_URL);
      await expect(accountPage.heading).toBeVisible();
      await expect(registerPage.form).toBeHidden();
    });
  });
});

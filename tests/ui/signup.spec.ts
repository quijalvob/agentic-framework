import { expect, test } from '../../fixtures';
import { AccountPage, LoginPage, REGISTRATION_FIELDS, RegisterPage } from '../../pages';
import { caseMeta } from '../../utils/allure';
import { relativeDateWindow, resolveDob, utcDateYearsAgo } from '../../utils/dates';
import { recordDialogs } from '../../utils/dialogs';
import {
  adultDob,
  atMaxLength,
  buildRegisterPayload,
  buildRegistrationForm,
  overMaxLength,
  payloadName,
  uniqueEmail,
} from '../../utils/factories';
import { ofLength, textEndsWith, urlEndsWith } from '../../utils/matchers';
import { trackApiCalls, waitForApiResponse } from '../../utils/network';
import { loginWithToken } from '../../utils/session';
import {
  appTexts,
  checkoutGreeting,
  countryLabel,
  displayName,
  injection,
  registrationData,
  signupData,
  type LimitedField,
} from '../../utils/test-data';

/**
 * Signup (customer registration, /auth/register), UI cases.
 * Source of truth: docs/test-cases/csv/signup.csv. API cases are in signup.api.spec.ts.
 * Test data and expected app texts come from test-data/ through utils/ (ADR 015).
 */

const REGISTER_URL = urlEndsWith(RegisterPage.path);
const LOGIN_URL = urlEndsWith(LoginPage.path);
const ACCOUNT_URL = urlEndsWith(AccountPage.path);
const nl = registrationData.nlAddress;
const person = registrationData.person;
const cases = signupData.cases;

test('AUTH-TC-001 Register with valid data redirects to login and the new credentials log in', { tag: ['@smoke', '@regression', '@ui', '@e2e'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, registerPage, loginPage, accountPage, navMenu }) => {
  // Long flow on the shared demo (UI register plus UI login); API calls took up to 17 s in parallel runs,
  // so the 30 s default test timeout is too tight.
  test.slow();
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const dob = adultDob();
  const email = uniqueEmail();
  const { password } = registrationData;

  await test.step('Navigate to /auth/register', async () => {
    await registerPage.goto();
    await expect(registerPage.heading).toBeVisible();
    await expect(registerPage.submitButton).toBeVisible();
  });

  await test.step("Type into textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill(person.firstName);
    await expect(registerPage.firstName).toHaveValue(person.firstName);
  });

  await test.step("Type into textbox 'Last name' (data-test last-name)", async () => {
    await registerPage.lastName.fill(person.lastName);
    await expect(registerPage.lastName).toHaveValue(person.lastName);
  });

  await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
    await registerPage.dob.fill(dob);
    await expect(registerPage.dob).toHaveValue(dob);
    await expect(registerPage.fieldError('dob')).toBeHidden();
  });

  await test.step("Select an option in combobox 'Country' (data-test country)", async () => {
    await registerPage.country.selectOption({ label: nl.countryLabel });
    await expect(registerPage.country).toHaveValue(nl.country);
  });

  await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
    await registerPage.postalCode.fill(nl.postalCode);
    await expect(registerPage.fieldError('postal_code')).toBeHidden();
  });

  await test.step("Type into textbox 'House number' (data-test house_number)", async () => {
    const lookup = registerPage.waitForAddressLookup({ country: nl.country, postcode: nl.postalCode, house_number: nl.houseNumber });
    await registerPage.houseNumber.fill(nl.houseNumber);
    expect((await lookup).status()).toBe(200);
    await expect(registerPage.street).toHaveValue(/\S/);
    await expect(registerPage.city).toHaveValue(/\S/);
    await expect(registerPage.state).toHaveValue(/\S/);
  });

  await test.step("Type into textbox 'Phone' (data-test phone)", async () => {
    await registerPage.phone.fill(person.phone);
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
    await expect(loginPage.password).toHaveValue(ofLength(password.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    // Readiness wait only: the user menu renders from the GET /users/me that returns 200 (ADR 006 amendment).
    const profileLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(ACCOUNT_URL);
    await expect(accountPage.heading).toBeVisible();
    await profileLoaded;
    await expect(navMenu.userMenuButton).toHaveText(displayName(person));
    await expect(navMenu.signInLink).toHaveCount(0);
  });
});

test('AUTH-TC-002 Registering with an already registered email shows the duplicate error and creates no second account', { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P1' }) }, async ({ page, registerPage, loginPage, navMenu, usersApi }) => {
  // Long flow on the shared demo (API register, UI register and two UI logins); API calls took up to 17 s in parallel runs,
  // so the 30 s default test timeout is too tight.
  test.slow();
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const data = cases['AUTH-TC-002'];
  const accountA = buildRegisterPayload(payloadName(data.accountA));
  const { otherPassword } = registrationData;

  await test.step('Precondition: account A exists and the form is filled except Email address', async () => {
    await usersApi.createAccount(accountA);
    await registerPage.goto();
    await registerPage.fillForm(
      buildRegistrationForm({
        ...data.secondAttempt,
        country: nl.countryLabel,
        email: undefined,
        password: otherPassword,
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
    await expect(registerPage.registerError).toHaveText(appTexts.usersApi.register.duplicateEmail);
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
    await loginPage.password.fill(otherPassword);
    await expect(loginPage.password).toHaveValue(ofLength(otherPassword.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(401);
    await expect(loginPage.loginError).toHaveText(appTexts.loginPage.invalidCredentials);
    await expect(page).toHaveURL(LOGIN_URL);
  });

  await test.step("Replace the value of textbox 'Password *' (data-test password)", async () => {
    await loginPage.password.fill(accountA.password);
    await expect(loginPage.password).toHaveValue(ofLength(accountA.password.length));
  });

  await test.step("Click button 'Login' (data-test login-submit)", async () => {
    // Readiness wait only: the user menu renders from the GET /users/me that returns 200 (ADR 006 amendment).
    const profileLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
    const response = await loginPage.submitAndWaitForResponse();
    expect(response.status()).toBe(200);
    await expect(page).toHaveURL(ACCOUNT_URL);
    await profileLoaded;
    await expect(navMenu.userMenuButton).toHaveText(displayName(data.accountA));
  });
});

for (const variant of cases['AUTH-TC-005'].variants) {
  test(`AUTH-TC-005 (${variant.key}) Date of Birth outside the 18 to 75 age range is rejected by the server: ${variant.label}`, { tag: ['@regression', '@ui', '@negative', '@boundary'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, registerPage }) => {
    const dateWindow = relativeDateWindow();
    test.skip(!dateWindow.safe, dateWindow.reason);
    const dob = resolveDob(variant.dob);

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

for (const variant of cases['AUTH-TC-006'].variants) {
  test(`AUTH-TC-006 (${variant.key}) Date of Birth on the 18 and 75 age boundaries inside the range is accepted: ${variant.label}`, { tag: ['@regression', '@ui', '@boundary'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, registerPage, loginPage }) => {
    const dateWindow = relativeDateWindow();
    test.skip(!dateWindow.safe, dateWindow.reason);
    const dob = resolveDob(variant.dob);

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

test('AUTH-TC-007 Submitting the empty registration form shows a required message for every field and sends no request', { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, registerPage }) => {
  const required = appTexts.registerPage.required;

  await test.step('Navigate to /auth/register', async () => {
    await registerPage.goto();
    await expect(registerPage.heading).toBeVisible();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const registerCalls = trackApiCalls(page, 'POST', '/users/register');
    await registerPage.submitButton.click();

    await expect(registerPage.fieldError('first-name')).toHaveText(required['first-name']);
    await expect(registerPage.fieldError('last-name')).toHaveText(required['last-name']);
    await expect(registerPage.fieldError('dob')).toContainText(required.dob);
    await expect(registerPage.fieldError('country')).toHaveText(required.country);
    await expect(registerPage.fieldError('postal_code')).toHaveText(required.postal_code);
    await expect(registerPage.fieldError('house_number')).toHaveText(required.house_number);
    await expect(registerPage.fieldError('street')).toHaveText(required.street);
    await expect(registerPage.fieldError('city')).toHaveText(required.city);
    await expect(registerPage.fieldError('state')).toHaveText(required.state);
    await expect(registerPage.fieldError('phone')).toHaveText(required.phone);
    await expect(registerPage.fieldError('email')).toHaveText(required.email);
    await expect(registerPage.fieldError('password')).toContainText(required.password);
    await expect(page).toHaveURL(REGISTER_URL);
    expect(registerCalls.requests).toHaveLength(0);
  });
});

test('AUTH-TC-009 Script and HTML in name and address fields are rendered as plain text in the nav and at checkout', { tag: ['@regression', '@ui', '@security'], annotation: caseMeta({ priority: 'P2' }) }, async ({ page, usersApi, productsApi, productPage, navMenu, checkoutPage }) => {
  // Longest flow in this file (register, login, add to cart, 3 checkout pages). On the shared demo
  // the add-to-cart call alone took about 19 s in a parallel run, so the 30 s default is too tight.
  test.slow();
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const injectedName = { firstName: injection.scriptTag, lastName: injection.boldTag };
  const account = buildRegisterPayload({
    ...payloadName(injectedName),
    address: { street: injection.imgOnerror, city: injection.boldTag },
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
    await expect(navMenu.userMenuButton).toHaveText(displayName(injectedName));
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
    await expect(checkoutPage.signedInGreeting).toHaveText(checkoutGreeting(displayName(injectedName)));
    expect(dialogs.messages).toEqual([]);
  });

  await test.step("Click button 'Proceed to checkout' (data-test proceed-2)", async () => {
    await checkoutPage.proceedFromSignIn.click();
    await expect(checkoutPage.billingHeading).toBeVisible();
    await expect(checkoutPage.imagesWithSrc(injection.imgOnerrorSrc)).toHaveCount(0);
    expect(dialogs.messages).toEqual([]);
  });
});

test('AUTH-TC-010 Text fields accept values at their server maximum length', { tag: ['@regression', '@ui', '@boundary'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, registerPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);

  await test.step('Precondition: the form is filled with Date of Birth, Country Antarctica, House number, Email and Password', async () => {
    await registerPage.goto();
    await registerPage.fillForm({
      dob: adultDob(),
      country: countryLabel(signupData.anyPostcodeCountry),
      houseNumber: nl.houseNumber,
      email: uniqueEmail(),
      password: registrationData.password,
    });
  });

  await test.step("Type into textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill(atMaxLength('first-name'));
    await expect(registerPage.fieldError('first-name')).toBeHidden();
  });

  await test.step("Type into textbox 'Last name' (data-test last-name)", async () => {
    await registerPage.lastName.fill(atMaxLength('last-name'));
    await expect(registerPage.fieldError('last-name')).toBeHidden();
  });

  await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
    const lookup = registerPage.waitForAddressLookup({ country: signupData.anyPostcodeCountry, postcode: atMaxLength('postal_code') });
    await registerPage.postalCode.fill(atMaxLength('postal_code'));
    await lookup;
    await expect(registerPage.fieldError('postal_code')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'Street' (data-test street)", async () => {
    await registerPage.street.fill(atMaxLength('street'));
    await expect(registerPage.street).toHaveValue(atMaxLength('street'));
    await expect(registerPage.fieldError('street')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'City' (data-test city)", async () => {
    await registerPage.city.fill(atMaxLength('city'));
    await expect(registerPage.city).toHaveValue(atMaxLength('city'));
    await expect(registerPage.fieldError('city')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'State' (data-test state)", async () => {
    await registerPage.state.fill(atMaxLength('state'));
    await expect(registerPage.state).toHaveValue(atMaxLength('state'));
    await expect(registerPage.fieldError('state')).toBeHidden();
  });

  await test.step("Type into textbox 'Phone' (data-test phone)", async () => {
    await registerPage.phone.fill(atMaxLength('phone'));
    await expect(registerPage.fieldError('phone')).toBeHidden();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(201);
    await expect(page).toHaveURL(LOGIN_URL);
  });
});

test('AUTH-TC-011 Values one character over the maximum length are rejected by the server with a message per field', { tag: ['@regression', '@ui', '@negative', '@boundary'], annotation: caseMeta({ priority: 'P3' }) }, async ({ page, registerPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);

  await test.step('Precondition: the form is filled with Date of Birth, Country Antarctica, House number, Email and Password', async () => {
    await registerPage.goto();
    await registerPage.fillForm({
      dob: adultDob(),
      country: countryLabel(signupData.anyPostcodeCountry),
      houseNumber: nl.houseNumber,
      email: uniqueEmail(),
      password: registrationData.password,
    });
  });

  await test.step("Type into textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill(overMaxLength('first-name'));
    await expect(registerPage.firstName).toHaveValue(overMaxLength('first-name'));
  });

  await test.step("Type into textbox 'Last name' (data-test last-name)", async () => {
    await registerPage.lastName.fill(overMaxLength('last-name'));
    await expect(registerPage.lastName).toHaveValue(overMaxLength('last-name'));
  });

  await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
    const lookup = registerPage.waitForAddressLookup({ country: signupData.anyPostcodeCountry, postcode: overMaxLength('postal_code') });
    await registerPage.postalCode.fill(overMaxLength('postal_code'));
    await lookup;
    await expect(registerPage.postalCode).toHaveValue(overMaxLength('postal_code'));
  });

  await test.step("Replace the value of textbox 'Street' (data-test street)", async () => {
    await registerPage.street.fill(overMaxLength('street'));
    await expect(registerPage.street).toHaveValue(overMaxLength('street'));
  });

  await test.step("Replace the value of textbox 'City' (data-test city)", async () => {
    await registerPage.city.fill(overMaxLength('city'));
    await expect(registerPage.city).toHaveValue(overMaxLength('city'));
  });

  await test.step("Replace the value of textbox 'State' (data-test state)", async () => {
    await registerPage.state.fill(overMaxLength('state'));
    await expect(registerPage.state).toHaveValue(overMaxLength('state'));
  });

  await test.step("Type into textbox 'Phone' (data-test phone)", async () => {
    await registerPage.phone.fill(overMaxLength('phone'));
    await expect(registerPage.phone).toHaveValue(overMaxLength('phone'));
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(422);
    await expect(page).toHaveURL(REGISTER_URL);
    // One message per field over its maximum (all 7 limited fields, from signup.json fieldLimits).
    for (const field of Object.keys(signupData.fieldLimits) as LimitedField[]) {
      await expect(registerPage.registerError).toContainText(appTexts.usersApi.register.maxLength[field]);
    }
  });
});

for (const variant of cases['AUTH-TC-012'].variants) {
  test(`AUTH-TC-012 (${variant.key}) Date of Birth in a wrong format shows the format message: ${variant.label}`, { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P3' }) }, async ({ registerPage }) => {
    const { validDob } = cases['AUTH-TC-012'];

    await test.step('Precondition: /auth/register is open', async () => {
      await registerPage.goto();
    });

    await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
      await registerPage.dob.fill(variant.value);
      await expect(registerPage.dob).toHaveValue(variant.value);
    });

    await test.step("Click textbox 'Last name' (data-test last-name) to move focus out of Date of Birth", async () => {
      await registerPage.lastName.click();
      await expect(registerPage.fieldError('dob')).toHaveText(appTexts.registerPage.invalidDobFormat);
    });

    await test.step("Replace the value of textbox 'Date of Birth *' (data-test dob)", async () => {
      await registerPage.dob.fill(validDob);
      await expect(registerPage.dob).toHaveValue(validDob);
    });

    await test.step("Click textbox 'Last name' (data-test last-name)", async () => {
      await registerPage.lastName.click();
      await expect(registerPage.fieldError('dob')).toBeHidden();
    });
  });
}

/**
 * AUTH-TC-013: one test per country, in CSV order. Antarctica (f) has no rejected value, so its
 * steps 2 and 3 do not run (the loop over `rejected` is empty).
 */
for (const variant of cases['AUTH-TC-013'].variants) {
  test(`AUTH-TC-013 (${variant.key}) Postal code is validated against the selected country: ${variant.label}`, { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P3' }) }, async ({ registerPage }) => {
    await test.step('Precondition: /auth/register is open', async () => {
      await registerPage.goto();
    });

    await test.step("Select an option in combobox 'Country' (data-test country)", async () => {
      await registerPage.country.selectOption({ label: variant.countryLabel });
      await expect(registerPage.country).toHaveValue(variant.country);
    });

    for (const rejected of variant.rejected) {
      await test.step("Type into textbox 'Postal code' (data-test postal_code)", async () => {
        await registerPage.postalCode.fill(rejected);
        await expect(registerPage.postalCode).toHaveValue(rejected);
      });

      await test.step("Click textbox 'Phone' (data-test phone) to move focus out of Postal code", async () => {
        await registerPage.phone.click();
        await expect(registerPage.fieldError('postal_code')).toHaveText(appTexts.registerPage.invalidPostcode);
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

test('AUTH-TC-015 A server error message is replaced by the new result on the next submit', { tag: ['@regression', '@ui', '@negative'], annotation: caseMeta({ priority: 'P4' }) }, async ({ page, registerPage }) => {
  const dateWindow = relativeDateWindow();
  test.skip(!dateWindow.safe, dateWindow.reason);
  const messages = appTexts.usersApi.register;

  await test.step('Precondition: the form is filled with all fields except Date of Birth', async () => {
    await registerPage.goto();
    await registerPage.fillForm(buildRegistrationForm({ dob: undefined, country: nl.countryLabel }));
  });

  await test.step("Type into textbox 'Date of Birth *' (data-test dob)", async () => {
    await registerPage.dob.fill(utcDateYearsAgo(cases['AUTH-TC-015'].underageYears));
    await expect(registerPage.fieldError('dob')).toBeHidden();
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(422);
    await expect(registerPage.registerError).toHaveText(messages.under18);
  });

  await test.step("Replace the value of textbox 'Date of Birth *' (data-test dob)", async () => {
    await registerPage.dob.fill(adultDob());
    await expect(registerPage.fieldError('dob')).toBeHidden();
  });

  await test.step("Replace the value of textbox 'First name' (data-test first-name)", async () => {
    await registerPage.firstName.fill(overMaxLength('first-name'));
    await expect(registerPage.firstName).toHaveValue(overMaxLength('first-name'));
  });

  await test.step("Click button 'Register' (data-test register-submit)", async () => {
    const response = await registerPage.submitAndWaitForResponse();
    expect(response.status()).toBe(422);
    await expect(registerPage.registerError).toHaveText(messages.maxLength['first-name']);
    await expect(registerPage.registerError).not.toContainText(messages.under18);
    await expect(page).toHaveURL(REGISTER_URL);
  });
});

test('AUTH-TC-016 Password strength meter follows the typed value and resets when the field is cleared', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P4' }) }, async ({ registerPage }) => {
  let widthAfterStep1 = 0;

  await test.step('Precondition: /auth/register is freshly loaded', async () => {
    await registerPage.goto();
  });

  await test.step("Type into textbox 'Password' (data-test password) one key at a time", async () => {
    await registerPage.typePasswordKeyByKey(cases['AUTH-TC-016'].weakPassword);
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

test('AUTH-TC-017 Password show/hide button has an accessible name and works by keyboard and all required-field labels show an asterisk', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P4' }) }, async ({ page, registerPage }) => {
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
    const marker = appTexts.registerPage.requiredLabelMarker;
    for (const field of REGISTRATION_FIELDS) {
      const label = await registerPage.labelFor(field);
      await expect(label, `label of ${field}`).toBeVisible();
      await expect(label, `label of ${field} ends with '${marker}'`).toHaveText(textEndsWith(marker));
    }
  });
});

test.describe('logged in as the demo customer', () => {
  test.use({ role: 'customer' });

  test('AUTH-TC-018 Opening /auth/register while logged in redirects to the account area', { tag: ['@regression', '@ui'], annotation: caseMeta({ priority: 'P4' }) }, async ({ page, registerPage, accountPage }) => {
    await test.step('Navigate to /auth/register', async () => {
      await registerPage.goto();
      await expect(page).toHaveURL(ACCOUNT_URL);
      await expect(accountPage.heading).toBeVisible();
      await expect(registerPage.form).toBeHidden();
    });
  });
});

import type { Locator, Page, Response } from '@playwright/test';
import type { PostcodeLookupQuery, PostcodeLookupResult } from '../utils/api/types';
import type { RegistrationForm } from '../utils/factories';
import { trackApiCalls, waitForApiResponse, type ApiCallTracker } from '../utils/network';

/** data-test values of the 12 registration fields, in form order. Field errors are `<field>-error`. */
export const REGISTRATION_FIELDS = [
  'first-name',
  'last-name',
  'dob',
  'country',
  'postal_code',
  'house_number',
  'street',
  'city',
  'state',
  'phone',
  'email',
  'password',
] as const;

export type RegistrationField = (typeof REGISTRATION_FIELDS)[number];

/**
 * /auth/register (customer registration). No assertions here.
 *
 * Form controls are located by data-test, not by label: AUTH-TC-017 expects 11 of the 12 labels
 * to change (gain a trailing '*'), and the tests assert the label text separately (`labelFor`).
 * See docs/adr/005-locator-exceptions.md.
 */
export class RegisterPage {
  /** Assert with `toHaveURL(urlEndsWith(RegisterPage.path))` (utils/matchers.ts). */
  static readonly path = '/auth/register';

  readonly heading: Locator;
  readonly form: Locator;
  readonly firstName: Locator;
  readonly lastName: Locator;
  readonly dob: Locator;
  readonly country: Locator;
  readonly postalCode: Locator;
  readonly houseNumber: Locator;
  readonly street: Locator;
  readonly city: Locator;
  readonly state: Locator;
  readonly phone: Locator;
  readonly email: Locator;
  readonly password: Locator;
  /** The eye button next to Password. It has no accessible name and no data-test (suspected defect). */
  readonly passwordToggle: Locator;
  /** The fill of the password strength meter (no data-test, no role). Read it with `passwordStrengthPercent()`. */
  readonly passwordStrengthFill: Locator;
  readonly submitButton: Locator;
  /** Server-side error block shown after a 4xx from POST /users/register. */
  readonly registerError: Locator;

  /** Every GET /postcode-lookup this page has made since it was created. */
  readonly addressLookups: ApiCallTracker;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Customer registration' });
    this.form = page.getByTestId('register-form');
    this.firstName = page.getByTestId('first-name');
    this.lastName = page.getByTestId('last-name');
    this.dob = page.getByTestId('dob');
    this.country = page.getByTestId('country');
    this.postalCode = page.getByTestId('postal_code');
    this.houseNumber = page.getByTestId('house_number');
    this.street = page.getByTestId('street');
    this.city = page.getByTestId('city');
    this.state = page.getByTestId('state');
    this.phone = page.getByTestId('phone');
    this.email = page.getByTestId('email');
    this.password = page.getByTestId('password');
    // The toggle is the only button inside the <app-password-input> component (component tag, not layout).
    // eslint-disable-next-line playwright/no-raw-locators -- no role name or data-test exists; see ADR 005
    this.passwordToggle = page.locator('app-password-input').getByRole('button');
    // eslint-disable-next-line playwright/no-raw-locators -- no role or data-test exists; see ADR 005
    this.passwordStrengthFill = page.locator('.password-strength .strength-bar .fill');
    this.submitButton = page.getByRole('button', { name: 'Register', exact: true });
    this.registerError = page.getByTestId('register-error');
    this.addressLookups = trackApiCalls(page, 'GET', '/postcode-lookup');
  }

  async goto(): Promise<void> {
    await this.page.goto(RegisterPage.path);
  }

  /** The input, select or textarea of a field by its data-test value. */
  field(name: RegistrationField): Locator {
    return this.page.getByTestId(name);
  }

  /** The client-side error under a field (`<field>-error`). */
  fieldError(name: RegistrationField): Locator {
    return this.page.getByTestId(`${name}-error`);
  }

  /**
   * The visible <label> whose `for` matches the field's input id (AUTH-TC-017 step 5).
   * Throws if the input has no id, because then no label can be associated with it.
   */
  async labelFor(name: RegistrationField): Promise<Locator> {
    const id = await this.field(name).getAttribute('id');
    if (!id) throw new Error(`Registration field "${name}" has no id, so no <label for> can point to it.`);
    // Raw locator by design: the label-to-input association is what is tested; see ADR 005.
    return this.form.locator(`label[for="${id}"]`);
  }

  /**
   * Fill the form. Fields that are undefined are left untouched. Order: names, DOB, country,
   * postal code, house number, then (after the postcode lookup has settled) street, city, state,
   * phone, email, password. This way the lookup can never overwrite typed street/city/state.
   */
  async fillForm(data: RegistrationForm): Promise<void> {
    await fillIfDefined(this.firstName, data.firstName);
    await fillIfDefined(this.lastName, data.lastName);
    await fillIfDefined(this.dob, data.dob);

    const triggersLookup =
      data.country !== undefined && data.postalCode !== undefined && data.houseNumber !== undefined;
    const lookup = triggersLookup ? this.waitForAddressLookup() : null;
    if (data.country !== undefined) await this.country.selectOption(data.country);
    await fillIfDefined(this.postalCode, data.postalCode);
    await fillIfDefined(this.houseNumber, data.houseNumber);
    if (lookup) await lookup;

    await fillIfDefined(this.street, data.street);
    await fillIfDefined(this.city, data.city);
    await fillIfDefined(this.state, data.state);
    await fillIfDefined(this.phone, data.phone);
    await fillIfDefined(this.email, data.email);
    await fillIfDefined(this.password, data.password);
  }

  /**
   * Wait until the postcode lookup that the NEXT action triggers has settled, and return its
   * last response (any status). Create the promise before the action, await it after:
   *
   *   const lookup = registerPage.waitForAddressLookup({ country: 'NL', postcode: '1234AB', house_number: '42' });
   *   await registerPage.houseNumber.fill('42');
   *   expect((await lookup).status()).toBe(200);
   *
   * "Settled" means: a matching response arrived, every other lookup in flight has finished
   * (the app sends the same lookup twice), and for a 200 the app has written the returned street
   * into the Street field. After that, typing into Street, City or State is safe.
   */
  async waitForAddressLookup(query?: Partial<PostcodeLookupQuery>): Promise<Response> {
    const firstNew = this.addressLookups.requests.length;
    const expectedQuery = Object.fromEntries(
      Object.entries(query ?? {}).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    const first = await waitForApiResponse(this.page, 'GET', '/postcode-lookup', { query: expectedQuery });
    await this.addressLookups.idle();
    const last = (await this.addressLookups.lastResponse()) ?? first;

    const responses = await Promise.all(
      this.addressLookups.requests.slice(firstNew).map((request) => request.response()),
    );
    const streets: string[] = [];
    for (const response of responses) {
      if (response?.ok()) streets.push(((await response.json()) as PostcodeLookupResult).street);
    }
    if (streets.length > 0) await this.waitForStreetValue(streets);
    return last;
  }

  /** Bounded wait (10 s) until the app has written one of the looked-up streets into Street. */
  private async waitForStreetValue(expected: string[]): Promise<void> {
    await this.street.evaluate(
      (input, streets) =>
        new Promise<void>((resolve, reject) => {
          const element = input as HTMLInputElement;
          const deadline = Date.now() + 10_000;
          const check = (): void => {
            if (streets.includes(element.value)) return resolve();
            if (Date.now() > deadline) {
              return reject(
                new Error(`Street was not filled by the postcode lookup (value "${element.value}").`),
              );
            }
            window.setTimeout(check, 50);
          };
          check();
        }),
      expected,
    );
  }

  /** Click Register and return the POST /users/register response (any status). */
  async submitAndWaitForResponse(): Promise<Response> {
    const response = waitForApiResponse(this.page, 'POST', '/users/register');
    await this.submitButton.click();
    return response;
  }

  /** Type into Password one key at a time (keyboard events, as a user would). */
  async typePasswordKeyByKey(value: string): Promise<void> {
    await this.password.pressSequentially(value);
  }

  /** Clear Password with select-all and Delete. */
  async clearPasswordWithKeyboard(): Promise<void> {
    await this.password.press('ControlOrMeta+a');
    await this.password.press('Delete');
  }

  /**
   * Strength meter fill width in percent (0 to 100), read from the fill's inline width
   * (falls back to the rendered width relative to the bar). Poll it in the test:
   *
   *   await expect.poll(() => registerPage.passwordStrengthPercent()).toBeGreaterThan(0);
   */
  async passwordStrengthPercent(): Promise<number> {
    return this.passwordStrengthFill.evaluate((element) => {
      const fill = element as HTMLElement;
      if (fill.style.width.endsWith('%')) return Number.parseFloat(fill.style.width);
      const barWidth = fill.parentElement?.getBoundingClientRect().width ?? 0;
      return barWidth === 0 ? 0 : (fill.getBoundingClientRect().width / barWidth) * 100;
    });
  }
}

async function fillIfDefined(locator: Locator, value: string | undefined): Promise<void> {
  if (value !== undefined) await locator.fill(value);
}

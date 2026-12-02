import type { RegisterPayload } from './api/types';
import { utcDateYearsAgo } from './dates';
import { env } from './env';
import {
  registrationData,
  signupData,
  stringOfLength,
  type LimitedField,
  type PersonName,
} from './test-data';

/**
 * Data factories for signup and other account-creating tests: generated values (unique emails,
 * relative dates, over-long strings) built from the static data in test-data/.
 * See docs/adr/007-test-data-accounts-and-dates.md and docs/adr/015-test-data-files.md.
 */

/** Re-exported for existing imports; the source is utils/test-data.ts. */
export { registrationData, stringOfLength };

let lastEmailTimestamp = 0;
const WORKER_SLOTS = 100;

export interface UniqueEmailOptions {
  /**
   * Domain after the '@' (default: registration.json uniqueEmail.defaultDomain, 'example.com').
   * AUTH-TC-033 (f)/(g) use 'b' and 'b.c'.
   */
  domain?: string;
  /** Clock override for unit checks of the factory. Tests never pass it. */
  now?: number;
}

/**
 * A unique throwaway email: qa+<yyyymmddhhmmssSSS>@example.com (UTC), as the human decided
 * on 2026-11-19. Call it once per account to create (one per variant iteration).
 *
 *   uniqueEmail()                   -> qa+20261202093015123@example.com
 *   uniqueEmail({ domain: 'b.c' })  -> qa+20261202093015223@b.c   (same uniqueness guarantees)
 *
 * Uniqueness: within one worker the timestamp only moves forward; across parallel workers each
 * worker uses only milliseconds whose last two digits equal its TEST_PARALLEL_INDEX (mod 100),
 * so two workers can never produce the same local part, whatever the domain. The timestamp is at
 * most 99 ms in the future.
 */
export function uniqueEmail(options: UniqueEmailOptions = {}): string {
  const { domain = registrationData.uniqueEmail.defaultDomain, now = Date.now() } = options;
  if (domain === '' || /[@\s]/.test(domain)) {
    throw new Error(`uniqueEmail: domain must be non-empty and contain no '@' or whitespace (got "${domain}").`);
  }
  const slot = env.parallelIndex % WORKER_SLOTS;
  let timestamp = Math.max(now, lastEmailTimestamp + 1);
  timestamp += (slot - (timestamp % WORKER_SLOTS) + WORKER_SLOTS) % WORKER_SLOTS;
  lastEmailTimestamp = timestamp;
  const digits = new Date(timestamp).toISOString().replace(/\D/g, ''); // yyyymmddhhmmssSSS
  return `${registrationData.uniqueEmail.localPartPrefix}${digits}@${domain}`;
}

/**
 * The default adult date of birth: today (UTC) minus registration.json adultAgeYears (30).
 * Call it inside the test, after the relativeDateWindow() skip line.
 */
export function adultDob(): string {
  return utcDateYearsAgo(registrationData.adultAgeYears);
}

/** A value exactly at the server maximum of a field (signup.json fieldLimits): atMaxLength('first-name') -> 40 x 'A'. */
export function atMaxLength(field: LimitedField): string {
  const limit = signupData.fieldLimits[field];
  return stringOfLength(limit.max, limit.fill);
}

/** A value one character over the server maximum of a field: overMaxLength('street') -> 71 x 'S'. */
export function overMaxLength(field: LimitedField): string {
  const limit = signupData.fieldLimits[field];
  return stringOfLength(limit.max + 1, limit.fill);
}

/**
 * A PersonName as the first_name/last_name of a register body:
 *   buildRegisterPayload(payloadName(signupData.cases['AUTH-TC-003'].name))
 * The UI form uses the same keys as PersonName, so spread it there: buildRegistrationForm({ ...name }).
 */
export function payloadName(person: PersonName): Pick<RegisterPayload, 'first_name' | 'last_name'> {
  return { first_name: person.firstName, last_name: person.lastName };
}

/**
 * A valid POST /users/register body: the CSV default person and NL address, DOB today-30y (UTC),
 * a new unique email and the fake password. Override any field; `address` overrides are merged.
 *
 *   buildRegisterPayload(payloadName(signupData.cases['AUTH-TC-003'].name))
 *   buildRegisterPayload({ address: { street: overMaxLength('street') } })
 */
export function buildRegisterPayload(
  overrides: Partial<Omit<RegisterPayload, 'address'>> & { address?: Partial<RegisterPayload['address']> } = {},
): RegisterPayload {
  const { address, ...rest } = overrides;
  const nl = registrationData.nlAddress;
  return {
    first_name: registrationData.person.firstName,
    last_name: registrationData.person.lastName,
    dob: adultDob(),
    phone: registrationData.person.phone,
    email: uniqueEmail(),
    password: registrationData.password,
    ...rest,
    address: {
      street: nl.street,
      house_number: nl.houseNumber,
      city: nl.city,
      state: nl.state,
      country: nl.country,
      postal_code: nl.postalCode,
      ...address,
    },
  };
}

/**
 * Values for the UI registration form (pages/register-page.ts `fillForm`). A field that is
 * undefined is left untouched, so `buildRegistrationForm({ dob: undefined })` means
 * "all fields except Date of Birth".
 */
export interface RegistrationForm {
  firstName?: string;
  lastName?: string;
  dob?: string;
  /** Option value ('NL') or visible label ('Netherlands (the)'). */
  country?: string;
  postalCode?: string;
  houseNumber?: string;
  street?: string;
  city?: string;
  state?: string;
  phone?: string;
  email?: string;
  password?: string;
}

/**
 * The CSV default form: Test Customer, DOB today-30y (UTC), NL 1234AB 42 (Street, City and
 * State are left to the postcode lookup), phone 0612345678, a new unique email, the fake password.
 */
export function buildRegistrationForm(overrides: RegistrationForm = {}): RegistrationForm {
  return {
    firstName: registrationData.person.firstName,
    lastName: registrationData.person.lastName,
    dob: adultDob(),
    country: registrationData.nlAddress.country,
    postalCode: registrationData.nlAddress.postalCode,
    houseNumber: registrationData.nlAddress.houseNumber,
    phone: registrationData.person.phone,
    email: uniqueEmail(),
    password: registrationData.password,
    ...overrides,
  };
}

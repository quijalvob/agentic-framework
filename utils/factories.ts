import registration from '../test-data/registration.json';
import type { RegisterPayload } from './api/types';
import { utcDateYearsAgo } from './dates';
import { env } from './env';

/**
 * Data factories for signup and other account-creating tests.
 * See docs/adr/007-test-data-accounts-and-dates.md.
 */

export { registration as registrationData };

let lastEmailTimestamp = 0;
const WORKER_SLOTS = 100;

/**
 * A unique throwaway email: qa+<yyyymmddhhmmssSSS>@example.com (UTC), as the human decided
 * on 2026-11-19. Call it once per account to create (one per variant iteration).
 *
 * Uniqueness: within one worker the timestamp only moves forward; across parallel workers each
 * worker uses only milliseconds whose last two digits equal its TEST_PARALLEL_INDEX (mod 100),
 * so two workers can never produce the same value. The timestamp is at most 99 ms in the future.
 */
export function uniqueEmail(now: number = Date.now()): string {
  const slot = env.parallelIndex % WORKER_SLOTS;
  let timestamp = Math.max(now, lastEmailTimestamp + 1);
  timestamp += (slot - (timestamp % WORKER_SLOTS) + WORKER_SLOTS) % WORKER_SLOTS;
  lastEmailTimestamp = timestamp;
  const digits = new Date(timestamp).toISOString().replace(/\D/g, ''); // yyyymmddhhmmssSSS
  return `qa+${digits}@example.com`;
}

/** A string of exactly `length` characters, e.g. stringOfLength(41, 'A') for "41 x 'A'". */
export function stringOfLength(length: number, char = 'A'): string {
  if (char.length !== 1) throw new Error('stringOfLength: char must be a single character.');
  return char.repeat(length);
}

/**
 * A valid POST /users/register body: the CSV default person and NL address, DOB today-30y (UTC),
 * a new unique email and the fake password. Override any field; `address` overrides are merged.
 *
 *   buildRegisterPayload({ first_name: 'Mass', last_name: 'Assign' })
 *   buildRegisterPayload({ address: { street: stringOfLength(71, 'S') } })
 */
export function buildRegisterPayload(
  overrides: Partial<Omit<RegisterPayload, 'address'>> & { address?: Partial<RegisterPayload['address']> } = {},
): RegisterPayload {
  const { address, ...rest } = overrides;
  const nl = registration.nlAddress;
  return {
    first_name: registration.person.firstName,
    last_name: registration.person.lastName,
    dob: utcDateYearsAgo(30),
    phone: registration.person.phone,
    email: uniqueEmail(),
    password: registration.password,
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
    firstName: registration.person.firstName,
    lastName: registration.person.lastName,
    dob: utcDateYearsAgo(30),
    country: registration.nlAddress.country,
    postalCode: registration.nlAddress.postalCode,
    houseNumber: registration.nlAddress.houseNumber,
    phone: registration.person.phone,
    email: uniqueEmail(),
    password: registration.password,
    ...overrides,
  };
}

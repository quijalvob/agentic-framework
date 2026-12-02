import { REGISTRATION_FIELDS, type RegistrationField } from '../pages/register-page';
import { CUSTOMER_ROUTES } from '../pages/routes';
import appTextsJson from '../test-data/app-texts.json';
import injectionJson from '../test-data/injection.json';
import loginJson from '../test-data/login.json';
import registrationJson from '../test-data/registration.json';
import signupJson from '../test-data/signup.json';
import { dobLabel, type DobDescriptor } from './dates';

/**
 * Typed, read-only access to the JSON files in test-data/ (ADR 015). Specs import their test data
 * and expected app texts from here (or from utils/factories for generated values), never from
 * the JSON files and never as literals.
 *
 *   appTexts          expected texts the app shows or returns (test-data/app-texts.json)
 *   injection         injection payloads shared by signup and login (test-data/injection.json)
 *   registrationData  the default throwaway account (test-data/registration.json)
 *   signupData        signup-only inputs and variant tables (test-data/signup.json)
 *   loginData         login-only inputs and variant tables (test-data/login.json)
 *
 * Loading this module checks the files: a name reference that points nowhere, a duplicate variant
 * key or a missing message fails every test at import with a message naming the file and entry.
 * Everything exported is frozen, so a test can't change data that another test in the worker reads.
 */

// ---------------------------------------------------------------------------------------------
// Load-time checks
// ---------------------------------------------------------------------------------------------

function fail(message: string): never {
  throw new Error(`test-data: ${message}`);
}

function check(condition: boolean, message: string): void {
  if (!condition) fail(message);
}

/** The value named `name` in `dict`, or a clear error naming the referencing entry. */
function pick<T>(dict: Readonly<Record<string, T>>, name: string, where: string): T {
  if (!Object.hasOwn(dict, name)) {
    fail(`${where} refers to "${name}", which is not defined (known: ${Object.keys(dict).join(', ')}).`);
  }
  return dict[name] as T;
}

/** Variant keys are single lower-case letters, unique within a case (ADR 008). */
function checkVariantKeys(where: string, keys: readonly string[]): void {
  const seen = new Set<string>();
  for (const key of keys) {
    check(/^[a-z]$/.test(key), `${where}: variant key "${key}" must be one lower-case letter (ADR 008).`);
    check(!seen.has(key), `${where}: variant key "${key}" is used twice.`);
    seen.add(key);
  }
}

function checkSameKeys(where: string, actual: object, expected: readonly string[]): void {
  const keys = Object.keys(actual).filter((key) => key !== '$comment');
  const missing = expected.filter((key) => !keys.includes(key));
  const extra = keys.filter((key) => !expected.includes(key));
  check(
    missing.length === 0 && extra.length === 0,
    `${where} must have exactly the keys ${expected.join(', ')} (missing: ${missing.join(', ') || 'none'}; unexpected: ${extra.join(', ') || 'none'}).`,
  );
}

type DeepReadonly<T> = T extends readonly (infer U)[]
  ? readonly DeepReadonly<U>[]
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;

function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value as DeepReadonly<T>;
}

// ---------------------------------------------------------------------------------------------
// Small helpers that build values from the data
// ---------------------------------------------------------------------------------------------

/** A string of exactly `length` characters, e.g. stringOfLength(41, 'A') for "41 x 'A'". */
export function stringOfLength(length: number, char = 'A'): string {
  if (char.length !== 1) throw new Error('stringOfLength: char must be a single character.');
  return char.repeat(length);
}

/** First and last name, as in registration.json `person` and the signup.json case entries. */
export interface PersonName {
  readonly firstName: string;
  readonly lastName: string;
}

/**
 * How the app shows a user's name: '<first> <last>' (nav-menu button, checkout greeting).
 *   displayName(registrationData.person)                                    -> 'Test Customer'
 *   displayName({ firstName: injection.scriptTag, lastName: injection.boldTag })
 */
export function displayName(person: PersonName): string {
  return `${person.firstName} ${person.lastName}`;
}

/** The option label of a country in the registration form, by option value: countryLabel('NL') -> 'Netherlands (the)'. */
export function countryLabel(code: string): string {
  return pick(appTextsJson.countries, code, `countryLabel('${code}')`);
}

const GREETING_NAME = '{name}';
check(
  appTextsJson.checkoutPage.signedInGreeting.includes(GREETING_NAME),
  `app-texts.json checkoutPage.signedInGreeting must contain the placeholder ${GREETING_NAME}.`,
);

/** The checkout step 2 text for a logged-in user (AUTH-TC-009): checkoutGreeting(displayName(person)). */
export function checkoutGreeting(name: string): string {
  return appTextsJson.checkoutPage.signedInGreeting.replace(GREETING_NAME, name);
}

/** The ADR 007 timestamp placeholder used in labels: qa+<yyyymmddhhmmssSSS>@example.com. */
const UNIQUE_EMAIL_TIMESTAMP_LABEL = '<yyyymmddhhmmssSSS>';

/** The label of a `uniqueEmail({ domain })` value, for variant titles: 'qa+<yyyymmddhhmmssSSS>@b'. */
export function uniqueEmailLabel(domain: string = registrationJson.uniqueEmail.defaultDomain): string {
  return `${registrationJson.uniqueEmail.localPartPrefix}${UNIQUE_EMAIL_TIMESTAMP_LABEL}@${domain}`;
}

// ---------------------------------------------------------------------------------------------
// app-texts.json
// ---------------------------------------------------------------------------------------------

/**
 * An identical text is stored once (human decision 2026-12-02). Texts that several producers show
 * identically go in `sharedFieldErrors`; storing one twice fails here, naming both places.
 */
function checkNoDuplicateTexts(file: string, root: object): void {
  const firstPlace = new Map<string, string>();
  const walk = (node: object, path: string): void => {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$comment') continue;
      const place = path ? `${path}.${key}` : key;
      if (value !== null && typeof value === 'object') {
        walk(value, place);
      } else if (typeof value === 'string') {
        const first = firstPlace.get(value);
        check(
          first === undefined,
          `${file}: "${value}" is stored at ${first} and at ${place}. Store an identical text once (sharedFieldErrors).`,
        );
        firstPlace.set(value, place);
      }
    }
  };
  walk(root, '');
}

checkNoDuplicateTexts('app-texts.json', appTextsJson);

const { sharedFieldErrors, ...appTextGroups } = appTextsJson;
const ownRegisterRequired = Object.keys(appTextGroups.registerPage.required);
const sharedRequired = Object.keys(sharedFieldErrors.required).filter((key) => key !== '$comment');
check(
  sharedRequired.every((key) => !ownRegisterRequired.includes(key)),
  'app-texts.json: a field in sharedFieldErrors.required must not also be in registerPage.required.',
);
checkSameKeys(
  'app-texts.json registerPage.required + sharedFieldErrors.required',
  { ...appTextGroups.registerPage.required, ...sharedFieldErrors.required },
  REGISTRATION_FIELDS,
);
const registerPageRequired: Readonly<Record<RegistrationField, string>> = {
  ...appTextGroups.registerPage.required,
  ...sharedFieldErrors.required,
};

/**
 * Expected texts the app shows or returns, grouped by API, page or component.
 * `registerPage.required` (all 12 fields) and `loginPage.required` (email, password) include the
 * texts that both pages share; in the JSON they are stored once, in `sharedFieldErrors`.
 */
export const appTexts = deepFreeze({
  ...appTextGroups,
  registerPage: { ...appTextGroups.registerPage, required: registerPageRequired },
  loginPage: { ...appTextGroups.loginPage, required: sharedFieldErrors.required },
});

// ---------------------------------------------------------------------------------------------
// injection.json
// ---------------------------------------------------------------------------------------------

check(
  injectionJson.imgOnerror.includes(`src=${injectionJson.imgOnerrorSrc} `),
  'injection.json imgOnerrorSrc must be the src value inside imgOnerror.',
);

/** Injection payloads typed or sent as plain data (AUTH-TC-009, 025, 031). */
export const injection = deepFreeze({ ...injectionJson });

// ---------------------------------------------------------------------------------------------
// registration.json
// ---------------------------------------------------------------------------------------------

/**
 * The default throwaway account: person, fake passwords, adult age, NL address (with the country's
 * option label from app-texts.json), the unique-email format and the in-stock product name.
 */
export const registrationData = deepFreeze({
  ...registrationJson,
  nlAddress: {
    ...registrationJson.nlAddress,
    countryLabel: countryLabel(registrationJson.nlAddress.country),
  },
});

// ---------------------------------------------------------------------------------------------
// signup.json
// ---------------------------------------------------------------------------------------------

/** Registration fields with a server maximum length (signup.json fieldLimits). */
export type LimitedField = keyof typeof signupJson.fieldLimits;

const LIMITED_FIELDS = Object.keys(signupJson.fieldLimits) as LimitedField[];
for (const field of LIMITED_FIELDS) {
  const limit = signupJson.fieldLimits[field];
  check(
    (REGISTRATION_FIELDS as readonly string[]).includes(field),
    `signup.json fieldLimits.${field} is not a registration field (data-test value).`,
  );
  check(Number.isInteger(limit.max) && limit.max > 0, `signup.json fieldLimits.${field}.max must be a positive integer.`);
  check(limit.fill.length === 1, `signup.json fieldLimits.${field}.fill must be a single character.`);
}
checkSameKeys('app-texts.json usersApi.register.maxLength', appTextsJson.usersApi.register.maxLength, LIMITED_FIELDS);
countryLabel(signupJson.anyPostcodeCountry);

const signupCases = signupJson.cases;
const signupDob = (name: string, where: string): string => pick(signupJson.dobs, name, where);

/** A message of POST /users/register named in a variant table ('under18', 'over75', ...). */
function registerMessage(name: string, where: string): string {
  const message = pick<unknown>(appTextsJson.usersApi.register, name, where);
  if (typeof message !== 'string') fail(`${where} refers to "${name}", which is a group, not a message.`);
  return message;
}

interface RawDob {
  yearsAgo?: number;
  plusDays?: number;
  date?: string;
}

function toDobDescriptor(raw: RawDob, where: string): DobDescriptor {
  if (raw.date !== undefined) {
    check(raw.yearsAgo === undefined && raw.plusDays === undefined, `${where}: use either date or yearsAgo/plusDays.`);
    return { date: signupDob(raw.date, where) };
  }
  const { yearsAgo, plusDays = 0 } = raw;
  if (yearsAgo === undefined || !Number.isInteger(yearsAgo) || !Number.isInteger(plusDays)) {
    fail(`${where}: a relative date needs integer yearsAgo (and optional integer plusDays).`);
  }
  return { yearsAgo, plusDays };
}

/** One AUTH-TC-005 variant: a date of birth outside 18 to 75 and the server message it gets. */
export interface DobRejectedVariant {
  readonly key: string;
  readonly label: string;
  readonly dob: DobDescriptor;
  readonly error: string;
}

/** One AUTH-TC-006 variant: a date of birth on a boundary inside 18 to 75. */
export interface DobAcceptedVariant {
  readonly key: string;
  readonly label: string;
  readonly dob: DobDescriptor;
}

/** One AUTH-TC-012 variant: a Date of Birth value in a wrong format. */
export interface DobFormatVariant {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

/** One AUTH-TC-013 variant: a country with its rejected and accepted postal codes. */
export interface PostcodeVariant {
  readonly key: string;
  /** The country's option value (also the title label, ADR 008). */
  readonly label: string;
  readonly country: string;
  readonly countryLabel: string;
  readonly rejected: readonly string[];
  readonly accepted: readonly string[];
}

const tc005: DobRejectedVariant[] = signupCases['AUTH-TC-005'].variants.map((variant) => {
  const where = `signup.json AUTH-TC-005 (${variant.key})`;
  const dob = toDobDescriptor(variant.dob, where);
  return { key: variant.key, label: dobLabel(dob), dob, error: registerMessage(variant.error, where) };
});

const tc006: DobAcceptedVariant[] = signupCases['AUTH-TC-006'].variants.map((variant) => {
  const dob = toDobDescriptor(variant.dob, `signup.json AUTH-TC-006 (${variant.key})`);
  return { key: variant.key, label: dobLabel(dob), dob };
});

const tc012: DobFormatVariant[] = signupCases['AUTH-TC-012'].variants.map((variant) => {
  const value = signupDob(variant.dob, `signup.json AUTH-TC-012 (${variant.key})`);
  return { key: variant.key, label: value, value };
});

type RawPostcode = string | { fill: string; length: number };
const toPostcode = (value: RawPostcode): string =>
  typeof value === 'string' ? value : stringOfLength(value.length, value.fill);

const tc013: PostcodeVariant[] = signupCases['AUTH-TC-013'].variants.map((variant) => ({
  key: variant.key,
  label: variant.country,
  country: variant.country,
  countryLabel: countryLabel(variant.country),
  rejected: (variant.rejected as readonly RawPostcode[]).map(toPostcode),
  accepted: (variant.accepted as readonly RawPostcode[]).map(toPostcode),
}));

checkVariantKeys('signup.json AUTH-TC-005', tc005.map((variant) => variant.key));
checkVariantKeys('signup.json AUTH-TC-006', tc006.map((variant) => variant.key));
checkVariantKeys('signup.json AUTH-TC-012', tc012.map((variant) => variant.key));
checkVariantKeys('signup.json AUTH-TC-013', tc013.map((variant) => variant.key));

/**
 * Signup inputs (test-data/signup.json) with every name reference resolved:
 * - `fieldLimits[field]` `{ max, fill }`: build values with `atMaxLength(field)` / `overMaxLength(field)` (utils/factories)
 * - `anyPostcodeCountry`: option value of the country that accepts any postal code ('AQ'); label via `countryLabel()`
 * - `dobs`: named fixed dates
 * - `cases['AUTH-TC-NNN']`: one-case data and the variant tables (`variants`, with `key` and `label`)
 */
export const signupData = deepFreeze({
  fieldLimits: signupJson.fieldLimits,
  anyPostcodeCountry: signupJson.anyPostcodeCountry,
  dobs: signupJson.dobs,
  cases: {
    'AUTH-TC-002': signupCases['AUTH-TC-002'],
    'AUTH-TC-003': signupCases['AUTH-TC-003'],
    'AUTH-TC-004': signupCases['AUTH-TC-004'],
    'AUTH-TC-005': { variants: tc005 },
    'AUTH-TC-006': { variants: tc006 },
    'AUTH-TC-008': { invalidDob: signupDob(signupCases['AUTH-TC-008'].invalidDob, 'signup.json AUTH-TC-008 invalidDob') },
    'AUTH-TC-012': {
      variants: tc012,
      validDob: signupDob(signupCases['AUTH-TC-012'].validDob, 'signup.json AUTH-TC-012 validDob'),
    },
    'AUTH-TC-013': { variants: tc013 },
    'AUTH-TC-014': signupCases['AUTH-TC-014'],
    'AUTH-TC-015': signupCases['AUTH-TC-015'],
    'AUTH-TC-016': signupCases['AUTH-TC-016'],
  },
});

// ---------------------------------------------------------------------------------------------
// login.json
// ---------------------------------------------------------------------------------------------

const loginCases = loginJson.cases;
/** A customer route by its key in CUSTOMER_ROUTES (pages/routes.ts): page objects own every route. */
const customerRoute = (name: string, where: string): string => pick(CUSTOMER_ROUTES, name, where);

/** One AUTH-TC-024 variant: a customer route opened anonymously. */
export interface RouteVariant {
  readonly key: string;
  /** The route (also the title label). */
  readonly label: string;
  readonly path: string;
}

/** One AUTH-TC-032 variant: a password of a given length typed on the login form. */
export interface PasswordVariant {
  readonly key: string;
  readonly label: string;
  readonly password: string;
}

/** One AUTH-TC-033 variant (a) to (e): a malformed email typed as is. */
export interface EmailVariant {
  readonly key: string;
  readonly label: string;
  readonly email: string;
}

/** One AUTH-TC-033 variant (f), (g): a unique email with this domain. Build it in the test: `uniqueEmail({ domain })`. */
export interface EmailDomainVariant {
  readonly key: string;
  /** 'qa+<yyyymmddhhmmssSSS>@<domain>' */
  readonly label: string;
  readonly domain: string;
}

const tc024: RouteVariant[] = loginCases['AUTH-TC-024'].variants.map((variant) => {
  const path = customerRoute(variant.route, `login.json AUTH-TC-024 (${variant.key})`);
  return { key: variant.key, label: path, path };
});

const toPasswordVariant = (variant: { key: string; password: string }): PasswordVariant => ({
  key: variant.key,
  label: variant.password,
  password: variant.password,
});
const tc032 = {
  rejected: loginCases['AUTH-TC-032'].rejected.map(toPasswordVariant),
  accepted: loginCases['AUTH-TC-032'].accepted.map(toPasswordVariant),
};

const tc033 = {
  rejected: loginCases['AUTH-TC-033'].rejected.map(
    (variant): EmailVariant => ({ key: variant.key, label: variant.email, email: variant.email }),
  ),
  accepted: loginCases['AUTH-TC-033'].accepted.map(
    (variant): EmailDomainVariant => ({ key: variant.key, label: uniqueEmailLabel(variant.domain), domain: variant.domain }),
  ),
};

checkVariantKeys('login.json AUTH-TC-024', tc024.map((variant) => variant.key));
checkVariantKeys('login.json AUTH-TC-032', [...tc032.rejected, ...tc032.accepted].map((variant) => variant.key));
checkVariantKeys('login.json AUTH-TC-033', [...tc033.rejected, ...tc033.accepted].map((variant) => variant.key));

/**
 * Login inputs and expected values (test-data/login.json) with every name reference resolved:
 * - `wrongPassword`, `tokenLifetimeSeconds`, `googleOAuth`
 * - `cases['AUTH-TC-NNN']`: one-case data and the variant tables (with `key` and `label`); route keys
 *   are resolved to paths from CUSTOMER_ROUTES (pages/routes.ts)
 */
export const loginData = deepFreeze({
  wrongPassword: loginJson.wrongPassword,
  tokenLifetimeSeconds: loginJson.tokenLifetimeSeconds,
  googleOAuth: loginJson.googleOAuth,
  cases: {
    'AUTH-TC-024': { variants: tc024 },
    'AUTH-TC-027': loginCases['AUTH-TC-027'],
    'AUTH-TC-032': tc032,
    'AUTH-TC-033': tc033,
    'AUTH-TC-036': {
      protectedRoute: customerRoute(loginCases['AUTH-TC-036'].protectedRoute, 'login.json AUTH-TC-036 protectedRoute'),
    },
  },
});

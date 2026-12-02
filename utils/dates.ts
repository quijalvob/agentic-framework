/**
 * Relative dates for test data, always computed from the current UTC date.
 * See docs/adr/007-test-data-accounts-and-dates.md.
 */

/** Format a Date as YYYY-MM-DD using its UTC fields. */
export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Today (UTC) minus `years` years, plus `plusDays` days, as YYYY-MM-DD.
 *
 *   utcDateYearsAgo(18)     -> the 18th birthday is today
 *   utcDateYearsAgo(18, 1)  -> the 18th birthday is tomorrow
 *   utcDateYearsAgo(30)     -> 30 years ago (use adultDob() from utils/factories for the default adult)
 *
 * On 29 February the "years ago" day does not exist and rolls over to 1 March;
 * `relativeDateWindow()` makes tests skip that day.
 */
export function utcDateYearsAgo(years: number, plusDays = 0, now: Date = new Date()): string {
  const date = new Date(
    Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate() + plusDays),
  );
  return formatUtcDate(date);
}

/**
 * A date of birth as stored in a variant table (ADR 008, ADR 015): either relative to today (UTC)
 * or a fixed date. Tables hold descriptors, never computed dates. Resolve them inside the test,
 * after the `relativeDateWindow()` skip line, with `resolveDob()`.
 */
export type DobDescriptor =
  | { readonly yearsAgo: number; readonly plusDays: number }
  | { readonly date: string };

/** The YYYY-MM-DD value of a descriptor: `utcDateYearsAgo(yearsAgo, plusDays)` or the fixed date. */
export function resolveDob(dob: DobDescriptor, now: Date = new Date()): string {
  return 'date' in dob ? dob.date : utcDateYearsAgo(dob.yearsAgo, dob.plusDays, now);
}

/**
 * The CSV label of a descriptor, used in variant test titles (ADR 008):
 * `{ yearsAgo: 18, plusDays: 1 }` -> `<today-18y+1d>`, `{ yearsAgo: 75, plusDays: 0 }` -> `<today-75y>`,
 * `{ date: '2030-01-01' }` -> `2030-01-01`.
 */
export function dobLabel(dob: DobDescriptor): string {
  if ('date' in dob) return dob.date;
  const days = dob.plusDays === 0 ? '' : `${dob.plusDays > 0 ? '+' : ''}${dob.plusDays}d`;
  return `<today-${dob.yearsAgo}y${days}>`;
}

export interface RunWindow {
  /** true when relative dates computed now are reliable. */
  safe: boolean;
  /** Why the window is unsafe (empty when safe). Use it as the skip reason. */
  reason: string;
}

const MIDNIGHT_MARGIN_MINUTES = 5;

/**
 * Tests that use relative dates must not run within 5 minutes of 00:00 UTC (the server
 * may already be on the other date) or on 29 February (the "years ago" day does not exist).
 *
 * Use it as the first line of the test body, before any date is computed:
 *
 *   const dateWindow = relativeDateWindow();
 *   test.skip(!dateWindow.safe, dateWindow.reason);
 */
export function relativeDateWindow(now: Date = new Date()): RunWindow {
  if (now.getUTCMonth() === 1 && now.getUTCDate() === 29) {
    return { safe: false, reason: 'Relative dates are unreliable on 29 February (UTC); run on another day.' };
  }
  const minutesIntoDay = now.getUTCHours() * 60 + now.getUTCMinutes();
  if (minutesIntoDay < MIDNIGHT_MARGIN_MINUTES || minutesIntoDay >= 24 * 60 - MIDNIGHT_MARGIN_MINUTES) {
    return {
      safe: false,
      reason: `Relative dates are unreliable within ${MIDNIGHT_MARGIN_MINUTES} minutes of 00:00 UTC; run again later.`,
    };
  }
  return { safe: true, reason: '' };
}

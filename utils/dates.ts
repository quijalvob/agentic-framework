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
 *   utcDateYearsAgo(30)     -> a safe adult date of birth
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

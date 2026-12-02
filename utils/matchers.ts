/**
 * Regular expressions built from data, for assertions whose CSV expectation is a pattern
 * rather than an exact value (ADR 015). Specs use these instead of regex literals.
 */

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Any value of exactly `length` characters ("Textbox 'Password *' contains N characters").
 * Derive the length from the data: `toHaveValue(ofLength(registrationData.password.length))`.
 */
export function ofLength(length: number): RegExp {
  if (!Number.isInteger(length) || length < 0) throw new Error(`ofLength: length must be a non-negative integer (got ${length}).`);
  return new RegExp(`^.{${length}}$`);
}

/** A URL that ends with this path, for `toHaveURL`: `toHaveURL(urlEndsWith(LoginPage.path))`. */
export function urlEndsWith(path: string): RegExp {
  return new RegExp(`${escapeRegExp(path)}$`);
}

/**
 * A text that ends with `suffix`, optionally followed by whitespace (AUTH-TC-017: every required
 * label ends with '*'): `toHaveText(textEndsWith(appTexts.registerPage.requiredLabelMarker))`.
 */
export function textEndsWith(suffix: string): RegExp {
  return new RegExp(`${escapeRegExp(suffix)}\\s*$`);
}

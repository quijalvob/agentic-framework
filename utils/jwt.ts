/**
 * Decode the payload of a JWT without verifying it. Use it to read claims such as `role` or `exp`.
 * Never log or attach the token itself.
 */
export function decodeJwtPayload<T extends Record<string, unknown> = Record<string, unknown>>(token: string): T {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) {
    throw new Error('decodeJwtPayload: the value is not a JWT (expected 3 dot-separated parts).');
  }
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as T;
}

/** Standard and Toolshop-specific claims seen in the access_token. */
export interface ToolshopJwtClaims extends Record<string, unknown> {
  sub: string;
  role: string;
  iat: number;
  exp: number;
}

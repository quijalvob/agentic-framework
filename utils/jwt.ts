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

/**
 * The token with the first character of its signature (the first character after the second '.')
 * replaced by a different base64url character (AUTH-TC-027 <tampered-token>). Header and payload are
 * unchanged, so only the signature check can reject it. The first character is used because it always
 * changes the decoded signature bytes; the last one may only change unused padding bits.
 */
export function tamperJwtSignature(token: string): string {
  const parts = token.split('.');
  const signature = parts[2];
  if (parts.length !== 3 || !signature) {
    throw new Error('tamperJwtSignature: the value is not a JWT (expected 3 dot-separated parts).');
  }
  const replacement = signature[0] === 'A' ? 'B' : 'A';
  return `${parts[0]}.${parts[1]}.${replacement}${signature.slice(1)}`;
}

/** Standard and Toolshop-specific claims seen in the access_token. */
export interface ToolshopJwtClaims extends Record<string, unknown> {
  sub: string;
  role: string;
  iat: number;
  exp: number;
}

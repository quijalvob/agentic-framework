import path from 'node:path';
import dotenv from 'dotenv';

/**
 * Single source of truth for runtime configuration.
 * Loads `.env` from the project root once, for the runner and every worker.
 * Never hard-code URLs or credentials elsewhere: import them from here.
 */
const PROJECT_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env'), quiet: true });

/** `||` (not `??`) so an empty value in `.env` still falls back to the default. */
export const env = {
  baseUrl: process.env.BASE_URL || 'https://practicesoftwaretesting.com',
  apiUrl: process.env.API_URL || 'https://api.practicesoftwaretesting.com',
  isCI: !!process.env.CI,
  /** Playwright sets TEST_PARALLEL_INDEX in each worker (0, 1, 2, ...). 0 in the runner process. */
  parallelIndex: Number(process.env.TEST_PARALLEL_INDEX ?? 0),
} as const;

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. Add it to the .env file in the project root (see docs/conventions.md, section 7).`,
    );
  }
  return value;
}

export type Role = 'admin' | 'customer';

export interface Credentials {
  email: string;
  password: string;
}

/** Read lazily so that `playwright test --list` works without credentials. */
export function credentialsFor(role: Role): Credentials {
  const prefix = role.toUpperCase();
  return {
    email: requireEnv(`${prefix}_EMAIL`),
    password: requireEnv(`${prefix}_PASSWORD`),
  };
}

/** Absolute paths of the storageState files written by the `setup` project, one per role. */
export const STORAGE_STATE: Record<Role, string> = {
  admin: path.join(PROJECT_ROOT, '.auth', 'admin.json'),
  customer: path.join(PROJECT_ROOT, '.auth', 'customer.json'),
};

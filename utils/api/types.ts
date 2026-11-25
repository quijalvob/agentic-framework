/**
 * Request and response types for the Toolshop API (https://api.practicesoftwaretesting.com).
 * Only fields that were observed live are typed. Everything else is `unknown`, so a test
 * never relies on a guessed shape.
 */

export type Address = {
  street: string;
  house_number: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
};

/** A complete, valid POST /users/register body. */
export type RegisterPayload = {
  first_name: string;
  last_name: string;
  dob: string;
  phone: string;
  email: string;
  password: string;
  address: Address;
};

/**
 * What POST /users/register accepts in tests: any subset of the valid body, plus extra keys
 * (privileged fields such as `role` for AUTH-TC-003, or `{}` for AUTH-TC-008).
 */
export type RegisterRequestBody = Partial<Omit<RegisterPayload, 'address'>> & {
  address?: Partial<Address>;
} & Record<string, unknown>;

export interface LoginRequest {
  email: string;
  password: string;
}

/** 201 body of POST /users/register (checked live 2026-11-25). The password is never returned. */
export interface RegisterResponse {
  id: string;
  first_name: string;
  last_name: string;
  dob: string;
  phone: string;
  email: string;
  created_at: string;
  address: Partial<Address>;
  [key: string]: unknown;
}

/** An account created by `usersApi.createAccount()`: the payload that was sent plus the new account's id. */
export type CreatedAccount = RegisterPayload & { id: string };

/** POST /users/login 200, and GET /users/refresh 200 (same shape, checked live 2026-11-25). */
export interface LoginResponse {
  access_token: string;
  /** 'bearer' */
  token_type: string;
  /** Lifetime in seconds (300). */
  expires_in: number;
  [key: string]: unknown;
}

/** GET /users/refresh 200: a new token. The old token is rejected from then on (checked live 2026-11-25). */
export type RefreshResponse = LoginResponse;

/** GET /users/me 200 (fields used by the signup cases; the rest is untyped). */
export interface UserProfile {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  totp_enabled: boolean;
  provider: string | null;
  [key: string]: unknown;
}

/** 422 body of POST /users/register: field path to messages, e.g. { 'address.street': ['...'] }. */
export type FieldErrors = Record<string, string[]>;

/**
 * Generic message body, e.g. 403 { message: 'Forbidden' }. Also: GET /users/logout 200
 * { message: 'Successfully logged out' }, GET /users/me 401 { message: 'Unauthorized' },
 * GET /users/refresh 401 { message: 'Token is not valid' }.
 */
export interface MessageBody {
  message: string;
  [key: string]: unknown;
}

/** 401 body of POST /users/login: { error: 'Unauthorized' }. */
export interface ErrorBody {
  error: string;
}

export interface PostcodeLookupQuery {
  country: string;
  postcode: string;
  house_number: string;
}

/** GET /postcode-lookup 200. */
export interface PostcodeLookupResult {
  street: string;
  house_number: string;
  city: string;
  state: string;
  country: string;
  postcode: string;
}

/** GET /postcode-lookup 422. */
export interface ValidationErrorBody {
  message: string;
  errors?: FieldErrors;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  in_stock: boolean;
  is_rental: boolean;
  [key: string]: unknown;
}

export interface Paginated<T> {
  current_page: number;
  data: T[];
  last_page: number;
  per_page: number;
  total: number;
}

import type { APIRequestContext, APIResponse } from '@playwright/test';
import type {
  CreatedAccount,
  LoginRequest,
  LoginResponse,
  RegisterPayload,
  RegisterRequestBody,
  RegisterResponse,
} from './types';

/**
 * /users endpoints.
 *
 * Raw methods (`register`, `login`, `me`, `list`, `logout`, `refresh`) return the APIResponse untouched,
 * for any status, so the test asserts status codes and error bodies itself.
 * Precondition helpers (`createAccount`, `loginForToken`) throw when the call does not succeed:
 * use them only to set up a test, never to check the behaviour under test.
 *
 * Call `logout` and `refresh` only with tokens of throwaway accounts, never with the saved demo
 * logins of `role` tests: both make the server reject the token they get, which would break every
 * other test using that saved login (ADR 012).
 */
export class UsersApi {
  constructor(private readonly request: APIRequestContext) {}

  /** POST /users/register. */
  register(body: RegisterRequestBody): Promise<APIResponse> {
    return this.request.post('/users/register', { data: body });
  }

  /**
   * POST /users/login. Keys may be left out, so a test can send `{}` or a body without email or
   * password (AUTH-TC-025).
   */
  login(credentials: Partial<LoginRequest>): Promise<APIResponse> {
    return this.request.post('/users/login', { data: credentials });
  }

  /** GET /users/me, with a bearer token when given. */
  me(accessToken?: string): Promise<APIResponse> {
    return this.request.get('/users/me', { headers: bearer(accessToken) });
  }

  /** GET /users (admin-only user list), with a bearer token when given. */
  list(accessToken?: string): Promise<APIResponse> {
    return this.request.get('/users', { headers: bearer(accessToken) });
  }

  /**
   * GET /users/logout, with a bearer token when given. 200 { message: 'Successfully logged out' };
   * the server rejects the token from then on, even before its exp (checked live 2026-11-25).
   */
  logout(accessToken?: string): Promise<APIResponse> {
    return this.request.get('/users/logout', { headers: bearer(accessToken) });
  }

  /**
   * GET /users/refresh, with a bearer token when given (omit it to send no Authorization header).
   * A 200 body is a `RefreshResponse` with a new token, and the old token is rejected from then on.
   */
  refresh(accessToken?: string): Promise<APIResponse> {
    return this.request.get('/users/refresh', { headers: bearer(accessToken) });
  }

  /**
   * Precondition: register an account and require 201. Returns the payload that was sent plus the
   * new account's `id` (from the 201 body).
   */
  async createAccount(payload: RegisterPayload): Promise<CreatedAccount> {
    const response = await this.register(payload);
    if (response.status() !== 201) {
      throw new Error(
        `Precondition failed: POST /users/register returned ${response.status()} (expected 201). Body: ${await response.text()}`,
      );
    }
    const body = (await response.json()) as RegisterResponse;
    return { ...payload, id: body.id };
  }

  /** Precondition: log in and require 200. Returns the access_token. Never log the token. */
  async loginForToken(credentials: LoginRequest): Promise<string> {
    const response = await this.login(credentials);
    if (response.status() !== 200) {
      // The body is only { error: 'Unauthorized' } or field errors; the request (with the password) is never included.
      throw new Error(
        `Precondition failed: POST /users/login returned ${response.status()} (expected 200). Body: ${await response.text()}`,
      );
    }
    const body = (await response.json()) as LoginResponse;
    return body.access_token;
  }
}

function bearer(accessToken?: string): Record<string, string> {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

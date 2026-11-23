import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { LoginRequest, LoginResponse, RegisterPayload, RegisterRequestBody } from './types';

/**
 * /users endpoints.
 *
 * Raw methods (`register`, `login`, `me`, `list`) return the APIResponse untouched, for any status,
 * so the test asserts status codes and error bodies itself.
 * Precondition helpers (`createAccount`, `loginForToken`) throw when the call does not succeed:
 * use them only to set up a test, never to check the behaviour under test.
 */
export class UsersApi {
  constructor(private readonly request: APIRequestContext) {}

  /** POST /users/register. */
  register(body: RegisterRequestBody): Promise<APIResponse> {
    return this.request.post('/users/register', { data: body });
  }

  /** POST /users/login. */
  login(credentials: LoginRequest): Promise<APIResponse> {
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

  /** Precondition: register an account and require 201. Returns the payload that was sent. */
  async createAccount(payload: RegisterPayload): Promise<RegisterPayload> {
    const response = await this.register(payload);
    if (response.status() !== 201) {
      throw new Error(
        `Precondition failed: POST /users/register returned ${response.status()} (expected 201). Body: ${await response.text()}`,
      );
    }
    return payload;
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

import type { Page, Request, Response } from '@playwright/test';
import { env } from './env';

/**
 * Sanctioned helpers for asserting the API calls a UI action makes.
 * See docs/adr/006-network-assertions.md and docs/conventions.md section 5.
 *
 * Calls are matched on the API origin (API_URL), the HTTP method, the exact pathname
 * (string, or RegExp for paths with IDs) and optionally a subset of query parameters.
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiCallOptions {
  /** Query parameters that must be present with exactly these values (others are ignored). */
  query?: Record<string, string>;
}

export interface ApiResponseOptions extends ApiCallOptions {
  /**
   * Only resolve on a response with this status (or one of these statuses); other matching
   * responses are skipped. Omit it to resolve on the first match of any status.
   */
  status?: number | readonly number[];
}

const API_ORIGIN = new URL(env.apiUrl).origin;

export function isApiCall(
  request: Request,
  method: HttpMethod,
  path: string | RegExp,
  options: ApiCallOptions = {},
): boolean {
  if (request.method() !== method) return false;
  const url = new URL(request.url());
  if (url.origin !== API_ORIGIN) return false;
  const pathMatches = typeof path === 'string' ? url.pathname === path : path.test(url.pathname);
  if (!pathMatches) return false;
  return Object.entries(options.query ?? {}).every(([key, value]) => url.searchParams.get(key) === value);
}

/**
 * Wait for the response of an API call that the next UI action triggers.
 * Create the promise BEFORE the action, await it AFTER:
 *
 *   const registerCall = waitForApiResponse(page, 'POST', '/users/register');
 *   await registerPage.submitButton.click();
 *   expect((await registerCall).status()).toBe(201);
 *
 * Without `status` it resolves on the first match of ANY status (2xx, 4xx, 5xx), so the test
 * asserts the status itself. That is the form to use when the status is the Expected Result.
 *
 * With `status` it skips matching responses with another status and resolves on the first one
 * that has it. Use that only to WAIT FOR A STATE, never for the call whose status you assert
 * (a wrong status would then time out instead of failing with the actual value). Example: after
 * a UI login the app's first GET /users/me returns 401 (sent before the new token is used) and a
 * later one returns 200 and renders the user menu:
 *
 *   const profileLoaded = waitForApiResponse(page, 'GET', '/users/me', { status: 200 });
 *   const login = await loginPage.submitAndWaitForResponse();
 *   expect(login.status()).toBe(200);
 *   await profileLoaded;
 *   await expect(navMenu.userMenuButton).toHaveText('Test Customer');
 */
export function waitForApiResponse(
  page: Page,
  method: HttpMethod,
  path: string | RegExp,
  options: ApiResponseOptions = {},
): Promise<Response> {
  const { status, ...callOptions } = options;
  const wanted = status === undefined ? null : Array.isArray(status) ? status : [status];
  return page.waitForResponse(
    (response) =>
      isApiCall(response.request(), method, path, callOptions) &&
      (wanted === null || wanted.includes(response.status())),
  );
}

export interface ApiCallTracker {
  /** Every matching request issued since the tracker started, in order. */
  readonly requests: readonly Request[];
  /** Matching requests that have not finished or failed yet. */
  inFlight(): number;
  /** Resolves when no matching request is in flight (immediately if none is). */
  idle(): Promise<void>;
  /** The response of the most recently finished matching request, if any. */
  lastResponse(): Promise<Response | null>;
  /** Stop listening. Optional: listeners are removed with the page anyway. */
  stop(): void;
}

/**
 * Record matching API requests from now on.
 *
 * "No request was sent" pattern (AUTH-TC-007):
 *
 *   const registerCalls = trackApiCalls(page, 'POST', '/users/register');
 *   await registerPage.submitButton.click();
 *   await expect(registerPage.fieldError('first-name')).toHaveText('First name is required'); // visible outcome first
 *   expect(registerCalls.requests).toHaveLength(0);
 *
 * Assert the visible client-side outcome first: once it is on screen the submit handler has run,
 * so a request that was going to be sent would already be recorded.
 */
export function trackApiCalls(
  page: Page,
  method: HttpMethod,
  path: string | RegExp,
  options: ApiCallOptions = {},
): ApiCallTracker {
  const requests: Request[] = [];
  const pending = new Set<Request>();
  let lastFinished: Request | null = null;
  let waiters: Array<() => void> = [];

  const onRequest = (request: Request): void => {
    if (!isApiCall(request, method, path, options)) return;
    requests.push(request);
    pending.add(request);
  };
  const onDone =
    (finished: boolean) =>
    (request: Request): void => {
      if (!pending.delete(request)) return;
      if (finished) lastFinished = request;
      if (pending.size === 0) {
        const toWake = waiters;
        waiters = [];
        toWake.forEach((wake) => wake());
      }
    };
  const onFinished = onDone(true);
  const onFailed = onDone(false);

  page.on('request', onRequest);
  page.on('requestfinished', onFinished);
  page.on('requestfailed', onFailed);

  return {
    requests,
    inFlight: () => pending.size,
    idle: () =>
      pending.size === 0 ? Promise.resolve() : new Promise<void>((resolve) => waiters.push(resolve)),
    lastResponse: async () => (lastFinished ? lastFinished.response() : null),
    stop: () => {
      page.off('request', onRequest);
      page.off('requestfinished', onFinished);
      page.off('requestfailed', onFailed);
    },
  };
}

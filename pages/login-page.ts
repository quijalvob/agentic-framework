import type { APIResponse, Locator, Page, Response, Route } from '@playwright/test';
import { env } from '../utils/env';
import { waitForApiResponse } from '../utils/network';

/** What `openGoogleSignIn()` observed. Nothing was sent to Google. */
export interface GoogleSignInAttempt {
  /** The popup the button opened. It shows a blank stand-in page instead of following the redirect. */
  popup: Page;
  /** The URL the popup opened first: GET {API_URL}/auth/social-login?provider=google today. */
  socialLoginUrl: string;
  /** Status of that call when the API was asked without following redirects (302 today). */
  socialLoginStatus: number;
  /** Its `Location` header: the Google OAuth URL the popup would have opened next, or null if absent. */
  redirectUrl: string | null;
}

const SOCIAL_LOGIN_PATH = '/auth/social-login';
const API_ORIGIN = new URL(env.apiUrl).origin;
const BLOCKED_POPUP_PAGE = '<!doctype html><title>Google sign-in blocked by the test</title>';

/** /auth/login. No assertions here. */
export class LoginPage {
  static readonly path = '/auth/login';

  readonly heading: Locator;
  /** The form (data-test login-form). AUTH-TC-040 expects it not to be shown to a logged-in user. */
  readonly form: Locator;
  readonly email: Locator;
  readonly password: Locator;
  /**
   * The show/hide (eye) button next to Password. It has no accessible name and no data-test today
   * (AUTH-TC-039 expects a name: suspected defect), so it is found without relying on a name.
   */
  readonly passwordToggle: Locator;
  readonly submitButton: Locator;
  readonly emailError: Locator;
  readonly passwordError: Locator;
  /** Server-side error, e.g. 'Invalid email or password'. Has aria-live="assertive". */
  readonly loginError: Locator;
  readonly registerLink: Locator;
  /** 'Forgot your Password?' (data-test forgot-password-link), opens /auth/forgot-password. */
  readonly forgotPasswordLink: Locator;
  /** 'Sign in with Google' (name from aria-label; no data-test). Click it with `openGoogleSignIn()`. */
  readonly googleSignInButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Login', exact: true });
    this.form = page.getByTestId('login-form');
    this.email = page.getByTestId('email');
    this.password = page.getByTestId('password');
    // The toggle is the only button inside the <app-password-input> component (component tag, not layout).
    // eslint-disable-next-line playwright/no-raw-locators -- no role name or data-test exists; see ADR 005
    this.passwordToggle = page.locator('app-password-input').getByRole('button');
    this.submitButton = page.getByRole('button', { name: 'Login', exact: true });
    this.emailError = page.getByTestId('email-error');
    this.passwordError = page.getByTestId('password-error');
    this.loginError = page.getByTestId('login-error');
    this.registerLink = page.getByTestId('register-link');
    this.forgotPasswordLink = page.getByRole('link', { name: 'Forgot your Password?' });
    this.googleSignInButton = page.getByRole('button', { name: 'Sign in with Google' });
  }

  async goto(): Promise<void> {
    await this.page.goto(LoginPage.path);
  }

  /** Fill email and password (no submit). */
  async fillCredentials(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
  }

  /** Click Login and return the POST /users/login response (any status). */
  async submitAndWaitForResponse(): Promise<Response> {
    const response = waitForApiResponse(this.page, 'POST', '/users/login');
    await this.submitButton.click();
    return response;
  }

  /**
   * Click 'Sign in with Google' without contacting Google (AUTH-TC-038, human decision 2026-11-25:
   * only the button and the popup URL are checked; the popup's traffic is blocked). ADR 013.
   *
   * The popup first opens GET {API_URL}/auth/social-login?provider=google, which answers 302 to
   * Google's OAuth URL (checked live 2026-11-25). That one request is intercepted: the API is asked
   * without following redirects, its status and Location are returned, and the popup gets a blank
   * stand-in page instead. So no request reaches Google. The test asserts on `redirectUrl`.
   * Never throws on the status or a missing Location: the test asserts them.
   */
  async openGoogleSignIn(): Promise<GoogleSignInAttempt> {
    const context = this.page.context();
    const isSocialLogin = (url: URL): boolean => url.origin === API_ORIGIN && url.pathname === SOCIAL_LOGIN_PATH;

    let settle!: (result: Omit<GoogleSignInAttempt, 'popup'> | Error) => void;
    const intercepted = new Promise<Omit<GoogleSignInAttempt, 'popup'> | Error>((resolve) => (settle = resolve));
    const handler = async (route: Route): Promise<void> => {
      let fetched: APIResponse;
      try {
        fetched = await route.fetch({ maxRedirects: 0 });
      } catch (error) {
        settle(error instanceof Error ? error : new Error(String(error)));
        await route.abort();
        return;
      }
      settle({
        socialLoginUrl: route.request().url(),
        socialLoginStatus: fetched.status(),
        redirectUrl: fetched.headers()['location'] ?? null,
      });
      await route.fulfill({ status: 200, contentType: 'text/html', body: BLOCKED_POPUP_PAGE });
    };
    // `times: 1`: the route removes itself after the popup's first social-login request.
    await context.route(isSocialLogin, handler, { times: 1 });

    const popup = this.page.waitForEvent('popup');
    const socialLoginRequest = context.waitForEvent('request', {
      predicate: (request) => isSocialLogin(new URL(request.url())),
    });
    await this.googleSignInButton.click();
    const opened = await popup;
    try {
      await socialLoginRequest;
    } catch {
      throw new Error(
        `openGoogleSignIn: the popup (now at ${opened.url()}) never requested ${API_ORIGIN}${SOCIAL_LOGIN_PATH}.`,
      );
    }
    const result = await intercepted;
    if (result instanceof Error) {
      throw new Error(`openGoogleSignIn: asking the API for the Google redirect failed: ${result.message}`);
    }
    return { popup: opened, ...result };
  }
}

import type { Locator, Page, Response } from '@playwright/test';
import { waitForApiResponse } from '../utils/network';

/** /auth/login. No assertions here. */
export class LoginPage {
  readonly heading: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly submitButton: Locator;
  readonly emailError: Locator;
  readonly passwordError: Locator;
  /** Server-side error, e.g. 'Invalid email or password'. */
  readonly loginError: Locator;
  readonly registerLink: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Login', exact: true });
    this.email = page.getByTestId('email');
    this.password = page.getByTestId('password');
    this.submitButton = page.getByRole('button', { name: 'Login', exact: true });
    this.emailError = page.getByTestId('email-error');
    this.passwordError = page.getByTestId('password-error');
    this.loginError = page.getByTestId('login-error');
    this.registerLink = page.getByTestId('register-link');
  }

  async goto(): Promise<void> {
    await this.page.goto('/auth/login');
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
}

import type { Locator, Page } from '@playwright/test';

/**
 * /auth/forgot-password. No assertions here. The form is never submitted by the login cases
 * (password reset is out of scope, AUTH-TC-037).
 * Controls are located by data-test (ADR 005): the tests assert their value and label texts.
 */
export class ForgotPasswordPage {
  static readonly path = '/auth/forgot-password';

  readonly heading: Locator;
  /** Textbox 'Email address *' (data-test email). */
  readonly email: Locator;
  /** Submit input with value 'Set New Password' (data-test forgot-password-submit). */
  readonly submitButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Forgot Password', exact: true });
    this.email = page.getByTestId('email');
    this.submitButton = page.getByTestId('forgot-password-submit');
  }

  async goto(): Promise<void> {
    await this.page.goto(ForgotPasswordPage.path);
  }
}

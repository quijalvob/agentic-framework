import type { Locator, Page } from '@playwright/test';

/**
 * /account/profile (customer profile, opened from nav-my-profile). No assertions here.
 * Only what the login cases read (AUTH-TC-028). Never submit it with a shared demo account.
 */
export class ProfilePage {
  static readonly path = '/account/profile';

  readonly heading: Locator;
  /** Textbox 'First name' (data-test first-name), filled from GET /users/me. */
  readonly firstName: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Profile', exact: true });
    this.firstName = page.getByTestId('first-name');
  }

  async goto(): Promise<void> {
    await this.page.goto(ProfilePage.path);
  }
}

import type { Locator, Page } from '@playwright/test';

/** /account (customer overview, the landing page after login). No assertions here. */
export class AccountPage {
  /** Path the app redirects to after login. Assert with `toHaveURL(new RegExp(`${AccountPage.path}$`))`. */
  static readonly path = '/account';

  readonly heading: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'My account' });
  }

  async goto(): Promise<void> {
    await this.page.goto(AccountPage.path);
  }
}

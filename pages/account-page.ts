import type { Locator, Page } from '@playwright/test';
import { CUSTOMER_ROUTES } from './routes';

/** /account (customer overview, the landing page after login). No assertions here. */
export class AccountPage {
  /** Path the app redirects to after login. Assert with `toHaveURL(urlEndsWith(AccountPage.path))` (utils/matchers.ts). */
  static readonly path = CUSTOMER_ROUTES.account;

  readonly heading: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'My account' });
  }

  async goto(): Promise<void> {
    await this.page.goto(AccountPage.path);
  }
}

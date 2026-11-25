import type { Locator, Page } from '@playwright/test';

/** Top navigation bar (on every page). No assertions here. */
export class NavMenu {
  /** Logged in: the button showing the user's first and last name. */
  readonly userMenuButton: Locator;
  /** Anonymous: the 'Sign in' link. */
  readonly signInLink: Locator;
  /** User menu links (visible after clicking `userMenuButton`), by data-test: the tests assert their texts. */
  readonly myAccountLink: Locator;
  readonly myFavoritesLink: Locator;
  readonly myProfileLink: Locator;
  readonly myInvoicesLink: Locator;
  readonly myMessagesLink: Locator;
  readonly signOutLink: Locator;
  readonly cartLink: Locator;
  /** Badge with the total number of units in the cart (shown only when the cart has items). */
  readonly cartQuantity: Locator;
  /**
   * <b> or <script> elements rendered inside the user menu button. Must be empty when the
   * user's name contains markup (AUTH-TC-009): names are to be rendered as text.
   */
  readonly markupInUserMenu: Locator;

  constructor(page: Page) {
    this.userMenuButton = page.getByTestId('nav-menu');
    this.signInLink = page.getByTestId('nav-sign-in');
    this.myAccountLink = page.getByTestId('nav-my-account');
    this.myFavoritesLink = page.getByTestId('nav-my-favorites');
    this.myProfileLink = page.getByTestId('nav-my-profile');
    this.myInvoicesLink = page.getByTestId('nav-my-invoices');
    this.myMessagesLink = page.getByTestId('nav-my-messages');
    this.signOutLink = page.getByTestId('nav-sign-out');
    this.cartLink = page.getByTestId('nav-cart');
    this.cartQuantity = page.getByTestId('cart-quantity');
    // eslint-disable-next-line playwright/no-raw-locators -- element types are what is tested (XSS rendering); see ADR 005
    this.markupInUserMenu = this.userMenuButton.locator('b, script');
  }
}

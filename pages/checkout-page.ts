import type { Locator, Page } from '@playwright/test';

/**
 * /checkout: step 1 Cart, step 2 Sign in, step 3 Billing Address. No assertions here.
 * The three 'Proceed to checkout' buttons share one accessible name and earlier steps stay in
 * the DOM, so they are located by data-test (proceed-1/2/3).
 */
export class CheckoutPage {
  /** Step 1 (cart) 'Proceed to checkout'. */
  readonly proceedFromCart: Locator;
  /** Step 2 (signed in) 'Proceed to checkout'. */
  readonly proceedFromSignIn: Locator;
  /** Step 3 (billing) 'Proceed to checkout'. */
  readonly proceedFromBilling: Locator;
  /** Step 2 text 'Hello <first> <last>, you are already logged in. You can proceed to checkout.' */
  readonly signedInGreeting: Locator;
  readonly billingHeading: Locator;

  constructor(private readonly page: Page) {
    this.proceedFromCart = page.getByTestId('proceed-1');
    this.proceedFromSignIn = page.getByTestId('proceed-2');
    this.proceedFromBilling = page.getByTestId('proceed-3');
    this.signedInGreeting = page.getByText('you are already logged in. You can proceed to checkout.');
    this.billingHeading = page.getByRole('heading', { name: 'Billing Address' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/checkout');
  }

  /**
   * <img> elements with exactly this src anywhere on the page. Must be empty when the user's
   * address contains `<img src=x ...>` (AUTH-TC-009): markup is to be rendered as text.
   */
  imagesWithSrc(src: string): Locator {
    // Raw locator by design: the element type and attribute are what is tested (XSS rendering); see ADR 005.
    return this.page.locator(`img[src="${src}"]`);
  }
}

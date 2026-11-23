import type { Locator, Page, Response } from '@playwright/test';
import { waitForApiResponse } from '../utils/network';

/** /product/{id} (product detail). No assertions here. Get the ID from ProductsApi by name. */
export class ProductPage {
  readonly name: Locator;
  readonly addToCartButton: Locator;

  constructor(private readonly page: Page) {
    this.name = page.getByRole('heading', { level: 1 });
    this.addToCartButton = page.getByRole('button', { name: 'Add to cart' });
  }

  async goto(productId: string): Promise<void> {
    await this.page.goto(`/product/${productId}`);
  }

  /**
   * Click 'Add to cart' and return the POST /carts/{cartId} response (any status).
   * The first add of a session also creates the cart (POST /carts) before this call.
   */
  async addToCart(): Promise<Response> {
    const response = waitForApiResponse(this.page, 'POST', /^\/carts\/[^/]+$/);
    await this.addToCartButton.click();
    return response;
  }
}

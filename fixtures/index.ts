import { test as base, expect, type APIRequestContext } from '@playwright/test';
import {
  AccountPage,
  CheckoutPage,
  ForgotPasswordPage,
  LoginPage,
  NavMenu,
  ProductPage,
  ProfilePage,
  RegisterPage,
} from '../pages';
import { PostcodeApi, ProductsApi, UsersApi } from '../utils/api';
import { env, type Role } from '../utils/env';
import { freshStorageState } from '../utils/session';

/**
 * The only place tests get `test` and `expect` from. See docs/conventions.md section 8
 * and docs/adr/004-fixtures-roles-and-auth.md.
 */

type Options = {
  /**
   * Who the browser is logged in as. Default 'anonymous' (empty storage).
   * Set it per file or describe block: `test.use({ role: 'customer' })`.
   * 'customer' and 'admin' load the storageState saved by the setup project (.auth/<role>.json),
   * refreshing the token through the API if it is about to expire.
   */
  role: 'anonymous' | Role;
};

type Fixtures = {
  /** Request context for the API (baseURL = API_URL) in every project, UI or API. */
  apiRequest: APIRequestContext;
  usersApi: UsersApi;
  postcodeApi: PostcodeApi;
  productsApi: ProductsApi;
  registerPage: RegisterPage;
  loginPage: LoginPage;
  accountPage: AccountPage;
  navMenu: NavMenu;
  productPage: ProductPage;
  checkoutPage: CheckoutPage;
  forgotPasswordPage: ForgotPasswordPage;
  profilePage: ProfilePage;
};

export const test = base.extend<Options & Fixtures>({
  role: ['anonymous', { option: true }],

  storageState: async ({ role, storageState }, use) => {
    await use(role === 'anonymous' ? storageState : await freshStorageState(role));
  },

  apiRequest: async ({ playwright }, use) => {
    const context = await playwright.request.newContext({
      baseURL: env.apiUrl,
      extraHTTPHeaders: { Accept: 'application/json' },
    });
    await use(context);
    await context.dispose();
  },
  usersApi: async ({ apiRequest }, use) => use(new UsersApi(apiRequest)),
  postcodeApi: async ({ apiRequest }, use) => use(new PostcodeApi(apiRequest)),
  productsApi: async ({ apiRequest }, use) => use(new ProductsApi(apiRequest)),

  registerPage: async ({ page }, use) => use(new RegisterPage(page)),
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  accountPage: async ({ page }, use) => use(new AccountPage(page)),
  navMenu: async ({ page }, use) => use(new NavMenu(page)),
  productPage: async ({ page }, use) => use(new ProductPage(page)),
  checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),
  forgotPasswordPage: async ({ page }, use) => use(new ForgotPasswordPage(page)),
  profilePage: async ({ page }, use) => use(new ProfilePage(page)),
});

export { expect };

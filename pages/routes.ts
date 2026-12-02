/**
 * Customer-area routes (/account and its sub-pages). Page objects own every route (ADR 015,
 * human decision 2026-12-02): `AccountPage.path` and `ProfilePage.path` are taken from here, and
 * test-data/login.json names these keys (AUTH-TC-024, AUTH-TC-036) instead of repeating the paths.
 * Pages without a page object of their own (invoices, favorites, messages) are listed here too.
 */
export const CUSTOMER_ROUTES = {
  account: '/account',
  profile: '/account/profile',
  invoices: '/account/invoices',
  favorites: '/account/favorites',
  messages: '/account/messages',
} as const;

export type CustomerRoute = keyof typeof CUSTOMER_ROUTES;

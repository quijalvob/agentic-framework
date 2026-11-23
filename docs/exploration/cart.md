# Exploration: Add to cart, cart page, checkout and order placement (CART, CHECKOUT)

## 1. Scope and run info

| Item | Value |
|---|---|
| Area | Adding to the cart from the product detail page; the cart page (checkout step 1); checkout steps 2 (Sign in), 3 (Billing Address) and 4 (Payment); **(run 2)** the logged-in cart, the cart across logout and login, and placing one order up to the order confirmation |
| Modules | `CART` (CART-IDEA-001 to 029), `CHECKOUT` (CHECKOUT-IDEA-001 to 039) |
| Date | 2026-11-12. Run 1: 05:46 to 06:04 UTC. **Run 2: 06:24 to 06:31 UTC.** |
| Pages visited | Run 1: `/` (only to find products), `/product/{id}` (Combination Pliers, Pliers, Long Nose Pliers (out of stock), plus one stale ID after the reset), `/checkout` steps 1 to 4. **Run 2:** `/auth/register`, `/auth/login` (twice: the redirect after registration, and a login in a second tab), `/account` (landing page after that login only), `/`, `/product/{id}` (Combination Pliers, Pliers), `/checkout` steps 1 to 4, the order confirmation, and `/checkout` again after the order |
| Throwaway account | Run 1: the one from [signup.md](signup.md) (deleted by the environment reset). **Run 2: one new throwaway explorer account**, registered through `/auth/register` (email pattern `explorer+<yyyymmddhhmm>@example.com`, fake NL address with house number 42). Its password was generated in the browser and isn't recorded. Logged out at the end. |
| Order placed | Run 1: no. **Run 2: yes, exactly one.** Cash on Delivery, 2 lines (Combination Pliers ×2, Pliers ×1), total $40.31, invoice number `INV-2026000005`, invoice status "AWAITING_FULFILLMENT". |
| Data created | Run 1: two anonymous carts, both emptied. **Run 2:** one account; one cart (created anonymously, used after login, deleted by the app when the order was placed); one invoice for the throwaway account. Two `POST /payment/check` calls (one 422, one 200). |
| Environment event | Run 1: around 06:00 UTC the public environment's data was reset: carts deleted, the account deleted, tokens rejected, **product IDs regenerated** (for example Pliers `01M7721WWEB3K0H21D90J31K5K` became `01M775FSVV7G9588R1THS8PET7`). Tests must look products up by name, not by hard-coded ID. Run 2: no reset seen; product IDs were the same as after the run 1 reset. |

### Changes in run 2
- **New coverage:** logged-in add to cart; the cart after logout; login in a new tab; inline login at checkout step 2 (re-confirmed); a successful "Check payment" (Cash on Delivery); "Confirm"; the order confirmation; Back, Forward and reload after the order; and the API calls for payment, invoice and cart deletion.
- **Rows marked "(new)":** CART-IDEA-028 and 029; CHECKOUT-IDEA-027 to 039; possible defects 14 to 18; site-map rows for the payment success state and the order confirmation.
- **Rows marked "(updated)":** CART-IDEA-008, CART-IDEA-017; CHECKOUT-IDEA-002, 003, 004, 006, 021, 022 (P3 to P2) and 026; possible defects 3, 6 and 8; sections 7 and 8.
- **Confirmed again in run 2:** defect 3 (empty card fields give "Unknown error", which stays visible after switching to Cash on Delivery); defect 6 (house number not prefilled). The root cause of defect 6 is now known: `GET /users/me` returns `address.house_number` as null.
- **Contradicted:** the run 1 note "`/postcode-lookup` called twice per change". In run 2, changing the house number made a single call.

## 2. Site map

| Page | URL / route | Role | Purpose | Key elements (role, name, data-test) |
|---|---|---|---|---|
| Product detail | `/product/{id}` (title "<product name> - Practice Software Testing - Toolshop - v5.0") | anonymous / customer | View a product and add it to the cart | h1 `product-name`; `unit-price` (text like "14.15", aria-label "unit-price"); `co2-rating-badge`; `product-description`; button "Decrease quantity" `decrease-quantity`; spinbutton `quantity` (id `quantity-input`, type number, min 1, max 99, default 1, `aria-labelledby="Quantity"` points to an id that **doesn't exist**; a visible label "Quantity" exists); button "Increase quantity" `increase-quantity`; button "Add to cart" `add-to-cart`; `add-to-favorites`, `add-to-compare` (out of scope); `out-of-stock` label "Out of stock" when not in stock |
| Nav cart icon | every page | any | Open the cart | link `nav-cart` (href `/checkout`, aria-label "cart"), badge `cart-quantity`. **Shown only when the cart has items.** |
| Toasts | every page | any | Feedback | ngx-toastr `.ngx-toastr.toast-success` / `.toast-warning`, no data-test, no role or aria-live on the toast element, about 5 s |
| Cart (step 1) | `/checkout` (title "Checkout - …") | anonymous / customer | Review lines, change quantities, remove lines | stepper "Cart 1", "Sign in 2", "Billing Address 3", "Payment 4" (no data-test); table with headers Item, Quantity, Price, Total, (blank); per row: `product-title`, spinbutton "Quantity for <product name>" `product-quantity` (min 1, max 99), `product-price` ("$14.15"), `line-price` ("$42.45"), remove button = `<a class="btn btn-danger">` with an x icon (**no href, no accessible name, no data-test**); total row "Total" `cart-total` ("$54.46"); button "Continue Shopping" `continue-shopping`; button "Proceed to checkout" `proceed-1` |
| Cart, empty | `/checkout` | any | Empty state | paragraph "The cart is empty. Nothing to display." (no data-test); no buttons; the nav cart icon is hidden. **(updated)** Seen only when a cart ID exists with no lines. With no cart ID at all, the page is blank (see "Checkout, no cart" below). |
| Sign in (step 2), anonymous | `/checkout` | anonymous | Log in or continue as guest | tabs "Sign in" / "Continue as Guest". Sign in tab: heading "Login", `email`, `password`, `login-submit` "Login", `register-link`, `forgot-password-link` (no Google button, no show/hide button). Guest tab: `guest-email` ("Email address *", type email, placeholder "Your email"), `guest-first-name` ("First name *"), `guest-last-name` ("Last name *"), submit `guest-submit` "Continue as Guest" |
| Sign in (step 2), logged in | `/checkout` | customer | Confirm identity | text "Hello <first name> <last name>, you are already logged in. You can proceed to checkout."; button "Proceed to checkout" `proceed-2` |
| Billing Address (step 3) | `/checkout` | customer | Billing address | heading "Billing Address"; combobox "Country" `country`; hint `postcode-lookup-hint` "Enter country, postal code and house number. We will fill in the rest automatically."; "Postal code" `postal_code` ("Your Postcode *"); "House number" `house_number` ("e.g. 42 *"); "Street" `street`; "City" `city`; "State" `state` (placeholder "State *"); button "Proceed to checkout" `proceed-3` (disabled until the form is valid) |
| Payment (step 4) | `/checkout` | customer | Choose a payment method and enter its details | heading "Payment"; combobox "Payment Method" `payment-method`; per-method fields (section 3); error `payment-error-message`; button `finish` "Check payment". **No order total or item summary is shown on this step.** |
| Payment, checked (new) | `/checkout` step 4 | customer | Payment accepted, ready to confirm | alert `payment-success-message` "Payment was successful" (class `alert`, no role); the same button `finish` now reads **"Confirm"** (enabled) |
| Order confirmation (new) | `/checkout` (same URL and title "Checkout - …"; the stepper stays visible) | customer | Show the result of the order | `div#order-confirmation` (**no data-test, no role or aria-live**) with the text "Thanks for your order! Your invoice number is INV-2026000005." The number is in a child `<span>`. Below it, the alert `course-promo` "Enjoyed testing this app? Level up with hands-on software testing courses." with link `course-promo-link` "Explore courses". **No totals, items, payment method, or link to the invoice.** Earlier steps' elements (`product-title`, `cart-total`, billing fields and so on) stay in the DOM, hidden. `nav-cart` is gone. |
| Checkout, no cart (new) | `/checkout` with no `cart_id` in sessionStorage (seen after the order) | customer | (should be the empty state) | Only the stepper "CART 1, SIGN IN 2, BILLING ADDRESS 3, PAYMENT 4", with a blank body and no data-test elements in `app-checkout`. Screenshot: `test-results/mcp/checkout-after-order-reload-blank.png` |

## 3. Observed rules

### Product detail: quantity and add to cart
- `decrease-quantity` at 1 stays at 1. `increase-quantity` at 99 stays at 99. Neither button ever becomes disabled.
- Typed values are **clamped silently** (no message):
  - `0`, `-1`, empty or `abc` become `1`
  - `100` or `150` become `99`
  - `2.5` becomes `2`
- Typing `0` and clicking Add to cart sent quantity **1** (`{"product_id":…,"quantity":1}`).
- First add in a session: `POST /carts` 201 `{"id":"<cart ulid>"}`, then `POST /carts/{cartId}` 200 `{"result":"item added or updated"}`. The cart ID and count are kept in **sessionStorage** (`cart_id`, `cart_quantity`), so they survive a reload in the same tab. (Run 2: the returned cart ID was lowercase, for example `01m776…`.)
- Toast: "Product added to shopping cart." (success, about 4.9 s).
- Badge `cart-quantity` = **total units**, not the number of lines. Adding Combination Pliers 1 then 2 made one line with quantity 3 and badge "3". Adding Pliers 1 more made badge "4".
- Out-of-stock product (Long Nose Pliers): "Out of stock" label; `add-to-cart`, `quantity`, `increase-quantity` and `decrease-quantity` are all **disabled**.

### Cart page (step 1)
- Lines: Combination Pliers qty 3 × $14.15 = **$42.45**; Pliers qty 1 × $12.01 = **$12.01**; `cart-total` **$54.46** (the sum of the line totals).
- Changing a quantity (fill, then blur): `PUT /carts/{cartId}/product/quantity`, then `GET /carts/{cartId}`. Toast "Product quantity updated.". Pliers 2 gave line $24.02, total $66.47, badge 5.
- Quantity `0` in the cart was clamped to 1 (PUT sent 1), toast "Product quantity updated.".
- Quantity `150` in the cart was clamped to 99. Toasts: "Product quantity updated." **and** a warning "You can order at most 99 of this product.". Line **$1,188.99**, total $1,231.44, badge 102. Amounts use a thousands separator and 2 decimals.
- Remove (x): `DELETE /carts/{cartId}/product/{productId}` 204, then GET. Toast "Product deleted.". **No confirmation.** The total and badge are recalculated.
- Removing the last line shows "The cart is empty. Nothing to display.". The nav cart icon disappears and sessionStorage `cart_quantity` = "0".
- "Continue Shopping" goes to `/`.
- Console on each cart load: several "ERROR TypeError: Cannot read properties of null (reading 'cart_items')".
- **Stale cart ID** (after the environment reset): `/checkout` shows only the stepper with a blank body; the badge still shows the old "3"; `GET /carts/{cartId}` 404 twice; about 30 console errors. Screenshot: `test-results/mcp/cart-stale-cart-id-blank-page.png`. Adding a product afterwards recovered silently: GET 404, then `POST /carts` 201 (a new cart), then POST item 200, badge "1".

### Cart API (probed on my own anonymous cart)
- `POST /carts/{id}` and `PUT /carts/{id}/product/quantity` responses:

| Request | Status | Message |
|---|---|---|
| quantity 0 or -1 | 422 | "The quantity field must be at least 1." |
| quantity 100 | 422 | "The quantity field must not be greater than 99." |
| quantity "abc" | 422 | "The quantity field must be an integer." |
| `product_id` "NOPE" | 422 | "The selected product id is invalid." |
| **Out-of-stock product** (Long Nose Pliers) | **200** | "item added or updated" |
| **95 then 10 of the same product** | **200** | Stored quantity **105**. The cart page showed `product-quantity` 105 (input invalid), line $1,261.05, badge 106, and `proceed-1` **enabled**. The out-of-stock line showed **no indicator**. |

- `GET /carts/does-not-exist` 404 `{"message":"Requested item not found"}`.
- The cart endpoints need **no authentication**. The cart ID (a ULID) is the only key.

### Cart across login and logout (updated in run 2)
- Run 1: an anonymous cart (Combination Pliers ×3) followed by login in checkout step 2: the **cart ID stayed the same**, the badge stayed 3, and the page stayed on `/checkout` showing the "already logged in" text and `proceed-2`. No cart API call was made on login.
- **Run 2, inline login at step 2 (re-confirmed):** anonymous cart Combination Pliers ×2 ($28.30). Login at step 2 stayed on `/checkout` and showed "Hello Testy Explorerson, you are already logged in. You can proceed to checkout." The `cart_id` was unchanged and the badge stayed 2. Calls: `POST /users/login` 200, then `GET /users/me` **401 once**, then 200 twice. No cart call.
- **Run 2, logged-in add to cart:** Pliers ×1 from the product page while logged in: `GET /carts/{cartId}` 200, then `POST /carts/{cartId}` 200 on the **same cart** (no new `POST /carts`). Toast "Product added to shopping cart.", badge 3.
- **Run 2, logout (`nav-menu`, then `nav-sign-out`) in the same tab:** the page stayed on the product page and showed `nav-sign-in`. sessionStorage still held `cart_id` and `cart_quantity` "3", and the badge still showed 3. Opening `/checkout` while logged out showed the customer's full cart (Combination Pliers ×2 $28.30, Pliers ×1 $12.01, total $40.31).
- **Run 2, login in a new tab** (`/auth/login`): the browser landed on `/account`. sessionStorage was empty, no cart badge, `nav-cart` hidden, and **no cart API call was made**. The cart isn't restored from the account.
- **Run 2, back in the original tab** (now logged in through the shared token): the cart was intact (same `cart_id`, total $40.31), and step 2 showed `proceed-2` directly.

### Checkout step 2: Sign in (anonymous)
- Login tab, empty submit: `email-error` "Email is required", `password-error` "Password is required". Other login rules are in [login.md](login.md).
- Guest tab, empty submit: `guest-email-error` "Email is required", `guest-first-name-error` "First name is required", `guest-last-name-error` "Last name is required".
- `guest-email` "plain" gives "Email format is invalid"; `a@b` is accepted.
- Guest names: 41- and 256-char values and `<b>x</b>` gave no client-side message. **Not submitted.**

### Checkout step 3: Billing Address (logged in)
- Prefilled from the profile: country NL, postal code, street, city, state. **House number was empty** although one was given at registration. **(Run 2)** Same result with a new account registered with house number 42. `GET /users/me` returns the `address.house_number` key with a **null** value, so the value is missing from the profile data, not just from the form.
- `proceed-3` stays disabled while house number, street, city or state is empty, or while street is 80 chars long. **No field-level messages** appear for these cases.
- Invalid postcode for NL (`ABCDE`) shows "The postal code format is not valid for the selected country." (different wording from registration). `GET /postcode-lookup` returned 422 (twice).
- Postcode `1234AB` + house number `42` fills street, city and state through the lookup (run 1: 200 twice; **run 2: 200 once**), and `proceed-3` becomes enabled.
- **(Run 2)** The house number typed here (42) is **not sent** to `POST /invoices` (the body has no house number field) and isn't on the stored invoice.

### Checkout step 4: Payment (logged in)
- `payment-method` options: "Choose your payment method" (disabled placeholder), "Bank Transfer" (`bank-transfer`), "Cash on Delivery" (`cash-on-delivery`), "Credit Card" (`credit-card`), "Buy Now Pay Later" (`buy-now-pay-later`), "Gift Card" (`gift-card`).
- `finish` "Check payment" is disabled until a method is chosen. **After choosing any method it is enabled even though the required fields are untouched.**
- Error messages are `div.alert.alert-danger` without a data-test.
- **(Run 2)** The payment step shows no order total.

**Bank Transfer**

| Field (label, data-test) | Rule and message |
|---|---|
| "Bank Name" `bank_name` | "Bank name can only contain letters and spaces." for `123`, `Bank 1`, and also for empty. `Fake Bank` is OK. |
| "Account Name" `account_name` | "Account name can contain letters, numbers, spaces, periods, apostrophes, and hyphens." for `123!` and for empty. |
| "Account Number" `account_number` | "Account number must be numeric." for empty, `abc`, `12-34`. `123456789` is OK. |

**Cash on Delivery:** no extra fields. **(Run 2)** "Check payment" sent `POST /payment/check` `{"payment_method":"cash-on-delivery","payment_details":{}}` and got 200 `{"message":"Payment was successful"}`. The UI showed `payment-success-message` "Payment was successful", the earlier "Unknown error" alert disappeared, and `finish` changed to "Confirm".

**Credit Card**

| Field (label, data-test) | Rule and message |
|---|---|
| "Credit Card Number" `credit_card_number` | Only the format `####-####-####-####` is accepted (`0000-0000-0000-0000` is OK). "Invalid card number format." for `1234`, `0000000000000000`, `4111 1111 1111 1111`, `4111111111111111`, letters, `1234-5678-9012-345`, `1234-5678-9012-34567`. |
| "Expiration Date" `expiration_date` | "Invalid date format. Use MM/YYYY." for `13/2030`, `12/30`, `1/2030`, `00/2030`. "Expiration date must be in the future." for `10/2026` (last month). The current month `11/2026` and `12/2099` are accepted. |
| "CVV" `cvv` | "CVV must be 3 or 4 digits." for `12`, `12345`, `abc`. `123` and `1234` are OK. |
| "Card Holder Name" `card_holder_name` | `John 3`, `O'Brien-Smith` and `Jo.Smith` show a red alert with **no text**. `A` and a 100-char name are accepted. |

- **Empty card fields show no message and leave `finish` enabled.** Clicking "Check payment" then sent `POST /payment/check` and got 422 with field errors ("The payment details.credit card number field is required." and 3 more). The UI showed only **"Unknown error"** in `payment-error-message`. That error **stayed visible after switching to Cash on Delivery**. Screenshot of the state before the click: `test-results/mcp/cart-payment-credit-card-empty-fields.png`. **(Run 2: reproduced exactly: 422, "Unknown error", still visible after switching to Cash on Delivery, cleared only by a successful check.)**

**Buy Now Pay Later**
- "Monthly Installments" `monthly_installments` options: "Choose your monthly installments", "3 Monthly Installments", "6 Monthly Installments", "9 Monthly Installments", "12 Monthly Installments".
- Untouched (empty), `finish` is enabled. After selecting and then clearing it: "Please select the number of monthly installments." and `finish` is disabled.

**Gift Card**
- "Gift Card Number" `gift_card_number` has maxlength 16: "Please enter a valid gift card number: exactly 16 letters and/or digits." for empty, `abc`, `ABCD-1234`, `!!!!`, and 20 chars (set by script).
- "Validation Code" `validation_code` has maxlength 4: "Please enter a valid validation code: exactly 4 letters and/or digits." for empty, `12`, `12345`, `1 2`. `abcd` and `1234` are OK.

### Payment state after a successful check (new, run 2)
- After "Payment was successful", switching the method to **Bank Transfer** showed the empty bank fields, but **"Payment was successful" stayed visible and `finish` stayed "Confirm" and enabled**. Switching back to Cash on Delivery kept the same state. Confirm wasn't clicked in the Bank Transfer state.
- Clicking "Confirm" made **no new `POST /payment/check` call**. The order call was the next request. So Confirm doesn't re-validate the payment details that are selected at that moment.

### Order placement and confirmation (new, run 2)
- Cart before the order: Combination Pliers 2 × $14.15 = $28.30; Pliers 1 × $12.01 = $12.01; `cart-total` **$40.31**.
- One click on "Confirm" made two calls:
  1. `POST /invoices` 201. Body: `billing_street`, `billing_city`, `billing_state`, `billing_country`, `billing_postal_code`, `payment_method`, `payment_details`, `cart_id`. **The client sends no amounts and no house number.**
  2. `DELETE /carts/{cartId}` 204.
- On-screen text, exactly: **"Thanks for your order! Your invoice number is INV-2026000005."**, then the promo "Enjoyed testing this app? Level up with hands-on software testing courses." with the link "Explore courses".
- **Invoice number format:** `INV-` + 4-digit year + 6-digit zero-padded sequence (`INV-2026000005`). The low sequence suggests numbering restarted at the reset (unknown).
- **Totals:** the cart showed $40.31. The payment step and the confirmation show **no total**. The `POST /invoices` response and `GET /invoices/{id}` both have `subtotal` 40.31 and `total` 40.31, with `additional_discount_amount` 0 and `eco_discount_amount` 0. The invoice lines matched the cart: Combination Pliers qty 2 at 14.15, Pliers qty 1 at 12.01.
- **Stored invoice (`GET /invoices/{id}`, own account):** status "AWAITING_FULFILLMENT", `payment.payment_method` "cash-on-delivery", billing fields equal to step 3 apart from the house number, which is missing (no `billing_house_number`). The same GET **without a token returns 401**.
- **Cart after the order:** sessionStorage `cart_id` and `cart_quantity` were removed, `nav-cart` and the badge were hidden, and `GET /carts/{oldCartId}` returned 404 "Requested item not found".
- **Back** from the confirmation left `/checkout` and went to the previous history entry (a product page). The wizard steps aren't history entries. **Forward** reloaded `/checkout`. It showed only the stepper with a blank body: no confirmation, no "The cart is empty. Nothing to display.", no cart API call, and about 14 console errors "TypeError: Cannot read properties of null (reading 'cart_items')". On that blank page, neither `nav-menu` nor `nav-sign-in` was in the DOM. Both came back after navigating to `/`. The invoice number can't be shown again from `/checkout`.
- Screenshots: `test-results/mcp/checkout-payment-cod-success-before-confirm.png`, `test-results/mcp/checkout-order-confirmation.png`, `test-results/mcp/checkout-after-order-reload-blank.png`.

### Related observation (product page, outside scope)
- An old product URL after the reset (`/product/01M7721WWEB3K0H21D90J31K5K`) showed a blank product area with only "Related products". `GET /products/{id}` returned 404 and `/products/{id}/related` returned **500**.

## 4. API calls observed

| Page / action | Method | Path | Status | Notes |
|---|---|---|---|---|
| Product page load | GET | `/products/{productId}` | 200 (404 for a stale ID) | |
| Product page load | GET | `/products/{productId}/related` | 200 (500 for a stale ID) | |
| First add to cart | POST | `/carts` | 201 | `{"id": "<cartId>"}`, no auth |
| Add to cart | POST | `/carts/{cartId}` | 200 / 422 | Body `{product_id, quantity}`, response `{"result":"item added or updated"}`. 422 messages in section 3. **200 for out-of-stock products and for cumulative totals above 99.** |
| Add to cart while logged in (new) | GET, POST | `/carts/{cartId}`, `/carts/{cartId}` | 200, 200 | Same cart as before login; no `POST /carts` |
| Cart page load / refresh | GET | `/carts/{cartId}` | 200 / 404 | Body: `id, additional_discount_percentage, lat, lng, cart_items[] {id, quantity, discount_percentage, cart_id, product_id, product{id, name, description, price, is_location_offer, is_rental, co2_rating, in_stock, is_eco_friendly}}` |
| Change quantity in the cart | PUT | `/carts/{cartId}/product/quantity` | 200 / 422 | Body `{product_id, quantity}`; 0 and 100 give 422 |
| Remove line | DELETE | `/carts/{cartId}/product/{productId}` | 204 | |
| Login in checkout step 2 | POST | `/users/login` | 200 | No cart call follows. (Run 2) Followed by `GET /users/me` 401 once, then 200 twice |
| Login in a new tab (new) | POST | `/users/login` | 200 | Lands on `/account`; no cart call, so the cart isn't restored |
| Billing lookup | GET | `/postcode-lookup?country={cc}&postcode={pc}&house_number={hn}` | 200 / 422 | Run 1: called twice per change. Run 2: once |
| Payment "Check payment" (credit card, empty fields) | POST | `/payment/check` | 422 | Body `{payment_method, payment_details{credit_card_number, expiration_date, cvv, card_holder_name}}`; errors keyed `payment_details.*`. Reproduced in run 2 |
| Payment "Check payment" (cash on delivery) (new) | POST | `/payment/check` | 200 | Body `{"payment_method":"cash-on-delivery","payment_details":{}}`; response `{"message":"Payment was successful"}` |
| "Confirm" (new) | POST | `/invoices` | 201 | Body `{billing_street, billing_city, billing_state, billing_country, billing_postal_code, payment_method, payment_details, cart_id}` (no house number, no amounts). Response `{billing_*, user_id, invoice_date, invoice_number, id, created_at, subtotal, total, additional_discount_percentage, additional_discount_amount, eco_discount_percentage, eco_discount_amount}`. Not preceded by a new `/payment/check` |
| "Confirm", right after the invoice (new) | DELETE | `/carts/{cartId}` | 204 | The app deletes the whole cart |
| Probe after the order (new) | GET | `/carts/{cartId}` | 404 | `{"message":"Requested item not found"}` |
| Probe after the order, own invoice (new) | GET | `/invoices/{invoiceId}` | 200 with token / **401 without** | Keys: `id, invoice_date, additional_discount_percentage, additional_discount_amount, eco_discount_percentage, eco_discount_amount, invoice_number, billing_street, billing_city, billing_state, billing_country, billing_postal_code, subtotal, total, status, status_message, created_at, user_id, invoicelines[], payment{payment_method, payment_details}` |
| `/checkout` loaded after the order (new) | n/a | n/a | n/a | No cart call at all (no `cart_id` in sessionStorage) |

## 5. Potential tests

One table, grouped by module (CART first, then CHECKOUT) and sorted by priority within each module.

| Idea ID | Module | Title | Layer | Kind | Priority | Why it matters | Evidence |
|---|---|---|---|---|---|---|---|
| CART-IDEA-001 | CART | Add an in-stock product from its page with the default quantity 1: toast "Product added to shopping cart.", `cart-quantity` shows 1, and `/checkout` lists the product with `product-price` equal to the page's `unit-price` and `line-price` equal to price × 1 | UI | happy path | P1 | The core purchase path | `add-to-cart`, POST `/carts` + POST `/carts/{id}`, toast |
| CART-IDEA-002 | CART | Adding the same product twice (qty 1, then qty 2 using `increase-quantity`) merges into one line with qty 3, line $42.45 for a $14.15 product, and badge 3 | UI | state/flow | P1 | Duplicate lines or lost quantities change the amount charged | Section 3, product detail |
| CART-IDEA-003 | CART | Two different products give two lines, and `cart-total` equals the sum of `line-price` values (for example $42.45 + $12.01 = $54.46) | UI | data integrity | P1 | Money: total correctness | `cart-total` |
| CART-IDEA-004 | CART | Changing `product-quantity` on the cart page sends a PUT, shows "Product quantity updated." and recalculates the line, the total and the badge (Pliers 1 to 2 gives $24.02, total $66.47). Variants: a price with cents × 3 (rounding), qty 99 (line $1,188.99 with a thousands separator) | UI | data integrity | P1 | Money: recalculation and formatting | PUT `/carts/{id}/product/quantity` |
| CART-IDEA-005 | CART | Removing a line with the x button sends a DELETE (204), shows "Product deleted." and removes the line; the total and badge drop by that line's amount and quantity | UI | state/flow | P1 | Removed items must not be charged | DELETE `/carts/{id}/product/{productId}` |
| CART-IDEA-006 | CART | `POST /carts/{id}` refuses a cumulative quantity above 99 for one product (for example 95, then 10, should be refused or capped at 99) | API | data integrity | P1 | Observed 105 stored, which bypasses the 99 limit | Section 3, cart API |
| CART-IDEA-007 | CART | `POST /carts/{id}` refuses an out-of-stock product (`in_stock=false`) | API | data integrity | P1 | Observed 200: unsellable items can be bought | Section 3, cart API |
| CART-IDEA-008 (updated) | CART | An anonymous cart survives logging in at checkout step 2: the page stays on `/checkout` with "Hello <first> <last>, you are already logged in. You can proceed to checkout.", the same `cart_id`, lines, quantities, total and badge, and the customer proceeds to billing and payment with it | UI | state/flow | P1 | Losing the cart at login loses sales | Run 1 and run 2: same `cart_id` before and after login, no cart call; run 2 carried it to a placed order |
| CART-IDEA-028 (new) | CART | Logging out (`nav-menu`, then `nav-sign-out`) clears the customer's cart from the tab: after logout, `cart-quantity` is hidden, sessionStorage has no `cart_id`, and `/checkout` doesn't show the customer's lines | UI | security | P1 | On a shared device, the next person sees and can check out the previous customer's cart (the cart ID is the only key) | Run 2: after logout, badge 3 and the full cart ($40.31) were still shown to the anonymous user |
| CART-IDEA-009 | CART | Product-page quantity limits: `decrease-quantity` doesn't go below 1, `increase-quantity` doesn't go above 99, and typed values are clamped (`0`, `-1`, empty or `abc` become 1; `100` or `150` become 99; `2.5` becomes 2). Confirm whether the user should be told | UI | boundary | P2 | Silent clamping may surprise users; it is the quantity guard | Section 3, product detail |
| CART-IDEA-010 | CART | Cart-page quantity limits: `0` becomes 1; `150` becomes 99 with the warning "You can order at most 99 of this product." and without a contradictory "Product quantity updated." toast | UI | boundary | P2 | Boundary of the 99 rule in the cart | Toasts observed for 150 |
| CART-IDEA-011 | CART | Adding from the product page when the cart line is already near the cap (for example 98 + 5) is blocked or capped at 99 with the max-quantity warning | UI | boundary | P2 | The UI path to the API defect in CART-IDEA-006 | The product page sends only the delta quantity |
| CART-IDEA-012 | CART | An out-of-stock product page shows "Out of stock" and disables `add-to-cart`, `quantity` and both +/- buttons | UI | negative | P2 | Prevents ordering unavailable items | Long Nose Pliers page |
| CART-IDEA-013 | CART | A cart that contains an out-of-stock line marks it and blocks "Proceed to checkout" | UI | data integrity | P2 | Observed no indicator and `proceed-1` enabled | Cart after the API probe |
| CART-IDEA-014 | CART | Empty cart: removing the last line shows "The cart is empty. Nothing to display.", hides `nav-cart`, and offers no proceed button | UI | state/flow | P2 | The empty-state contract | Section 3, cart page |
| CART-IDEA-015 | CART | Cart API quantity validation on `POST /carts/{id}` and `PUT /carts/{id}/product/quantity`: 0 and -1 give "The quantity field must be at least 1.", 100 gives "The quantity field must not be greater than 99.", "abc" gives "The quantity field must be an integer." (all 422) | API | boundary | P2 | Server-side guard for the client clamps | Section 3, cart API |
| CART-IDEA-016 | CART | Cart access control: cart endpoints work without auth, so check whether a customer's cart can be read or changed by someone who only knows the cart ID, and whether a logged-in customer's cart is bound to their account (record the idea only; don't touch other users' carts) | API | security | P2 | No auth was observed on any `/carts` call | Section 4 |
| CART-IDEA-017 (updated) | CART | A logged-in customer's cart after logout and a new login: in the same tab it is kept (sessionStorage), and in a new tab or session it is **not** restored (no cart call, no badge). Assert the defined behaviour for both | UI | state/flow | P2 | The cart lives only in sessionStorage; a customer who logs in elsewhere loses it | Run 2: same tab kept `cart_id` and $40.31; a new-tab login landed on `/account` with no badge and no cart call |
| CART-IDEA-018 | CART | Cart API lifecycle: `POST /carts` returns 201 `{id}`; `POST /carts/{id}` adds; `GET /carts/{id}` shows `cart_items` with product price and `in_stock`; `DELETE /carts/{id}/product/{productId}` returns 204 and removes the item | API | happy path | P2 | Fast setup and teardown for UI tests, and contract coverage | Section 4 |
| CART-IDEA-029 (new) | CART | Adding to the cart while logged in reuses the existing cart: only `POST /carts/{cartId}` is sent (no new `POST /carts`), the toast "Product added to shopping cart." appears and `cart-quantity` goes up by the added quantity (2 to 3) | UI | state/flow | P2 | A second cart after login would split or lose items | Run 2: Pliers added while logged in to the same `cart_id` |
| CART-IDEA-019 | CART | Cart API negatives: unknown `product_id` gives 422 "The selected product id is invalid."; `GET /carts/{unknownId}` gives 404 "Requested item not found" | API | negative | P3 | Error contract | Section 3, cart API |
| CART-IDEA-020 | CART | The cart persists across a page reload in the same tab (badge and lines unchanged), and the behaviour in a new tab is defined | UI | state/flow | P3 | sessionStorage scope means a new tab may start empty | `cart_id` / `cart_quantity` in sessionStorage |
| CART-IDEA-021 | CART | A stale or deleted cart ID (cart gone on the server) shows the empty-cart state and resets the badge instead of a blank page with the old count | UI | negative | P3 | Observed a blank page, badge 3 and about 30 console errors | Screenshot `cart-stale-cart-id-blank-page.png` |
| CART-IDEA-022 | CART | Adding to the cart with a stale cart ID silently creates a new cart and adds the item (GET 404, then POST `/carts` 201) | UI | state/flow | P3 | The recovery path works today; keep it from regressing | Section 3, stale cart ID |
| CART-IDEA-023 | CART | Money formatting on the cart page: `product-price`, `line-price` and `cart-total` always show "$" with 2 decimals and a thousands separator (for example "$1,188.99") | UI | data integrity | P3 | Display consistency with invoices | Observed values |
| CART-IDEA-024 | CART | The remove-line control has an accessible name, is reachable with the keyboard (Tab and Enter) and has a stable `data-test` | UI | accessibility | P3 | It is currently `<a>` without href or name, so not keyboard operable | DOM of the last column |
| CART-IDEA-025 | CART | Toasts are announced to screen readers (role or aria-live), and the product-page quantity input's `aria-labelledby` points to an existing element | UI | accessibility | P4 | No role or aria-live on the toast; `aria-labelledby="Quantity"` points to a missing id | DOM checks |
| CART-IDEA-026 | CART | "Continue Shopping" on the cart page goes to `/` | UI | happy path | P4 | Navigation | `continue-shopping` |
| CART-IDEA-027 | CART | Loading the cart page logs no console errors ("TypeError: Cannot read properties of null (reading 'cart_items')") | UI | negative | P4 | Rendering before the data arrives; points to fragile templates | Console log |
| CHECKOUT-IDEA-001 | CHECKOUT | A logged-in customer goes through Cart, then Sign in ("Hello <first> <last>, you are already logged in. You can proceed to checkout."), then Billing Address (prefilled), then Payment, keeping the same cart lines and total | UI | happy path | P1 | The main checkout path up to payment | `proceed-1`, `proceed-2`, `proceed-3` (run 1 and run 2) |
| CHECKOUT-IDEA-002 (updated) | CHECKOUT | Credit Card with empty number, expiry, CVV and holder: Check payment stays disabled or shows field-level required messages; it never sends the request and shows only "Unknown error" | UI | negative | P1 | Observed in both runs: enabled button, API 422, and the UI shows "Unknown error" | `payment-error-message`, POST `/payment/check` 422 |
| CHECKOUT-IDEA-003 (updated) | CHECKOUT | `POST /payment/check` per method: valid `payment_details` return 200 `{"message":"Payment was successful"}`; missing or invalid ones return 422 with `payment_details.*` errors. Variants: bank-transfer, cash-on-delivery (observed 200 with `payment_details: {}`), credit-card (observed 422 with empty details), buy-now-pay-later, gift-card | API | negative | P1 | Server-side guard on payment data | Section 4 |
| CHECKOUT-IDEA-004 (updated) | CHECKOUT | Double-submit of "Confirm" (double-click, or a second click while `POST /invoices` is pending) creates exactly one invoice and one confirmation. The button should be disabled after the first click. Idea only: not attempted | UI | data integrity | P1 | Duplicate orders charge the customer twice | One click made exactly one `POST /invoices` 201 and one `DELETE /carts/{id}`; the button's state during the request wasn't observed |
| CHECKOUT-IDEA-027 (new) | CHECKOUT | Place an order with Cash on Delivery: "Check payment" shows `payment-success-message` "Payment was successful" and `finish` changes to "Confirm"; "Confirm" shows "Thanks for your order! Your invoice number is INV-<YYYY><6 digits>." and the number equals `invoice_number` in the `POST /invoices` 201 response | UI | happy path | P1 | The end of the purchase path | Run 2 order `INV-2026000005`; screenshot `checkout-order-confirmation.png` |
| CHECKOUT-IDEA-028 (new) | CHECKOUT | Totals consistency from cart to invoice: the `POST /invoices` response and `GET /invoices/{id}` have `subtotal` and `total` equal to the cart's `cart-total`, and `invoicelines` match the cart lines (product, quantity, unit price). Variants: one line; several lines; a qty 99 line; a discounted cart if one can be set up | API | data integrity | P1 | Money: the server computes the amount from `cart_id` | Cart $40.31 and invoice subtotal/total 40.31 with 2 matching lines |
| CHECKOUT-IDEA-029 (new) | CHECKOUT | After a successful "Check payment", changing `payment-method` (for example to Bank Transfer with empty fields) resets `finish` to "Check payment" and hides "Payment was successful", so "Confirm" can't submit unchecked payment details | UI | negative | P1 | Confirm doesn't call `/payment/check` again, so an unchecked method could be ordered | Run 2: "Confirm" stayed enabled with empty bank fields; Confirm made no new check call |
| CHECKOUT-IDEA-030 (new) | CHECKOUT | After "Confirm", the cart is cleared everywhere: `DELETE /carts/{cartId}` 204, `GET /carts/{cartId}` 404, sessionStorage `cart_id` and `cart_quantity` removed, `nav-cart` and `cart-quantity` hidden | UI | state/flow | P1 | Items left in the cart could be ordered twice | Run 2 observations, section 3 |
| CHECKOUT-IDEA-031 (new) | CHECKOUT | `POST /invoices` replay and bad input: posting again with an already-ordered (deleted) `cart_id`, an unknown `cart_id`, or an empty cart returns 4xx and creates no invoice; a missing billing field or payment method returns 422 | API | data integrity | P1 | The API is the last guard against duplicate or empty orders | `POST /invoices` body has only `cart_id` plus billing and payment; not tried |
| CHECKOUT-IDEA-032 (new) | CHECKOUT | Invoice and order access control: `GET /invoices/{id}` without a token returns 401 (observed); with another customer's token it returns 403 or 404; `POST /invoices` without a token returns 401; `POST /invoices` with a `cart_id` the customer didn't create is refused (record the idea; don't touch other users' data) | API | security | P1 | Invoices hold names and addresses; unauthenticated cart IDs could be ordered by anyone | Anonymous GET 401 observed; other cases not tried |
| CHECKOUT-IDEA-005 | CHECKOUT | Billing: `proceed-3` stays disabled while any required field is empty or invalid, and each field shows a visible message. Variants: house number empty, street empty, city empty, state empty, street 71+ chars, invalid postcode | UI | negative | P2 | Today only a disabled button is shown, with no reason given | Section 3, step 3 |
| CHECKOUT-IDEA-006 (updated) | CHECKOUT | The billing form is prefilled with every address field from the customer's profile, including house number; `GET /users/me` returns the house number given at registration | UI | data integrity | P2 | House number was empty in both runs; `address.house_number` is null in `/users/me` | Section 3, step 3 |
| CHECKOUT-IDEA-007 | CHECKOUT | Anonymous step 2 shows the "Sign in" and "Continue as Guest" tabs; the inline login empty submit shows "Email is required" and "Password is required" | UI | role/permission | P2 | Role-dependent step content | Step 2 snapshot |
| CHECKOUT-IDEA-008 | CHECKOUT | Guest form validation: empty submit shows "Email is required", "First name is required" and "Last name is required"; `plain` email shows "Email format is invalid"; check the max lengths of the names | UI | negative | P2 | Guest path input quality (no client limits observed) | `guest-*-error` |
| CHECKOUT-IDEA-009 | CHECKOUT | Payment method is required: `finish` is disabled while "Choose your payment method" is selected | UI | negative | P2 | Prevents an order with no payment type | Observed disabled state |
| CHECKOUT-IDEA-010 | CHECKOUT | Credit card number format: only `####-####-####-####` is accepted; `1234`, 16 digits without dashes, a space-separated number, letters, and 15- or 17-digit groupings show "Invalid card number format." | UI | negative | P2 | Payment data quality | Section 3, credit card |
| CHECKOUT-IDEA-011 | CHECKOUT | Expiration date: last month shows "Expiration date must be in the future."; the current month is accepted; `13/2030`, `00/2030`, `12/30` and `1/2030` show "Invalid date format. Use MM/YYYY." | UI | boundary | P2 | Date boundary on the month edge | Section 3, credit card |
| CHECKOUT-IDEA-012 | CHECKOUT | CVV accepts 3 or 4 digits; `12`, `12345` and `abc` show "CVV must be 3 or 4 digits." | UI | boundary | P2 | Payment data quality | Section 3, credit card |
| CHECKOUT-IDEA-013 | CHECKOUT | Bank transfer rules: bank name with digits shows "Bank name can only contain letters and spaces."; account name `123!` shows the account-name rule; account number `abc` or `12-34` shows "Account number must be numeric."; empty fields show a required message | UI | negative | P2 | Empty fields currently show format messages instead of required ones | Section 3, bank transfer |
| CHECKOUT-IDEA-014 | CHECKOUT | Buy Now Pay Later: Check payment is blocked until an installment (3, 6, 9 or 12) is chosen, including when the select was never touched; clearing it shows "Please select the number of monthly installments." | UI | negative | P2 | Untouched select left the button enabled | Section 3, BNPL |
| CHECKOUT-IDEA-015 | CHECKOUT | Gift card: the number accepts exactly 16 letters or digits (maxlength 16) and the validation code exactly 4 (maxlength 4), with the two exact messages for shorter, longer or symbol inputs | UI | boundary | P2 | Boundary of fixed-length fields | Section 3, gift card |
| CHECKOUT-IDEA-016 | CHECKOUT | The token expiring mid-checkout (5-minute JWT) at billing or payment: the user is asked to log in again without losing the cart and entered data, or the token is refreshed | UI | state/flow | P2 | Short TTL and `/users/refresh` returning 500 (see login.md) make this likely in real use | JWT exp - iat = 5 min |
| CHECKOUT-IDEA-017 | CHECKOUT | Payment details (card number, CVV) are not written to localStorage, sessionStorage or the URL, and are not echoed in error messages | UI | security | P2 | Card data exposure | The payment form posts card data to `/payment/check` |
| CHECKOUT-IDEA-022 (updated) | CHECKOUT | Cash on Delivery has no extra fields; "Check payment" sends `{"payment_method":"cash-on-delivery","payment_details":{}}`, gets 200, shows "Payment was successful" in `payment-success-message`, and changes `finish` to "Confirm" | UI | happy path | P2 | The simplest payment path; executed in run 2 (raised from P3) | POST `/payment/check` 200 |
| CHECKOUT-IDEA-033 (new) | CHECKOUT | The billing house number entered at step 3 is sent in `POST /invoices` and stored on the invoice (`GET /invoices/{id}`) | API | data integrity | P2 | The delivery address is incomplete without it, especially for Cash on Delivery | Request body and invoice have no house number field although 42 was entered |
| CHECKOUT-IDEA-034 (new) | CHECKOUT | Place an order with each other payment method, using obviously fake data, and check that the invoice's `payment.payment_method` matches. Variants: Bank Transfer (`Fake Bank`, `Test Account`, `123456789`); Credit Card (`0000-0000-0000-0000`, a future MM/YYYY, `123`, a letters-only holder name); Buy Now Pay Later (3, 6, 9 or 12 installments); Gift Card (16 letters or digits, 4-character code) | UI | happy path | P2 | Each method has its own fields and server rules | Section 3, payment; only Cash on Delivery was ordered |
| CHECKOUT-IDEA-035 (new) | CHECKOUT | `GET /invoices/{id}` after an order returns status "AWAITING_FULFILLMENT", `payment.payment_method` equal to the chosen method, billing fields equal to step 3, `user_id` of the customer, and `invoice_date` equal to the order time | API | happy path | P2 | Contract for the created order; the basis for the invoice and admin tests | Section 4, invoice probe |
| CHECKOUT-IDEA-018 | CHECKOUT | Card holder name: invalid characters show a readable message instead of an empty red alert; decide whether apostrophes, hyphens and periods (`O'Brien-Smith`, `Jo.Smith`) are allowed | UI | negative | P3 | Empty alert text; real names get rejected | Section 3, credit card |
| CHECKOUT-IDEA-019 | CHECKOUT | Billing postcode lookup: `1234AB` + `42` (NL) fills street, city and state and enables `proceed-3`; an invalid postcode shows "The postal code format is not valid for the selected country." | UI | happy path | P3 | Autofill drives the step's validity | `postcode-lookup-hint`, GET `/postcode-lookup` |
| CHECKOUT-IDEA-020 | CHECKOUT | Stepper: later steps can't be opened before they are reached; going back to earlier steps keeps entered data (billing, payment method) | UI | state/flow | P3 | Data loss on back navigation | The stepper shows "Cart 1, Sign in 2, Billing Address 3, Payment 4"; earlier steps were clickable |
| CHECKOUT-IDEA-021 (updated) | CHECKOUT | A payment error clears when the method or fields change (no stale "Unknown error" after switching to Cash on Delivery); today it clears only when a later check succeeds | UI | state/flow | P3 | A stale error blocks or confuses the user | Observed in both runs |
| CHECKOUT-IDEA-023 | CHECKOUT | Guest checkout happy path: valid email and names continue to billing with the same cart | UI | happy path | P3 | Alternative path; not submitted | `guest-submit` |
| CHECKOUT-IDEA-024 | CHECKOUT | Script or HTML input in billing street and city, guest names and card holder is shown escaped and rejected or stored safely | UI | security | P3 | XSS through checkout fields (record the idea only) | No client filtering on the guest names or billing street |
| CHECKOUT-IDEA-026 (updated) | CHECKOUT | Opening `/checkout` with no cart shows "The cart is empty. Nothing to display." and later steps can't be reached. Variants: a cart with no lines (works today); no `cart_id` at all, for example a fresh tab or right after an order (today: a blank stepper, about 14 console errors, and no nav user menu or Sign in link) | UI | negative | P3 | Prevents an empty order and a broken page after every order | Run 2: `/checkout` after the order, screenshot `checkout-after-order-reload-blank.png` |
| CHECKOUT-IDEA-036 (new) | CHECKOUT | Back and refresh on the order confirmation: Back leaves checkout without resubmitting; refresh or Forward doesn't create a second invoice and shows either the confirmation again or the empty-cart state, never a blank page | UI | state/flow | P3 | Users often refresh after paying; the invoice number is lost today | Run 2: Back went to the product page; Forward gave a blank stepper; no extra `POST /invoices` |
| CHECKOUT-IDEA-037 (new) | CHECKOUT | Invoice number format and uniqueness: `invoice_number` matches `INV-` + 4-digit year + 6-digit zero-padded sequence, and two consecutive orders get different, increasing numbers | API | data integrity | P3 | Invoice numbers are business identifiers and must not collide | `INV-2026000005` |
| CHECKOUT-IDEA-038 (new) | CHECKOUT | The order total (and items) is visible before "Confirm" and on the confirmation, equal to `cart-total` | UI | data integrity | P3 | Today the customer confirms without seeing the amount; payment and confirmation show no total | Run 2, payment step and confirmation DOM |
| CHECKOUT-IDEA-025 | CHECKOUT | Checkout for an admin user: allowed or blocked, as defined (admin side not explored) | UI | role/permission | P4 | Role difference | Assumption, see open questions |
| CHECKOUT-IDEA-039 (new) | CHECKOUT | The order confirmation is announced to screen readers (role "status" or aria-live, or focus moved to it) and has a stable `data-test` for the message and the invoice number | UI | accessibility | P4 | Today it is `div#order-confirmation` with no role, aria-live or data-test | Confirmation DOM |

## 6. Possible defects

1. **Suspected (money / data integrity): the cart API accepts a cumulative quantity above 99.**
   - Steps: `POST /carts` to create a cart, then `POST /carts/{id}` with `{product_id: <Pliers>, quantity: 95}`, then again with `quantity: 10`. Then `GET /carts/{id}` and open `/checkout`.
   - Expected: the second add is refused or capped at 99.
   - Actual: 200 both times. The stored quantity is 105, the line $1,261.05, the badge 106, the input shows 105 (invalid), and "Proceed to checkout" is enabled.
2. **Suspected (data integrity): out-of-stock products can be added through the API and checked out.**
   - Steps: `POST /carts/{id}` with the Long Nose Pliers ID (product page shows "Out of stock") and quantity 1, then open `/checkout`.
   - Expected: 4xx, or at least the line flagged and checkout blocked.
   - Actual: 200 "item added or updated". The line shows like any other ($14.24) and `proceed-1` is enabled.
3. **Suspected (payment): empty credit-card fields show only "Unknown error".** (updated: reproduced in run 2)
   - Steps: logged in, reach Payment, choose Credit Card, leave all 4 fields empty, click "Check payment".
   - Expected: the button is disabled or each field shows "required".
   - Actual: the button is enabled, `POST /payment/check` returns 422 with 4 "required" errors, and the UI shows "Unknown error" in `payment-error-message`. The error stays visible after switching to Cash on Delivery. Run 2: the same, and the error cleared only when the Cash on Delivery check succeeded.
4. **Suspected: "Check payment" is enabled with untouched required fields for every method** (bank transfer, credit card, BNPL, gift card). Messages appear only after a field is touched.
5. **Suspected: the card holder name shows an empty error box.**
   - Steps: Credit Card, enter `John 3` (or `O'Brien-Smith`, `Jo.Smith`) as Card Holder Name and tab out.
   - Expected: a readable message.
   - Actual: a red `alert-danger` box with no text; the button is disabled.
6. **Suspected: the billing house number isn't prefilled.** (updated: reproduced in run 2, root cause narrowed)
   - Steps: register a customer with a house number (run 2: 42), log in, reach Billing Address.
   - Expected: house number prefilled.
   - Actual: country, postcode, street, city and state are prefilled, but House number is empty and `proceed-3` is disabled until it's typed again. `GET /users/me` returns `address.house_number` as null, so registration (or the profile API) doesn't store or return it. See [signup.md](signup.md) for the registration side.
7. **Suspected (usability): the billing step gives no reason for a disabled "Proceed to checkout".** Clearing street, city or state, or entering a 71+ char street, disables `proceed-3` with no field message.
8. **Suspected: a stale cart ID breaks the cart page.** (updated: see also defect 16)
   - Steps: have a cart, then let the cart disappear on the server (seen after the environment reset; it can likely be reproduced by putting a non-existent `cart_id` in your own sessionStorage), and open `/checkout`.
   - Expected: the empty-cart state and the badge reset.
   - Actual: a blank cart area, the badge still shows the old count "3", `GET /carts/{id}` 404 twice, about 30 console errors. Screenshot `test-results/mcp/cart-stale-cart-id-blank-page.png`.
9. **Suspected (minor): contradictory toasts for an over-limit quantity in the cart.** Entering `150` in the cart quantity shows both "Product quantity updated." and "You can order at most 99 of this product.".
10. **Suspected (accessibility): the remove-line control is an `<a class="btn btn-danger">` with no href, accessible name or data-test**, so keyboard and screen-reader users can't remove lines.
11. **Suspected (minor): console errors on every cart load**: "TypeError: Cannot read properties of null (reading 'cart_items')", repeated about 7 times.
12. **Suspected (minor, outside scope): a stale product URL shows a blank page and `/products/{id}/related` returns 500** instead of a not-found message.
13. **Suspected (minor): inconsistent wording.**
    - The postcode error differs between registration ("Please enter a valid postal code for the selected country.") and billing ("The postal code format is not valid for the selected country.").
    - An empty Bank Name shows "Bank name can only contain letters and spaces." instead of a required message.
14. **(new) Suspected (payment / money): "Confirm" stays enabled after the payment method changes.**
    - Steps: logged in with a cart, reach Payment, choose Cash on Delivery, click "Check payment" ("Payment was successful", button becomes "Confirm"), then change Payment Method to Bank Transfer and leave its fields empty.
    - Expected: the success message disappears and the button goes back to "Check payment".
    - Actual: "Payment was successful" stays, `finish` stays "Confirm" and enabled, and clicking Confirm sends no new `/payment/check`. **Confirm wasn't clicked in this state** (one-order limit), so what gets stored is unknown.
15. **(new) Suspected (data integrity): the billing house number is dropped from the order.**
    - Steps: at Billing Address enter house number `42` (postcode `1234AB`, NL), proceed, pay with Cash on Delivery, click Confirm.
    - Expected: `POST /invoices` and the stored invoice include the house number.
    - Actual: the `POST /invoices` body has `billing_street`, `billing_city`, `billing_state`, `billing_country` and `billing_postal_code` only, and `GET /invoices/{id}` has no house number field. The address on the order is incomplete.
16. **(new) Suspected: `/checkout` with no cart shows a blank page.**
    - Steps: place an order (or open `/checkout` in a fresh tab with no `cart_id` in sessionStorage), then reload `/checkout` (or use Back and then Forward from the confirmation).
    - Expected: "The cart is empty. Nothing to display."
    - Actual: only the stepper, a blank body, no API call for the cart, about 14 "TypeError: Cannot read properties of null (reading 'cart_items')" console errors, and neither `nav-menu` nor `nav-sign-in` in the nav. Screenshot `test-results/mcp/checkout-after-order-reload-blank.png`.
17. **(new) Suspected (privacy): logout leaves the customer's cart in the browser tab.**
    - Steps: log in, add items to the cart, log out through `nav-menu` and `nav-sign-out`, then open `/checkout`.
    - Expected: the cart is cleared, or at least hidden, after logout.
    - Actual: the badge still shows 3, sessionStorage keeps `cart_id`, and `/checkout` lists all the customer's lines and the total ($40.31) to the anonymous user, who can proceed with them.
18. **(new) Suspected (minor): `GET /users/me` returns 401 right after a successful login.** After `POST /users/login` 200 at checkout step 2 and on `/auth/login`, the first `/users/me` call returned 401 before two calls returned 200. No visible effect was seen. Login behaviour belongs in [login.md](login.md); it's recorded here because it happens at checkout step 2.

## 7. Not explored

- **(updated) Confirming with any payment method other than Cash on Delivery.** Only one order is allowed per run. Bank Transfer, Credit Card, Buy Now Pay Later and Gift Card were not checked successfully or confirmed in run 2 (see CHECKOUT-IDEA-034).
- **(new) Clicking "Confirm" after switching methods** (defect 14), and **double-clicking "Confirm"** (CHECKOUT-IDEA-004). Both would risk a second or unusual order.
- **(new) `POST /invoices` probes** (replay with the old `cart_id`, unknown cart, no token). They could create extra orders. Recorded as ideas only.
- **(new) The invoice and account pages** (`/account`, `/account/invoices`, invoice detail, PDF download) beyond the confirmation screen. Out of scope by instruction. `/account` was only seen as the landing page after the new-tab login. The invoice was read only through `GET /invoices/{id}` for the throwaway account's own order.
- **(new) Adding to the cart after the order** (whether a new cart is created). Skipped to keep data to a minimum. The stale-ID recovery in run 1 suggests a new `POST /carts`.
- **(new) Whether `POST /carts/{id}` sends an auth header when logged in** (that is, whether the cart is bound to the user on the server). Request headers weren't inspected, by rule.
- **Submitting "Continue as Guest".** It may create a guest customer record, which isn't covered by the data rules.
- **Cart discounts** (`additional_discount_percentage`, `discount_percentage` are in the cart payload; `eco_discount_*` and `additional_discount_*` are in the invoice) and **rentals or location offers** (`is_rental`, `is_location_offer`). Not visible in the UI paths taken.
- **Product search, filters, sorting and category pages.** Only the home page product cards were used to reach products. The nav categories (Hand Tools, Power Tools, Other, Special Tools, Rentals) were seen but not opened.
- **Favourites** (`add-to-favorites`) and **Compare** (`add-to-compare`) on the product page. Seen, not clicked.
- **Contact, profile and admin**, including the admin view of the placed order. Out of scope; admin needs a saved admin session.
- **The language switcher**, the chat widget (`chat-toggle`) and "Show live shop activity" (`live-activity-toggle`). Seen, not used.
- Removed from this list in run 2 (now explored): the final "Confirm" action, a successful "Check payment", logged-in add to cart, and the cart after logout and re-login (same tab and new tab).

## 8. Open questions

1. Is 99 the maximum per product line in total (across repeated adds), or per add action? Should the API enforce the total?
2. Should out-of-stock products be addable to the cart through the API, and what should the cart show if a product goes out of stock after it was added?
3. (updated) Should a logged-in customer's cart be stored against the account (surviving logout, a new tab or a new device)? Today the cart ID lives only in sessionStorage: a new-tab login doesn't restore it, and logout doesn't clear it.
4. Are cart IDs meant to be bearer secrets (no auth on `/carts/*`)? What is the expected protection for a customer's cart, and can `POST /invoices` order a cart the customer didn't create?
5. Is silent clamping of out-of-range quantities on the product page (0 to 1, 150 to 99) intended, or should a message be shown?
6. Is removing a cart line without confirmation intended?
7. Which card-holder names are valid (apostrophes, hyphens, periods)? Which card number formats (spaces, no separators)?
8. Should Check payment be possible before the required fields are touched?
9. (updated, partly answered) After Confirm, an invoice is created immediately (status "AWAITING_FULFILLMENT") and the cart is deleted on the server. Still open: is a double-submit of Confirm, or a replay of `POST /invoices`, guarded against duplicates?
10. What can an admin do at checkout (role difference)?
11. When does the public environment reset its data (observed around 06:00 UTC, with product IDs regenerated)? Test data must look products up by name or through the API. (new) Does the invoice sequence restart at the reset (`INV-2026000005` was the 5th number shortly after it)?
12. (new) Should the order confirmation show the total, the items, the payment method or a link to the invoice? Should it survive a reload?
13. (new) Is the house number meant to be part of the billing address on the invoice? Today it's required at step 3 but not sent.
14. (new) Should "Confirm" re-validate the payment details, or should any change to the payment method reset the step to "Check payment"?
15. (new) Should logout clear the cart from the tab?

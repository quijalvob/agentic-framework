# ADR 005: Locators for registration fields and elements without a role or data-test

- **Status:** Accepted
- **Date:** 2026-11-19

## Context

The conventions prefer `getByRole`, then `getByLabel`, then `getByTestId`, and forbid layout-based CSS. On `/auth/register` (checked live 2026-11-19):
- Every control has a `data-test` and an `id`, and each `<label for>` matches its input id. Today only "Date of Birth *" ends with `*`. AUTH-TC-017 expects all 12 labels to end with `*`, so 11 label texts are expected to change.
- The password show/hide button has no accessible name and no data-test. It is the only button inside the `<app-password-input>` component.
- The strength meter (`.password-strength .strength-bar .fill`, inline `width: N%`) has no role and no data-test. The human decided (Q7) to assert its fill width only.
- AUTH-TC-009 asserts that markup is rendered as text: no `<b>`/`<script>` inside `nav-menu`, no `<img src="x">` on the page. AUTH-TC-017 reads the label tied to each input by `for`/`id`.
- On `/checkout`, the three "Proceed to checkout" buttons share one accessible name, and earlier steps stay in the DOM.

## Decision

1. Registration form controls are located by `getByTestId`, not by label text, so a label fix doesn't break every registration test. The label text is asserted separately through `registerPage.labelFor(field)`, which resolves `label[for="<input id>"]`.
2. Buttons with a unique accessible name use `getByRole` (Register, Login, Add to cart). Buttons without one use `data-test` (`proceed-1/2/3`).
3. Raw locators are allowed **only inside page objects** and only in these cases, each with a comment pointing to this ADR:
   - component tag plus role: `app-password-input` → `getByRole('button')` (password toggle)
   - semantic component classes: `.password-strength .strength-bar .fill` (strength meter, read as a number by `passwordStrengthPercent()`)
   - an element type or attribute that is itself the thing under test: `label[for=…]`, `b, script` inside `nav-menu`, `img[src=…]`
4. Never anything based on position, nesting depth, nth-child or utility classes (layout).

## Consequences

- When the app adds an accessible name or data-test to the toggle or meter, switch the page object to it and drop the exception.
- If the meter's class names change, only `RegisterPage` changes. AUTH-TC-016 then fails with "element not found", and must not be weakened.
- `playwright/no-raw-locators` stays a warning in `pages/` and an error in `tests/`.

## Amendment 2026-11-25: login page

- `/auth/login` uses the same `<app-password-input>` component (checked live 2026-11-25). Its show/hide button also has no accessible name and no data-test. `LoginPage.passwordToggle` uses the same exception as `RegisterPage.passwordToggle` (component tag plus role). AUTH-TC-039 expects a name (suspected defect). When one is added, switch both page objects to `getByRole` with the name.
- The submit control on `/auth/forgot-password` (data-test `forgot-password-submit`) is located by data-test, because AUTH-TC-037 asserts its value "Set New Password". The user-menu links (`nav-my-*`) are located by data-test for the same reason: AUTH-TC-030 asserts their texts.
- "Forgot your Password?" (link) and "Sign in with Google" (button, name from aria-label) have unique accessible names, so they use `getByRole`.

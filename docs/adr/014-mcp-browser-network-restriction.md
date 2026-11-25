# ADR 014: Restricting the agents' Playwright browser (MCP) to the Toolshop hosts

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

CLAUDE.md and conventions 7a said the agents' browser (`mcp__playwright__*`, defined in `.mcp.json`) "can only reach the Toolshop site and API". On 2026-11-25, while confirming AUTH-TC-038, the test-architect clicked "Sign in with Google", and the popup loaded `accounts.google.com`. Nothing was typed there. The human's answer (2026-11-25): "(a) Check and fix .mcp.json (Recommended)".

Root cause, from the pinned `@playwright/mcp` 0.0.84 (`node node_modules/@playwright/mcp/cli.js --help`): `--allowed-origins` is "a semicolon-separated list of TRUSTED origins to allow the browser to request … Important: *does not* serve as a security boundary and *does not* affect redirects." It works through Playwright request routing, which sees only the first request of a redirect chain. The popup's first request went to the allowed API (`/auth/social-login`), and the API's 302 to Google was never checked. `--blocked-origins` has the same limitation. The separator syntax was correct.

Reproduced on 2026-11-25 by starting the MCP CLI separately over stdio with the old args. A plain `browser_navigate` to `https://www.google.com/` or `https://example.com/` was blocked (`ERR_BLOCKED_BY_CLIENT`). But the Google popup loaded the Google sign-in page through the redirect (2 Google requests finished), and `context.request.get('https://www.google.com/')` from `browser_run_code_unsafe` returned 200.

## Decision

Keep `--allowed-origins` (it gives a clear `ERR_BLOCKED_BY_CLIENT` on direct navigations), and add a network-level restriction with the CLI's own proxy flags:

```
--proxy-server http://127.0.0.1:9
--proxy-bypass practicesoftwaretesting.com,api.practicesoftwaretesting.com
```

- Chrome sends every request to a proxy at `127.0.0.1:9`, where nothing listens, so the connection is refused. Only the two Toolshop hosts bypass the proxy and connect directly. A bypass entry without a leading dot matches that exact host only.
- This is enforced in Chrome's network stack. It covers every request, including redirect hops, popups, new tabs, iframes, service workers and in-page `fetch`. Playwright's `context.request` (and `route.fetch`) use the same proxy setting and are blocked too.
- It fails closed. On a machine that needs a corporate proxy, the Toolshop hosts are reached directly; if that's impossible, the browser can't reach anything, and nothing leaks.

Verified with the exact `.mcp.json` args (separate MCP process, headless, no account used, nothing typed):
- Allowed:
  - `browser_navigate` to the app
  - `fetch` to the API from the page: 200
  - `context.request` to the API: 200
- Blocked:
  - navigations to Google and example.com
  - in-page `fetch` to example.com
  - the Google popup's redirect hop (`ERR_PROXY_CONNECTION_FAILED`, popup ends on `chrome-error://chromewebdata/`, 0 Google requests finished)
  - `context.request` to Google (`ECONNREFUSED 127.0.0.1:9`)

## `browser_run_code_unsafe` is denied

`browser_run_code_unsafe` runs arbitrary JavaScript in the MCP server's Node process ("RCE-equivalent", per its own description). Node's global `fetch` there doesn't go through the browser, so it still reached `https://www.google.com/` (200) in the verification. The pinned package can't disable that tool on its own, because it belongs to the `core` capability together with every basic browser tool.

Human decision 2026-11-25: "(a) Add a deny rule (Recommended)". A Claude Code permission rule in `.claude/settings.json` (permissions → deny `mcp__playwright__browser_run_code_unsafe`) denies the tool for every agent and the main session. The main session adds it with the human. Agents don't edit permission settings. With the rule in place, nothing the agents can run in the browser tool can reach a host other than the two Toolshop hosts, so the restriction has no remaining gap. `browser_evaluate` runs inside the page and is covered by the proxy.

Instead of `browser_run_code_unsafe`, agents use:
- `browser_click`, `browser_tabs` and `browser_network_requests` / `browser_network_request` to open a popup and see where it went
- for checks that need Playwright code (routes, events), a scratch Playwright probe: a spec and config in the scratchpad, run with `npx playwright test --config=<scratch config>`. That is how ADR 012, ADR 013 and this ADR were verified. Never a spec in `tests/`.

## Headed browser

Human decision 2026-11-25: "(b) Keep it headed". `.mcp.json` has no `--headless`, so the agents' browser opens a visible Chrome window (the CLI's default). The verification above ran headless only because it was a separate check process; the network flags behave the same either way.

## Consequences

- The change takes effect when Claude Code restarts the MCP server (a new session). A session that was already running keeps the old behaviour.
- `.mcp.json` affects only the agents' browser. `playwright.config.ts` and the test runs (`npx playwright test`) are unchanged: tests still have normal network access. AUTH-TC-038 stays safe there because `LoginPage.openGoogleSignIn()` never lets the popup reach Google (ADR 013).
- If a future case needs another host in the agents' browser, add it to both `--allowed-origins` and `--proxy-bypass`, and update conventions 7a.
- If something ever listens on `127.0.0.1:9` on an agent's machine, requests to other hosts would go to it. It would still not be an HTTP proxy, so they would fail, not leak.

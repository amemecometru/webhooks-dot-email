# Spec 011: Sandbox inbox viewer (free-tier hook)

Status: ready for implementation
Owner: opencode
Depends on: Spec 001 (merged), Spec 010 (free plan and `api_keys.plan`). Spec 010 must land first or in the same branch.

## Goal

Every message an agent sends or receives can be read in a web viewer, with no code and no card. This is the free-tier hook: a developer sends a test email, opens a link, and sees it rendered. Upgrading is what makes delivery and longer retention work.

It is not a full dashboard. It is one read-only page per agent, plus a JSON feed behind it.

## Decisions (do not re-open)

- **Every agent gets the viewer, on every plan.** The viewer is the free hook, so it is never paywalled.
- **Free-plan sends are still delivered**, up to `FREE_SEND_PER_MONTH` (default 100) per agent per UTC month. Over the cap, sends return `402 { "error": "free_send_limit_reached" }` and are not queued. Paid plans are unaffected.
- **Retention:** messages are kept 7 days on free plans and 30 days on paid. A cron deletes older rows. Deletion is the only write the viewer path ever triggers, and it happens in the scheduled job, not on read.
- **Access uses a signed link, not a login.** `POST /api/sandbox/session` returns a URL valid for 24 hours. It contains an HMAC token bound to the agent id and expiry. No cookies, no accounts, no password. A leaked link exposes one agent's mail for at most 24 hours, so issue it only to the owner.
- **The viewer renders HTML mail inertly.** HTML bodies go into a sandboxed iframe with no scripts, no forms, no same-origin access, and a strict CSP. Plain text is HTML-escaped.

## Data

No new tables for messages. The viewer reads `emails` (outbound) and `inbound_emails` (inbound, joined through inboxes from Spec 010 for ownership).

Add to `src/db/schema.sql` and `src/db/init.ts`:

```sql
CREATE INDEX IF NOT EXISTS idx_emails_agent_created   ON emails(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbound_inbox_received ON inbound_emails(inbox_id, received_at DESC);
```

Outbound messages must have an `agent_id` (they do). Inbound messages for an inbox are owned via `inbound_emails.inbox_id` → `inboxes.agent_id`. Inbound rows matched only by a sender route (no inbox) are owned via `inbound_emails.agent_id`, which Spec 001 sets to the route owner. The viewer queries both.

## New secret and vars

- Secret `SANDBOX_SIGNING_SECRET`: 32+ random bytes, used for HMAC. Add it to `REQUIRED` in `scripts/check-secrets.mjs` with a one-line reason.
- Vars in `wrangler.jsonc`: `FREE_SEND_PER_MONTH` (100), `SANDBOX_LINK_TTL_SECONDS` (86400), `RETENTION_DAYS_FREE` (7), `RETENTION_DAYS_PAID` (30).
- Update `src/types.ts` `Env` with the new secret and vars.

## Endpoints

### POST /api/sandbox/session (authenticated)

Returns a viewer link for the caller:

```json
{ "url": "https://webhooks.email/sandbox/<token>", "expires_at": "<ISO>" }
```

Token format: `base64url(JSON{agent_id, exp}) + "." + base64url(HMAC-SHA256(SANDBOX_SIGNING_SECRET, payload))`. Build and verify it with the Web Crypto helpers already in `src/lib/crypto.ts`. Compare signatures with the existing `timingSafeEqualStr`.

### GET /sandbox/:token (public, HTML)

- Verify the token: signature valid, not expired. Otherwise return `404` with a plain "link expired or invalid" page. Do not say which check failed.
- Render a single HTML page: a list of messages, newest first, 25 per page, with a `?before=` cursor.
- Each row: direction (sent / received), subject, from, to, status, time. Clicking a row expands the message.
- Response headers on this page: `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-src 'self'; img-src 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: private, no-store`.
- The message body is rendered into `<iframe sandbox="" srcdoc="...">` (empty sandbox attribute: no scripts, no forms, no top navigation, no same-origin). Escape `srcdoc` with `&quot;` and `&amp;`.
- Plain text bodies are HTML-escaped, wrapped in `<pre>`, and rendered without the iframe.
- No JavaScript on the page. Expansion uses `<details>` and `<summary>`.

### GET /sandbox/:token/messages.json (public, JSON)

Same token check. Returns:

```json
{ "messages": [ { "id", "direction": "sent|received", "subject", "from", "to", "status", "created_at", "text", "html" } ], "next_before": "<ISO>" | null }
```

`html` is included as a raw string. The consumer is responsible for rendering it safely. This is a data endpoint, so do not return it with `text/html`.

## Free-plan send cap

In `sendEmailRoute` (`src/api/email.ts`), before enqueueing:

1. If `api_keys.plan = 'free'`, count the agent's `emails` rows created in the current UTC month with `status != 'failed'`.
2. At or above `FREE_SEND_PER_MONTH`, return `402 { "error": "free_send_limit_reached", "limit": N, "resets_at": "<first of next UTC month>" }`. Do not enqueue, do not charge.
3. Count query failure → fail closed on free plans only (return 503). Paid plans skip the count entirely.

Use a single indexed query. Do not count in JavaScript.

## Retention

Run retention on the weekly cron, not the per-minute drain, so the drain stays cheap. Add a new `purgeOldMessages(env, now)` in `src/lib/retention.ts`, called from the `WEEKLY_BILLING_CRON` handler after `weeklyBilling`.

- Delete `emails` where `created_at < now - RETENTION_DAYS_<plan>` for the owner's plan. Join `api_keys` for `plan`.
- Delete `inbound_emails` the same way, by owner plan. Keep `billing_runs` and `charges` forever: they are the billing record, not message content.
- Log counts as JSON: `{ "event": "retention.purge", "emails": n, "inbound": n }`.
- Purge failures are logged, never thrown. They must not block billing.

## Test plan

Add `suite('sandbox viewer')` to `test/run-tests.mjs`:

1. `POST /api/sandbox/session` returns a URL whose token verifies; tampered token → 404.
2. Expired token (set `exp` in the past, re-sign) → 404 with the generic page.
3. Viewer lists the caller's sent and received messages, and nothing from another agent.
4. Viewer response has the CSP, `X-Frame-Options`, and `no-store` headers.
5. HTML body is inside an iframe with an empty `sandbox` attribute; a `<script>` payload in the body does not appear unescaped in the page.
6. Plain-text body with `<b>` is escaped.
7. `messages.json` returns `html` as a string and `Content-Type: application/json`.
8. Free plan: the 101st send in a month → 402, no `emails` row, no charge. Paid plan: 101st send succeeds.
9. Free-plan count query error → 503, no send. Paid plan: count query not executed.
10. Retention: a free-plan message 8 days old is deleted; a paid one 8 days old is kept; a paid one 31 days old is deleted. Charges and billing runs are kept.
11. Weekly cron runs billing and then retention; a retention error does not stop billing.
12. `check-secrets.mjs` lists `SANDBOX_SIGNING_SECRET`.
13. All existing tests still pass. Do not delete or weaken any.

Run `npm run typecheck && npm test`. Zero failures.

## Out of scope

- A logged-in dashboard, account management, or key rotation UI.
- Sending from the viewer, replying, or editing messages.
- Sharing links with other people beyond the 24-hour signed link.
- Attachments in the viewer (Spec 004).
- Test-mode keys that never deliver. Revisit only if free-plan delivery causes abuse.

## Risks to watch

- **Free-plan delivery is the abuse surface.** Spec 002 limits still apply to free sends. The monthly cap here is an upper bound, not a substitute for them.
- **`srcdoc` escaping is easy to get wrong.** The test in item 5 must check the rendered HTML, not just the function that escapes it.
- **Signed links are bearer tokens.** Do not log them, and do not include them in webhook payloads.

## Definition of done

- All acceptance tests pass, and `npm run typecheck` is clean.
- `SANDBOX_SIGNING_SECRET` added to `check-secrets.mjs` and documented in `README.md`.
- New vars in `wrangler.jsonc` with the defaults above.
- No secrets read or added. Do not touch `.env` or Stripe keys.
- Commit message: `feat(sandbox): signed viewer links, free-plan send cap, retention purge`

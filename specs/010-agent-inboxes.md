# Spec 010: Agent inboxes

Status: ready for implementation
Owner: opencode
Depends on: Spec 001 (merged). Spec 002 Part C (inbound caps) should land first or in the same branch. Spec 002 Part A is changed by this spec (see "Key creation changes").
Numbering: this is the lead product from the launch plan. Specs 003 and 004 (signing, attachments) follow.

## Goal

A developer or agent can, in one request, get a real email address that delivers every inbound message as JSON to an endpoint they choose. Target: a working inbox in under 60 seconds from a copy-pasted `curl`.

This is the product the quickstart demonstrates. Nothing here is a sandbox or a dashboard.

## Decisions (do not re-open)

- An **inbox** is an address `<inbox_id>@webhooks.email` owned by one agent. Every message to that address is delivered to that inbox's `callback_url`.
- Routing order for an inbound message: (1) inbox matching the exact `to` address, (2) sender route from `inbound_routes`, (3) unrouted. The inbox wins over sender routes.
- The inbox owner pays `email.inbound` per routed message, per Spec 001. No separate `webhook.send` charge for the fan-out.
- A **free plan** exists so the quickstart works without a card. Free keys get 3 inboxes and 100 inbound messages per UTC day per agent. Cap values come from wrangler vars, not code.
- Inbox ids are random and unguessable: `ib_` plus 20 base32 characters. No user-chosen addresses in this spec.

## Key creation changes (this is the free-plan path)

Spec 002 Part A requires a verified Stripe customer ID. That blocks the quickstart. Resolve it this way:

- `POST /api/keys/generate` accepts one of two bodies:
  - `{ "agent_name", "stripe_customer_id" }` (paid path, unchanged, with Spec 002 verification), or
  - `{ "agent_name", "plan": "free" }` (new). The server creates the Stripe customer itself with `POST /v1/customers`, metadata `{ "plan": "free", "agent_id": <agent_name> }`, and stores the returned `cus_` id. Free agents never supply a customer id.
- Exactly one of `stripe_customer_id` or `plan` must be present. Both or neither → 400.
- Free-plan key creation is subject to the per-IP limit from Spec 002 Part A (`KEYS_PER_IP_PER_DAY`).
- Stripe unavailable during free-plan creation → 503, no key created.

This also closes the Spec 002 hole, because users can no longer supply someone else's customer id on the free path, and the paid path keeps its verification.

## Data model

Add to `src/db/schema.sql` and `src/db/init.ts`:

```sql
CREATE TABLE IF NOT EXISTS inboxes (
  inbox_id      TEXT PRIMARY KEY,           -- ib_<20 base32 chars>
  agent_id      TEXT NOT NULL,
  address       TEXT UNIQUE NOT NULL,       -- <inbox_id>@webhooks.email, lowercase
  name          TEXT,
  callback_url  TEXT NOT NULL,              -- https, passes httpsUrlSchema
  status        TEXT NOT NULL DEFAULT 'active',  -- active | disabled
  created_at    TEXT NOT NULL,
  FOREIGN KEY(agent_id) REFERENCES api_keys(agent_id)
);
CREATE INDEX IF NOT EXISTS idx_inboxes_agent ON inboxes(agent_id);
```

Add to `inbound_emails`: `inbox_id TEXT` (nullable). Set it when an inbox matched.

Add `plan TEXT NOT NULL DEFAULT 'paid'` to `api_keys` (values `free` | `paid`). Existing rows default to `paid`, so the migration is safe.

## Endpoints

All authenticated with `Authorization: Bearer <key>` unless noted.

### POST /api/inboxes

Body (strict): `{ "name"?: string (≤64), "callback_url": https URL }`.

- Enforce the plan limit: free = 3 active inboxes, paid = `PAID_INBOXES_MAX` (wrangler var, default 100). Over the limit → `403 { "error": "inbox_limit_reached", "limit": N }`.
- Generate `inbox_id` and `address`, insert, return `201`:

```json
{
  "inbox_id": "ib_...",
  "address": "ib_...@webhooks.email",
  "callback_url": "https://...",
  "status": "active",
  "created_at": "..."
}
```

### GET /api/inboxes

Returns the agent's inboxes, newest first, `{ "inboxes": [...] }`. Only the caller's own rows.

### PATCH /api/inboxes/:inboxId

Body (strict): `{ "callback_url"?: https URL, "status"?: "active" | "disabled" }`. At least one field required. Ownership check: another agent's inbox → `404` (not `403`, so ids are not confirmed).

### DELETE /api/inboxes/:inboxId

Sets `status = 'disabled'`. Does not delete rows, so the audit trail stays. Disabled inboxes stop delivering. Mail to a disabled inbox falls through to sender routes, then unrouted. Returns `200 { "inbox_id", "status": "disabled" }`.

### GET /api/inboxes/:inboxId/messages

Query: `limit` (1–50, default 20), `before` (ISO timestamp cursor). Returns the caller's inbox messages from `inbound_emails` where `inbox_id` matches, newest first:

```json
{ "messages": [ { "inbound_id", "from", "to", "subject", "text_preview", "status", "received_at" } ], "next_before": "..." | null }
```

`text_preview` is the first 280 characters of `body`. Full bodies come through the webhook, not this endpoint, in this spec.

## Inbound path changes

In `handleRawMessage` and `storeInbound` (Spec 001 structure):

1. Normalise `to` to lowercase.
2. Look up an **active** inbox by `address = to`. If found, route = inbox (owner = `inbox.agent_id`, callback = `inbox.callback_url`).
3. If no inbox, fall back to the sender route lookup from Spec 001.
4. If neither matches, `unrouted` as today.
5. On a match: apply the Spec 002 Part C cap, bucket `inbound:<address>:<utc-day>`, using `INBOUND_PER_ROUTE_PER_DAY` for inboxes. Free-plan owners also check `FREE_INBOUND_PER_DAY` (default 100) on bucket `inbound-owner:<agent_id>:<utc-day>`.
6. Insert the `inbound_emails` row with `inbox_id` set on inbox matches.
7. Enqueue the webhook to the callback, owned by the matched agent, with this payload shape (extends the Spec 001 shape):

```json
{
  "event": "email.inbound",
  "inbox_id": "ib_...",          // null for sender-route matches
  "inbound_id": "inb_...",
  "from": "...",
  "to": "ib_...@webhooks.email",
  "subject": "...",
  "text": "...",
  "received_at": "..."
}
```

8. Charge `email.inbound` to the matched agent (`logChargeAsync(env, owner, 'email.inbound', inboundId)`), once. Free-plan owners are charged to their customer as usual. Their balance is $0 at the free cap, so no Stripe invoice is created below the cap. See "Billing for free plans" below.

## Billing for free plans

Free plans are metered like paid ones, but the weekly billing run skips customers whose `api_keys.plan = 'free'`. Their charges still write `billed` rows so usage is visible. Add a `WHERE plan = 'paid'` join in `weeklyBilling` (Spec 001 query) and a test. Usage above the free caps is rejected, not charged.

## Test plan

Add `suite('agent inboxes')` in `test/run-tests.mjs`:

1. Free key creation: `plan: 'free'` creates a Stripe customer via a mocked `fetch` (no network), stores its `cus_` id, returns a key.
2. Free key with both `plan` and `stripe_customer_id` → 400. Neither → 400.
3. Free-plan key creation with Stripe returning 500 → 503, no key row.
4. `POST /api/inboxes` returns 201 with a `ib_` id and an `@webhooks.email` address; the address is lowercase.
5. Free agent: 4th inbox → 403 `inbox_limit_reached`.
6. Inbound to an inbox address: one `inbound_emails` row with `inbox_id` set; one `webhooks` row owned by the inbox agent with `inbox_id` in the payload; one `email.inbound` charge to that agent.
7. Inbound to a disabled inbox falls through to a sender route if one exists, else unrouted.
8. Inbox beats sender route when both match.
9. Free agent over `FREE_INBOUND_PER_DAY` → row recorded as `rate_limited`, no fan-out, no charge.
10. `GET /api/inboxes/:id/messages` returns only the caller's messages; another agent gets 404.
11. `PATCH` and `DELETE` ownership: another agent gets 404.
12. Weekly billing skips free-plan customers, and still runs for paid ones (extends the Spec 001 billing tests).
13. All existing tests still pass. Do not delete or weaken any.

Run `npm run typecheck && npm test`. Zero failures.

## Out of scope

- Sandbox viewer, tags, suppressions, "why didn't it arrive": later specs.
- Attachments (Spec 004), signed webhooks (Spec 003).
- User-chosen inbox names or custom domains.
- Dashboard UI. The quickstart is a docs page; the API is the product in this spec.
- Replies (sending from an inbox address). Sending from an inbox is a later spec, and must be added deliberately because it adds spoofing risk.

## Definition of done

- All acceptance tests above pass, and `npm run typecheck` is clean.
- New vars in `wrangler.jsonc`: `PAID_INBOXES_MAX` (100), `FREE_INBOXES_MAX` (3), `FREE_INBOUND_PER_DAY` (100).
- Email Routing confirmed to send all mail for `webhooks.email` to the `email()` handler (catch-all or rule). If it does not, add the rule and note it in the PR. Do not hardcode addresses.
- No secrets read or added. Do not touch `.env` or Stripe keys.
- Commit message: `feat(inboxes): agent inboxes and free-plan keys`

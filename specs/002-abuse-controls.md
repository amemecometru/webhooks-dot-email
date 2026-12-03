# Spec 002: Abuse controls

Status: ready for implementation
Owner: opencode
Depends on: Spec 001 (merged)

## Context

Four paths can be abused at our cost or on a customer's bill:

1. **Key creation is free and unbounded.** `POST /api/keys/generate` accepts
   any `stripe_customer_id` matching `cus_*`, without checking that the
   customer exists in Stripe or belongs to the caller. Anyone can attach usage
   to someone else's customer, and nothing limits how many keys one client can
   mint.
2. **Inbound fan-out is open.** Anyone who emails a route address triggers a
   webhook to the customer's endpoint at the route owner's expense. A wildcard
   route (`from_email = '*'`) accepts mail from any sender with no cap.
3. **Sending is unlimited per key.** `POST /email/send` and `POST /webhooks/send`
   have no per-agent rate limit, so one leaked key can drain a customer's
   budget or ours in minutes.
4. **Unauthenticated mail is accepted.** Inbound mail is not checked for SPF,
   DKIM, or DMARC results before it is stored, billed, or fanned out.

Decisions (do not re-open):

- Limits are enforced with a D1 counter table, not a new binding. Simple and
  already in the stack.
- Limits fail **closed** for abuse paths (inbound, key creation) and **open**
  for paid sends (a counter read error must not block a customer's paying
  request; log and allow).
- Mail that fails DMARC is **dropped before billing**, not stored as
  routed. It is recorded in `inbound_emails` with `agent_id = 'system'` and
  `status = 'rejected_auth'` so we can audit it.
- Limits are configurable through `wrangler.jsonc` vars, with the defaults
  below.

## Defaults (wrangler vars, new)

| Var | Default | Meaning |
|---|---|---|
| `KEYS_PER_IP_PER_DAY` | `5` | Key creations per client IP per UTC day |
| `SEND_PER_AGENT_PER_MINUTE` | `60` | `email.send` + `webhook.send` per agent per minute |
| `INBOUND_PER_ROUTE_PER_DAY` | `1000` | Routed inbound per route per UTC day |
| `INBOUND_WILDCARD_PER_DAY` | `200` | Routed inbound per wildcard (`*`) route per UTC day |

## Part A: key creation

### Files

- `src/api/meta.ts` (`generateKey`)
- `src/lib/stripe-metering.ts` (add `getCustomer`)
- `src/db/schema.sql` and `src/db/init.ts` (new table)
- `wrangler.jsonc` (vars)
- `src/types.ts` (Env additions)
- `test/run-tests.mjs`

### Changes

1. Add `getCustomer(env, id)` to `stripe-metering.ts`: `GET /v1/customers/{id}`
   via the existing `stripeFetch`. Return `{ exists: true }` for a non-deleted
   customer, `{ exists: false }` on 404, and throw `StripeError` on other
   failures.
2. In `generateKey`, before inserting:
   a. Call `getCustomer`. If `exists: false` or the customer is deleted, return
      `400 { error: 'unknown_customer' }`.
   b. On Stripe failure, return `503 { error: 'billing_unavailable' }`. Do not
      create the key.
3. Per-IP limit. Read `cf-connecting-ip`. Table `rate_limits(bucket TEXT PRIMARY
   KEY, count INTEGER, window_start TEXT)`. Bucket = `keys:<ip>:<utc-day>`.
   Atomic `INSERT ... ON CONFLICT DO UPDATE` increment. Over the limit →
   `429 { error: 'rate_limited' }` with `retry-after` set to seconds until UTC
   midnight.
4. Fail closed: if the rate-limit write fails, return `503`.

### Acceptance

- A `cus_` ID that Stripe reports as not found is rejected with 400 and no key
  is created.
- A Stripe 500 during the customer check returns 503 and no key is created.
- The 6th key request from one IP in a UTC day returns 429.
- The existing "refuses to re-issue a key" and "rejects a non-Stripe customer
  id" tests still pass.

## Part B: sending limits

### Files

- `src/lib/rate-limit.ts` (new, shared helper)
- `src/api/email.ts`, `src/api/webhooks.ts`
- `src/middleware/index.ts` (optional hook point)
- `test/run-tests.mjs`

### Changes

1. `src/lib/rate-limit.ts` exports
   `consumeLimit(db, bucket, limit, windowSeconds) -> { allowed, remaining,
   retryAfter }`. Fixed window per minute: bucket = `send:<agent_id>:<minute>`.
   Expired buckets are cleaned by the Monday cron (delete where
   `window_start < now - 1 day`).
2. Call it at the top of `sendEmailRoute` and `sendWebhook`, after auth and
   before enqueue. Over the limit → `429 { error: 'rate_limited' }` with
   `retry-after`.
3. **Fail open** on counter errors for these paths: log `rate_limit.error` and
   continue. Do not block paid sends on a D1 write error.
4. A rejected request is **not** metered (no `charges` row).

### Acceptance

- 60 sends in one minute from one agent succeed; the 61st returns 429 with no
  new `charges` row.
- A different agent is unaffected.
- A simulated counter-table failure still lets the send through and logs
  `rate_limit.error`.

## Part C: inbound limits and auth

### Files

- `src/api/inbound.ts` (`handleRawMessage`, `storeInbound`)
- `src/lib/queue.ts` (`resolveInboundRoute`)
- `src/db/schema.sql`
- `test/run-tests.mjs`

### Changes

1. **DMARC/SPF gate.** In `handleRawMessage`, read the
   `Authentication-Results` header (postal-mime `headers`). If it contains
   `dmarc=fail` or `spf=fail` **and** `dkim=fail`, drop the message:
   - insert `inbound_emails` with `agent_id = 'system'`,
     `status = 'rejected_auth'`, no fan-out, no charge.
   - Only apply the gate when the header is present. Mail with no
     `Authentication-Results` header is **not** dropped by this gate; it is
     handled by the cap in step 3. (Cloudflare Email Routing adds this header
     for inbound. Verify in a test fixture.)
2. Add `status TEXT NOT NULL DEFAULT 'accepted'` to `inbound_emails` (schema
   and `init.ts`). Values: `accepted`, `rejected_auth`, `unrouted`,
   `rate_limited`.
3. **Per-route cap.** After resolving the route, `consumeLimit` on bucket
   `inbound:<route_from_email>:<utc-day>`. Limit = `INBOUND_WILDCARD_PER_DAY` if
   `from_email = '*'`, else `INBOUND_PER_ROUTE_PER_DAY`. Over the limit: insert
   row with `status = 'rate_limited'`, no fan-out, no charge.
4. Fail closed on counter errors here: insert the row as `rate_limited` and do
   not fan out.
5. An unrouted message is recorded with `status = 'unrouted'` (already charged
   to nobody, per Spec 001).

### Acceptance

- Mail whose `Authentication-Results` shows `dmarc=fail` produces an
  `inbound_emails` row with `status = 'rejected_auth'`, no `webhooks` row, no
  `charges` row.
- Mail with no `Authentication-Results` header is not rejected by the auth
  gate.
- A wildcard route accepts up to 200 messages per UTC day and records the 201st
  as `rate_limited` with no fan-out and no charge.
- A non-wildcard route accepts up to 1000 per day.
- Routed, accepted mail is still charged once to the route owner (Spec 001
  behaviour unchanged).

## Test plan

Add `suite('abuse controls')` to `test/run-tests.mjs`:

1. Key creation: unknown customer → 400; Stripe 500 → 503; 6th key from one IP
   → 429; existing key tests still pass.
2. Sending: 61st send in a minute → 429, no new charge; other agent unaffected;
   counter failure fails open.
3. Inbound: auth failure dropped and recorded; missing header not dropped;
   wildcard cap at 200; non-wildcard cap at 1000; routed-and-accepted still
   charged once.
4. Stripe is mocked through `globalThis.fetch`, as the existing outage test
   does. No network calls.

Run `npm run typecheck && npm test`. All tests must pass. Do not skip or
delete existing tests.

## Out of scope

- Outbound webhook signing and replay: Spec 003.
- Attachments in R2: Spec 004.
- Billing changes: already done in Spec 001.
- Bot or CAPTCHA protection on key creation: revisit if the IP limit proves
  insufficient.

## Definition of done

- All acceptance criteria met.
- `npm run typecheck` and `npm test` pass with zero failures.
- New vars added to `wrangler.jsonc` with the defaults above.
- No secrets read or added. Do not touch `.env` or Stripe keys.
- Commit message (if committing):
  `feat(abuse): verify stripe customers, rate-limit keys and sends, gate inbound auth`

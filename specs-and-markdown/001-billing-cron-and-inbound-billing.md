# Spec 001: Fix weekly billing cron and bill inbound email

Status: ready for implementation
Owner: opencode
Ships together: yes (both are billing correctness fixes)

## Context

Two billing bugs block any paid launch:

1. **Weekly billing never runs in production.** `wrangler.jsonc` schedules
   `"0 0 * * 1"` (Monday 00:00 UTC). `src/index.ts` only runs billing when
   `controller.cron === WEEKLY_BILLING_CRON`, and that constant is
   `'0 0 0 * * 0'` (Sunday, six-field form). Every other tick falls through to
   the queue drain, so billing is silently skipped. The test suite hides this
   because it calls `runCron('0 0 0 * * 0')` with the code's own string.
2. **Inbound email is never charged.** `storeInbound` books the
   `email.inbound` charge to `SYSTEM_AGENT_ID` (`'system'`). `weeklyBilling`
   excludes `'system'`, so no one pays. The fan-out webhook is enqueued with
   `agentId: 'system'` and no charge at all. `PUBLIC_PRICING` advertises
   $0.0005 per inbound email, so this is a direct revenue leak.

Decisions (already made, do not re-open):

- Billing runs **Monday 00:00 UTC**, matching `wrangler.jsonc`. Update the
  comments that say Sunday.
- The **route owner pays** for inbound. The agent whose `inbound_routes` row
  matched is charged `email.inbound` for each routed message.
- Unrouted inbound (no matching route) is **stored for audit but not charged
  and not fanned out**, as today. It stays under `system`.
- An inbound message costs **one** `email.inbound` charge. The fan-out webhook
  to the route owner does **not** also add a `webhook.send` charge. Document
  this in `src/config/pricing.ts`.

## Part A: cron constant

### Files

- `src/index.ts`
- `src/lib/billing.ts` (comments only)
- `src/db/schema.sql` (comment only, if it mentions Sunday)
- `test/run-tests.mjs`

### Changes

1. Define the cron in one place and make it the only source:
   - Create `src/config/schedules.ts` exporting
     `WEEKLY_BILLING_CRON = '0 0 * * 1'` and `DRAIN_CRON = '* * * * *'`.
   - `src/index.ts` imports `WEEKLY_BILLING_CRON` from there. Remove the local
     `export const WEEKLY_BILLING_CRON = '0 0 0 * * 0'`.
   - `scheduled()` branches on `controller.cron === WEEKLY_BILLING_CRON`, else
     runs the drain. Keep the drain as the default branch.
2. `weekWindow()` in `src/db/queries.ts`: keep the rolling 7-day window ending
   at `now` (the scheduled time). Fix the comment: it is not "Monday-anchored".
   Because the cron fires at Monday 00:00 UTC, the window is exactly the prior
   calendar week.
3. Fix the `billing.ts` header comment to say Monday.

### Acceptance

- A cron tick with `controller.cron === '0 0 * * 1'` runs `weeklyBilling`, not
  the drain.
- A test reads `wrangler.jsonc`, parses the `triggers.crons` array (strip
  comments and trailing commas first, same approach as
  `scripts/check-secrets.mjs`), and asserts:
  - `WEEKLY_BILLING_CRON` is in that array.
  - Every cron in that array is handled by `scheduled()`.
- The billing tests call `runCron(WEEKLY_BILLING_CRON)` imported from
  `src/config/schedules.ts`, not a hardcoded string.
- The currently failing test "a Stripe outage leaves charges pending" passes.
  If it still fails after the cron change, debug the real cause before
  changing the assertion. Likely suspects: the charge `created_at` falling
  outside `[start, end)` when `scheduledTime` is `new Date()`, or no pending
  rows being selected. Do not weaken the assertion to make it pass.

## Part B: bill inbound to the route owner

### Files

- `src/api/inbound.ts`
- `src/lib/queue.ts` (`fanOutInbound`)
- `src/lib/charge-logger.ts` (no signature change expected)
- `src/config/pricing.ts` (comment)
- `src/db/schema.sql` (comment on `inbound_emails.agent_id`)
- `test/run-tests.mjs`

### Changes

1. `fanOutInbound` returns `{ eventId, agentId }` instead of `eventId`. The
   route query must select `agent_id` as well as `callback_webhook`. The
   `ORDER BY (from_email = '*') ASC` tie-break stays as is.
2. `storeInbound` flow:
   a. Resolve the route first (call a new `resolveInboundRoute(db, from)`
      returning `{ agent_id, callback_webhook } | null`). Move the lookup out of
      `fanOutInbound` so it runs once.
   b. Insert the `inbound_emails` row. `agent_id` = route owner if matched,
      else `'system'`.
   c. If matched: `logChargeAsync(env, route.agent_id, 'email.inbound',
      inboundId)`. If unmatched: do not charge.
   d. If matched: enqueue the webhook with `agentId: route.agent_id` (not
      `'system'`) so delivery receipts and `/webhooks/:eventId` authorise
      correctly for the owner. Do **not** call `logChargeAsync` for
      `webhook.send` here.
   e. Update `forwarded_event_id` and `forwarded_to_webhook` as today.
3. `handleRawMessage` and `inboundRoute` (`POST /email/inbound`) both go
   through `storeInbound`, so both get the new behaviour. No separate code
   path.
4. `GET /webhooks/:eventId` currently allows `row.agent_id === 'system'`. After
   this change, owners read their own inbound webhooks, so the `'system'`
   exception can stay for unrouted audit rows but should not be needed for
   routed ones. Leave it in place and add a test.
5. Update the `SYSTEM_AGENT_ID` comment in `charge-logger.ts` to say inbound is
   charged to the route owner, and `system` only holds unrouted mail.
6. Update `src/config/pricing.ts` header comment: "Inbound: one charge per
   routed message, to the route owner. Fan-out webhook is not separately
   charged."

### Acceptance

- Routed inbound (exact sender match) creates one `charges` row with
  `agent_id` = route owner, `endpoint = 'email.inbound'`, `amount_usd = 0.0005`,
  `ref_id = inbound_id`.
- Routed inbound (wildcard `*` route) behaves the same.
- Unrouted inbound creates an `inbound_emails` row with `agent_id = 'system'`
  and **no** `charges` row.
- Routed inbound enqueues exactly one `webhooks` row with `agent_id` = route
  owner, and **no** `charges` row with `endpoint = 'webhook.send'` for that
  event.
- `weeklyBilling` includes routed inbound in the owner's meter summary
  (`email_inbound` count), and excludes `system`.
- `GET /webhooks/:eventId` returns 200 for the route owner's inbound webhook
  and 403 for any other agent.
- `POST /email/inbound` with a routed sender returns `forwarded_event_id` and
  the owner is charged once, not twice.

## Test plan

Add to `test/run-tests.mjs` (new `suite('inbound billing')` and extend
`suite('charges + billing')`):

1. Constant-vs-wrangler assertion (Part A acceptance).
2. Cron routing: `scheduled()` with `'0 0 * * 1'` runs billing, with
   `'* * * * *'` runs the drain.
3. Inbound routed to agent X: one charge to X, one webhook owned by X, no
   `webhook.send` charge.
4. Inbound unrouted: no charge, stored under `system`.
5. Weekly billing after a routed inbound: Stripe meter call uses
   `email_inbound` for X with count 1.
6. Stripe outage test still passes and leaves inbound charges `pending`.

Run `npm run typecheck && npm test`. All tests must pass. Do not skip or
delete any existing test.

## Out of scope

- Abuse controls on inbound (sender allowlists, rate limits): Spec 002.
- Outbound webhook signing: Spec 003.
- Key-creation Stripe customer check and rate limit: Spec 002.
- Attachments in R2: Spec 004.

## Definition of done

- All acceptance criteria met.
- `npm run typecheck` and `npm test` pass with zero failures.
- No changes to `wrangler.jsonc` triggers (the code moves to match them, not
  the reverse).
- No secrets added or read. Do not touch `.env` or Stripe keys.
- Commit message format (if committing):
  `fix(billing): align weekly cron and bill inbound to route owner`

# Spec 014: Inbox custom domains

Status: draft, architecture not yet settled (see "The architecture question").
Owner: opencode
Depends on: Spec 010 (inboxes), Spec 011 (plan and viewer), Spec 013 (allowlist, threading).
Related: Spec 002 (abuse controls), Spec 003 (signed webhooks, not required here).

## Goal

An inbox owner can receive mail at `<inbox>@<their-domain>` instead of only
`@webhooks.email`. Two shapes exist and they are not equally hard:

1. **Sell subdomains of `webhooks.email`** (`acme.webhooks.email`). We own the
   zone and the account. No customer DNS work. This is the product to launch
   first.
2. **Bring your own domain** (`inbox.customer.com`). The customer has to point
   DNS at us and, if replies are enabled, onboard the domain for sending. This
   is the same code plus a provisioning flow, but it is where the support load
   lives.

## The architecture question

Three things are being decided, and only the first two are real choices.

### 1. How mail reaches the Worker

There is no "route through the apex" option for inbound mail. Mail is delivered
to the **MX host of the domain in the address**. `cf-email.txt` already shows
this: `mcp.webhooks.email` has its own MX records (`route1/2/3.mx.cloudflare.net`)
and its own Email Routing configuration, separate from the apex.

So the shape is:

```
mail to ib_abc@acme.webhooks.email
  → MX: acme.webhooks.email → routeN.mx.cloudflare.net     (per subdomain)
  → Email Routing for the acme.webhooks.email zone         (per subdomain)
  → catch-all rule: Send to Worker → senders                (one rule per subdomain)
  → email() handler → normalise `to` → D1 lookup on full address
  → inbox match → store + fan out + charge
```

One catch-all per subdomain, each pointing at the same `senders` Worker. That
is not "pointing everything at the apex"; it is one rule per subdomain, all
delivering to one Worker. The Worker then does one indexed D1 lookup on the full
address (`inboxes.address UNIQUE`), which is the same cost at 1 subdomain or
10,000. The inbound path is stateless per message, so it scales the way any
Worker request scales. The thing that does not scale is doing this by hand:
provisioning must be automated through the Cloudflare API (see "Provisioning").

### 2. Where the list of domains lives

**Not in `wrangler.jsonc` vars.** A var is deployment config: every new customer
domain would need a code review and a redeploy, and the Worker could not answer
"is this domain mine?" for a domain that was added five minutes ago. Vars are
for **defaults and limits** (`CUSTOM_DOMAIN_INBOX_MAX`, `INBOUND_PER_DOMAIN_PER_DAY`).
The domain list and per-domain overrides belong in D1, next to `inboxes`,
because D1 is already the record of truth for everything else.

### 3. Sending and replies

Inbound-only inboxes need nothing beyond routing. **Replying** from an inbox on
a custom domain needs the domain onboarded for sending with its own DKIM
(`cf2024-1._domainkey` in `cf-email.txt` is per-domain), which is a separate
Cloudflare Email Sending step. Until that is done, an inbox on a custom domain
can receive and cannot reply. Gate that explicitly instead of failing at send
time.

## Proposed decisions

- A domain is a row in D1, owned by one agent. An inbox may only be created on a
  domain its agent owns, or on `webhooks.email`.
- Subdomain-of-`webhooks.email` domains are provisioned by us (zone + routing +
  catch-all). Customer domains are provisioned by the customer following a
  checklist we generate, then verified by us before activation.
- Default domain for every account stays `webhooks.email`. Nothing changes for
  existing inboxes.
- No wildcard mailboxes across domains. Each inbox is one full address.
- Free plan: no custom domains. Paid plan only, per Spec 011 plan rules.
- Reply on a custom domain is off until `sending_verified_at` is set.

## Data model

Add to `src/db/schema.sql` and `src/db/init.ts` (same `PRAGMA table_info`
migration approach as Spec 012):

```sql
CREATE TABLE IF NOT EXISTS domains (
  domain_id        TEXT PRIMARY KEY,           -- dm_<20 base32>
  agent_id         TEXT NOT NULL,
  hostname         TEXT UNIQUE NOT NULL,       -- acme.webhooks.email, lowercase
  kind             TEXT NOT NULL,             -- managed | customer
  inbound_status   TEXT NOT NULL DEFAULT 'pending',  -- pending | active | disabled
  sending_status   TEXT NOT NULL DEFAULT 'none',     -- none | pending | active
  sending_verified_at TEXT,
  dkim_selector    TEXT,
  inbox_max        INTEGER,                   -- NULL = use CUSTOM_DOMAIN_INBOX_MAX
  created_at       TEXT NOT NULL,
  FOREIGN KEY(agent_id) REFERENCES api_keys(agent_id)
);
CREATE INDEX IF NOT EXISTS idx_domains_agent ON domains(agent_id);

ALTER TABLE inboxes ADD COLUMN domain TEXT NOT NULL DEFAULT 'webhooks.email';
```

`inboxes.address` stays the single source of truth for routing; `domain` is
there so listing and limits do not have to parse the address.

## Address generation

Three places hardcode the apex today and must move to one helper
(`inboxAddress(inboxId, domain)` in `src/config/domains.ts`):

- `src/api/inboxes.ts:58` — `${inboxId}@webhooks.email`
- `src/mcp/tools.ts:106` — the same string
- `src/lib/email-service.ts:51`, `src/api/inbound.ts:112`,
  `src/api/inboxes.ts:394` — fallback `Message-ID`s. Use the inbox's domain, or
  `env.OUTBOUND_EMAIL`'s domain when there is no inbox.

## Provisioning

### Managed subdomain (`acme.webhooks.email`)

Automated, one function, idempotent:

1. Create the subdomain zone (or record) in the account.
2. Enable Email Routing on it.
3. Create the catch-all rule → Worker `senders`.
4. Insert the `domains` row with `inbound_status = 'active'`.

Do it behind an admin-only endpoint or a script; never from the public API
with a customer key.

### Customer domain (`inbox.customer.com`)

1. Customer delegates the subdomain to us by NS (or moves the zone), or we
   accept the domain in our account per the Cloudflare subdomain setup.
2. Customer sets MX to the `routeN.mx.cloudflare.net` values we return.
3. We enable Email Routing and the catch-all for the zone.
4. We verify MX resolves before setting `inbound_status = 'active'`.
5. Optional: sending onboarding and DKIM, then `sending_status = 'active'`.

Return the exact DNS records to create in the API response. Do not ask the
customer to guess.

## Endpoints

All authenticated unless noted.

### POST /api/domains

Body (strict): `{ "hostname": "acme.webhooks.email" }` or
`{ "hostname": "inbox.customer.com" }`.

- Paid plan only, else `403 plan_required`.
- `webhooks.email` itself cannot be added (already the default).
- Duplicate hostname owned by someone else → `409 domain_taken`.
- Managed subdomains of `webhooks.email`: provision immediately, return
  `inbound_status: "active"`.
- Customer domains: return `201` with `inbound_status: "pending"` and a `dns`
  object with the records to create.

```json
{
  "domain_id": "dm_...",
  "hostname": "inbox.customer.com",
  "kind": "customer",
  "inbound_status": "pending",
  "dns": {
    "mx": [{ "host": "route1.mx.cloudflare.net", "priority": 20 }, "..."],
    "txt": [{ "host": "inbox.customer.com", "value": "v=spf1 include:_spf.mx.cloudflare.net ~all" }]
  }
}
```

### GET /api/domains

The caller's domains, newest first, `{ "domains": [...] }`.

### GET /api/domains/:domainId

Ownership check: another agent's domain → `404`.

### POST /api/domains/:domainId/verify

Re-check DNS (MX and, if sending, DKIM). Sets `inbound_status` or
`sending_status` when the records are correct. Returns the same shape as
`GET`. Rate-limit it (`verify` bucket, e.g. 10/hour per domain) so it cannot be
used as a DNS lookup amplifier.

### DELETE /api/domains/:domainId

Sets `inbound_status = 'disabled'`. Inboxes on it stop receiving (mail falls
through to sender routes, then unrouted, as with a disabled inbox). Does not
delete rows.

### Changes to inbox endpoints

- `POST /api/inboxes` accepts optional `domain` (default `webhooks.email`).
  The domain must belong to the caller and be `inbound_status = 'active'`,
  else `404` (do not confirm someone else's domain).
- Enforce `inbox_max` (per domain) and `PAID_INBOXES_MAX` (per agent).
- `GET /api/inboxes` includes `domain` on each inbox.

## Inbound path changes

In `storeInbound` / `handleRawMessage`, after normalising `to`:

1. Look up the inbox by full address as today. No change: the address already
   contains the domain.
2. Apply the cap bucket `inbound-domain:<hostname>:<utc-day>` with
   `INBOUND_PER_DOMAIN_PER_DAY`, in addition to the existing per-address and
   per-owner caps.
3. Keep the existing `rejected_auth` path. Custom domains increase spoofing
   pressure, so a message whose SPF/DKIM/DMARC result is a failure must never be
   charged or fanned out.

Nothing else changes. Routing is address-based, so multiple domains need no
new branch.

## Limits, abuse, rate limits

New vars in `wrangler.jsonc` (defaults):

```
"CUSTOM_DOMAIN_INBOX_MAX": "1000",     // per domain when domains.inbox_max is NULL
"INBOUND_PER_DOMAIN_PER_DAY": "5000",
"DOMAIN_VERIFY_PER_HOUR": "10",
"DOMAINS_MAX_PER_AGENT": "5"
```

Watch for:

- **Domain squatting** on `webhooks.email` subdomains: reserve common names,
  require the agent to own the name they ask for, and cap at
  `DOMAINS_MAX_PER_AGENT`.
- **Inbound floods** on a paid domain: the per-domain bucket above, plus the
  existing per-address and per-owner caps.
- **Spoofed mail**: rely on the existing auth-result rejection, and keep
  `content_trust: "external"` on everything.
- **Reply abuse**: Spec 013's thread-only replies already apply; a custom
  domain does not loosen them.

## Pricing (comps first)

Metered per-call pricing is already defined in `src/config/pricing.ts`. Custom
domains are a new line item. Published comps, checked December 2026:

| Provider | Sending $/1k | Domains included | Extra domain cost |
|---|---|---|---|
| Resend | $0.40 (Pro 50k), $0.90 overage | 10 (Pro), 1,000 (Scale) | 100 more for $20/mo |
| SendGrid | $0.35–0.40 (Essentials) | n/a | n/a |
| Postmark | $1.80 (Basic) | 5 (Basic), 10 (Pro) | Unlimited on Platform |
| Mailgun | $1.10–1.80 | 1 (Basic), 1,000 (Scale) | n/a |
| Amazon SES | ~$0.10 | n/a | n/a |
| **webhooks.email today** | **$10.00** (`email.send` $0.01) | 0 | not sold |

Observations, not decisions:

- At $10/1k we are ~10x Postmark's overage and ~25x Resend. That may be right for
  agent-native inboxes (the buyer is an agent spending per action, not a team
  buying a bulk plan), but it is a premium position and should be deliberate.
- Inbound (`$0.50/1k`) has few direct comps; routing services are usually
  bundled, so it is the least comparable line.
- Domains are near-free to serve on Cloudflare Email Routing (no per-mail fee
  from the routing product). Any price is mostly margin. Comps suggest a
  per-domain subscription in the $2–$20/mo range is defensible; Resend's
  effective $0.20/domain comes bundled with a $90 plan.
- Stripe already meters per-call charges weekly (`src/lib/billing.ts`). A
  per-domain subscription is a different object (a recurring price), so decide
  whether domains are (a) a subscription, (b) metered like everything else, or
  (c) included in a plan tier.

## Test plan

Add `suite('inbox custom domains')` to `test/run-tests.mjs`:

1. Inbox on `acme.webhooks.email` gets an address ending `@acme.webhooks.email`.
2. Inbound to that address matches the inbox by full address (no domain branch).
3. Inbound to `ib_x@webhooks.email` still works (regression).
4. Free plan: `POST /api/domains` → 403 `plan_required`.
5. Another agent's domain on inbox creation → 404.
6. Pending customer domain cannot host an inbox until `inbound_status = 'active'`.
7. Per-domain inbound cap: message over the bucket → `rate_limited`, no fan-out,
   no charge.
8. `rejected_auth` on a custom domain → stored, no charge, no fan-out.
9. `POST /api/domains/:id/verify` on a domain with wrong MX leaves it `pending`.
10. Another agent's domain on GET/PATCH/DELETE/verify → 404.
11. Domain delete: inbox on it stops receiving and falls through to sender route.
12. `inbox_max` per domain is enforced before `PAID_INBOXES_MAX`.
13. Reply on a domain with `sending_status != 'active'` → 403 `sending_not_enabled`.
14. All existing tests still pass. Do not delete or weaken any.

Run `npm run typecheck && npm test`. Zero failures.

## Out of scope

- Customer-owned domains that are not delegated to Cloudflare.
- Sending from a custom domain before its DKIM is onboarded.
- Wildcard inboxes, user-chosen local parts, catch-all-to-one-agent.
- A dashboard for domain management (API + docs first).
- x402 or any second payment rail (Stripe stays the rail).

## Risks

- **Email Routing is per-zone.** A subdomain that is not a zone in our account
  cannot be routed, no matter what MX the customer sets.
- **Sending is the long pole.** Inbound is easy; replies from a custom domain
  need Cloudflare Email Sending onboarding per domain.
- **Support load is in customer DNS**, not in the Worker. The verify endpoint
  and a precise DNS response are the main defence.
- **Domain squatting** on subdomains of `webhooks.email` if provisioning is not
  gated.

## Definition of done

- `inboxes.domain` exists and no code hardcodes `@webhooks.email` for address
  generation.
- `domains` table, endpoints, and per-domain limits implemented.
- A managed subdomain can receive mail end to end, and a customer domain can be
  verified and receive mail.
- Pricing decision recorded in `src/config/pricing.ts` (subscription, metered,
  or plan-included).
- All acceptance tests pass and `npm run typecheck` is clean.
- No secrets read or added.
- Commit message: `feat(domains): inbox custom domains`

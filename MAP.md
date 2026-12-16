# MAP.md - the known working path

One page of ground truth for everyone working on webhooks.email (human, opencode,
Cloudflare assistant, Copilot). Every member sees a different slice: local files,
the Cloudflare dashboard, or GitHub. This file is the shared slice.

Rules:
- Record **names and ids only**. Never a secret value, key, token or password.
- Update "Last verified" when you check something, and the entry itself when you
  change it. If you cannot verify it, mark it `UNVERIFIED` instead of guessing.
- If this file disagrees with reality, reality wins: fix the file.

Last full verification: **2026-12-16**

---

## 1. Repositories

| What | Where | State |
|---|---|---|
| API Worker (`senders`) | local `/home/book/webhooks-dot-email` | origin `github.com/amemecometru/webhooks-dot-email` |
| Public site Worker | local `/home/book/webhooks-email-site/webhooks-email-site` | serves `/`, `/docs`, `/llms.txt`, `/sitemap.xml`, `/robots.txt` |

Known drift (2026-12-16): local `main` is **20+ commits ahead of `origin/main`**
and has uncommitted changes. GitHub therefore shows older code than what is
deployed. Copilot reviews of the GitHub repo will be stale until it is pushed.

## 2. Cloudflare account and zone

| Item | Id |
|---|---|
| Account `master` | `8a460817bc554362e040644c8e003fb9` |
| Zone `webhooks.email` | `1d6f74b332c6088b05d308f5e2517c99` |

API access: `CLOUDFLARE_API_TOKEN` (Worker secret on `senders`; also the token
used by the CLI). Local copy for CLI work: `~/.env.master` (chmod 600).
Usage: `set -a; . ~/.env.master; set +a`.

## 3. Workers and routes

Worker `senders` (API, email, billing):

| Pattern | Type |
|---|---|
| `*.webhooks.email` | zone route |
| `webhooks.email` | custom domain |
| `mcp.webhooks.email` | custom domain |
| `api.webhooks.email` | custom domain |

Worker `webhooks-email-site` (public pages, exact-path routes):

| Pattern |
|---|
| `webhooks.email/` |
| `webhooks.email/docs` |
| `webhooks.email/llms.txt` |
| `webhooks.email/sitemap.xml` |
| `webhooks.email/robots.txt` |

Exact-path routes win over the `senders` custom domain for those paths; all
other paths (notably `/api/*`, `/webhooks/*`, `/mcp/*`) still reach `senders`.

## 4. Bindings on `senders`

| Binding | Resource | Id |
|---|---|---|
| `DB` | D1 `webhooks-email-db` | `03cddfda-aac2-4c7e-bfdf-d0b78a98ab30` |
| `AUTH_CACHE` | KV `WEBHOOKS_KV` | `5b35c96a0bdd418685bfb6ce68884acd` |
| `EMAIL` | Email Sending binding | - |
| `AI` | Workers AI | - |
| `DELIVERY_QUEUE` | Queue `webhook-delivery` (producer) | `24f7084b514642f19e71181057e038be` |
| DLQ | Queue `webhook-delivery-dlq` | `8a389a4226ec487a8f74fd38517eca61` |

Queue consumer: `senders`, max batch 25, max retries 5, retry delay 60s,
max concurrency 10, dead letter queue above.

Crons on `senders`:

| Cron | Job |
|---|---|
| `*/15 * * * *` | safety-net D1 drain (queue is the primary path) |
| `0 0 * * 1` | weekly Stripe billing (Monday 00:00 UTC) |

## 5. Secrets (names only)

On `senders` (verified 2026-12-16):

- `CLOUDFLARE_API_TOKEN` - zone DNS + Email Routing + Workers edit
- `SANDBOX_SIGNING_SECRET` - HMAC for 24h sandbox links
- `STRIPE_SECRET_KEY` - live secret key (rotated Dec 2026)
- `STRIPE_SECRET` - **old, expiring key. Should be deleted.**
- `STRIPE_WEBHOOK_SECRET` - Stripe signing secret (`whsec_...`)
- `STRIPE_METER_EMAIL_SEND`, `STRIPE_METER_WEBHOOK_SEND`, `STRIPE_METER_EMAIL_INBOUND`

Never in the Worker: buyer/customer private keys, wallet seeds.

Leaked-in-docs: a `whsec_...` value appears in
`webhooksCONFIGURATION.md` and `oencodeRESTapi.md` (gitignored, but on disk).
Rotate if that value is still live, then scrub the files.

## 6. Email

| Item | State |
|---|---|
| Email Routing, `webhooks.email` | enabled, catch-all rule -> Worker `senders` |
| Literal rules | `noreply@webhooks.email`, `noreply@mcp.webhooks.email` -> `senders` |
| Subdomain mail (`x.webhooks.email`) | needs MX + routing enabled per subdomain; **catch-all only exists on the apex**, so each address gets a literal rule |
| Managed subdomain provisioning | `src/lib/cf-domains.ts`, API `POST /api/domains` |
| Outbound | `noreply@webhooks.email` via the `EMAIL` binding |
| DKIM | `cf2024-1._domainkey.webhooks.email` (per domain; a new domain needs its own onboarding before it can send) |

## 7. Stripe

| Item | State |
|---|---|
| Meters | `email_send`, `webhook_send`, `email_inbound` |
| Billing | weekly cron aggregates pending charges and posts meter event summaries |
| Webhook endpoint | `POST /stripe/webhook` (signature verified, 300s replay window) |
| Unit prices | `src/config/pricing.ts` (currently $0.01 / $0.001 / $0.0005) |
| Plan | no subscription product yet; `api_keys.plan` is `free`/`paid` only |

`$0.01` for `email.send` came from a Stripe minimum-charge constraint, not from
the value of the service. Meter billing aggregates, so the price can be changed.

## 8. Deploy

```bash
set -a; . ~/.env.master; set +a
cd /home/book/webhooks-dot-email && npm run typecheck && npm test && npx wrangler deploy
cd /home/book/webhooks-email-site/webhooks-email-site && npx wrangler deploy
```

## 9. How to verify (read-only)

```bash
npx wrangler whoami
npx wrangler secret list
curl -s https://api.cloudflare.com/client/v4/zones/$CF_ZONE_ID/workers/routes -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
curl -s https://api.cloudflare.com/client/v4/zones/$CF_ZONE_ID/email/routing/rules -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
npx wrangler d1 execute webhooks-email-db --remote --command "SELECT name FROM sqlite_master WHERE type='table'"
git status --short && git log --oneline origin/main..HEAD
```

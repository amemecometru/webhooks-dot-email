CONFIRM THESE 3 ITEMS:
[ Email Routing Configuration ]
Go to CF Dashboard → webhooks.email → Email → Email Routing.

Quick checklist: Code.
No.1 
☐ Email Routing enabled for webhooks.email
☐ Routing rule created: catch-all (@webhooks.email) → Worker (POST /email/inbound)
☐ Domain verified (TXT record added and confirmed)
☐ MX records auto-configured by Cloudflare
✅ Email Routing is configured and verified
2. Stripe Webhook Secret
Go to Stripe Dashboard → Developers → Webhooks.

Create webhook:

Code
Endpoint URL: https://webhooks.email/stripe/webhook
Events: invoice.created, invoice.paid, charge.failed
Once created, copy the signing secret (format: whsec_test_... or whsec_live_...).

Reply with:

✅ Stripe webhook signing secret (paste the value)
3. Outbound Email Address
Which should emails originate from?

Code
A: noreply@webhooks.email
B: mail@webhooks.email
C: support@webhooks.email
D: other (specify)
Reply with your choice.

THEN I HAND OFF TO CLAUDE
Once you provide 3 confirmations, a detailed brief for Claude/OpenCode that scaffolds:

✅ wrangler.jsonc (with D1 binding, EMAIL, AI, LOADER, Stripe secret)
✅ src/index.ts (Hono app, routing, middleware)
✅ src/api/webhooks.ts (POST /webhooks/send)
✅ src/api/email.ts (POST /email/send + GET /api/charges/summary)
✅ src/api/inbound.ts (POST /email/inbound from Email Routing)
✅ src/db/schema.sql (complete D1 schema)
✅ src/lib/auth.ts (API key validation)
✅ src/lib/stripe.ts (metering integration)
✅ src/lib/email-service.ts (Cloudflare Email wrapper)
✅ src/middleware/charge-logger.ts (auto-charge logging)
✅ .env.example (all secrets)
✅ package.json (all deps)

Claude will push this to your artifact repo, and you'll have a production-ready 
REST API ready to deploy.
```

SPF rule.
[ "v=spf1 include:_spf.mx.cloudflare.net ~all" ]
```

Cloudflare_NameServers:
NS:  clarissa.ns.cloudflare.com
NS:  gerald.ns.cloudflare.com
```


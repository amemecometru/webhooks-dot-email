[ Quick Start ]
```bash
npm install
npm run typecheck
npm test                 # 57 tests, no network needed
npm run db:apply        # create schema in remote D1
npm run db:seed         # generate a test API key
npm run deploy          # deploy to Cloudflare
```

[ PRICING: ]
All pricing is defined in src/config/pricing.ts. Nothing else hardcodes a price; GET /pricing and charge logs both read from it.

Endpoint	Unit Cost	Metering
email.send	$0.01	Per email sent
webhook.send	$0.001	Per webhook queued
email.inbound	$0.0005	Per inbound email received
Charges are logged immediately to D1 on every request, then aggregated weekly and sent to Stripe.
```

[ CORE ENDPOINTS ]
POST /webhooks/send — $0.001
Queue a webhook to be delivered asynchronously with retry logic.
        curl https://webhooks.email/webhooks/send \
     -H "Authorization: Bearer $API_KEY" \
     -H 'Content-Type: application/json' \
     -d '{
       "to_webhook_url": "https://agent.example.com/callback",
       "event_type": "order.completed",
       "payload": { "order_id": 12345, "total": 99.99 }
     }'
```
[ RESPONSE (202 Accepted) ]
{
  "event_id": "evt_abc123",
  "status": "queued",
  "charge": { "amount_usd": 0.001, "description": "webhook.send" },
  "status_url": "https://webhooks.email/webhooks/evt_abc123"
}
Delivery happens asynchronously. Poll status_url or pass callback_webhook to receive webhook.delivered / webhook.failed events (Retries Max:5 attemps).

[ POST /email/send — $0.01 ]
Send an email with optional callback tracking.
        curl https://webhooks.email/email/send \
          -H "Authorization: Bearer $API_KEY" \
          -H 'Content-Type: application/json' \
          -d '{
            "to": "user@example.com",
            "subject": "Hello",
            "body": "Your message here",
            "html": "<p>Optional HTML version</p>",
            "reply_to": "support@example.com",
            "callback_webhook": "https://agent.example.com/email-status"
          }'
[ RESPONSE (202 Accepted): ]
{
  "message_id": "msg_xyz789",
  "status": "queued",
  "charge": { "amount_usd": 0.01, "description": "email.send" },
  "status_url": "https://webhooks.email/email/status/msg_xyz789"
}
Optional fields: html, reply_to, from, callback_webhook. If callback_webhook is provided, you'll receive delivery/bounce notifications.

[ POST /email/inbound — $0.0005 ]
Programmatic inbound email path (also receives mail via Cloudflare Email Routing).

bash
curl https://webhooks.email/email/inbound \
  -H 'Content-Type: application/json' \
  -d '{
    "from": "lead@example.com",
    "subject": "Interested",
    "text": "Tell me more about your service"
  }'
[ Response (200 OK): ]

JSON
{
  "inbound_id": "inb_abc123",
  "status": "stored",
  "charge": { "amount_usd": 0.0005, "description": "email.inbound" }
}
Inbound emails are stored and can be routed to a webhook via POST /api/inbound/routes:

bash
curl https://webhooks.email/api/inbound/routes \
  -H "Authorization: Bearer $API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "from": "vip@corp.com",
    "callback_webhook": "https://agent.example.com/inbound"
  }'
[ Use from: "*" to catch all senders. ]

GET /api/charges/summary — Requires Auth
Get billing summary for the current period.

bash
curl https://webhooks.email/api/charges/summary?period=week \
  -H "Authorization: Bearer $API_KEY"
[ Response: ]

JSON
{
  "agent_id": "my-agent-v3",
  "period": "week",
  "window": {
    "start": "2026-09-27T00:00:00Z",
    "end": "2026-10-04T00:00:00Z"
  },
  "charges": [
    { "endpoint": "email.send", "count": 1250, "unit_cost": 0.01, "total": 12.50 },
    { "endpoint": "webhook.send", "count": 5000, "unit_cost": 0.001, "total": 5.00 }
  ],
  "period_total_usd": 17.50,
  "next_billing_date": "2026-10-05T00:00:00Z",
  "stripe_customer_id": "cus_abc123"
}
Periods: day, week, month, all.

[ Public Endpoints (No Auth Required) ]
GET / — API info
GET /status — Uptime, response time, active agents, daily volume
GET /pricing — Current pricing table
GET /leaderboard — Top agents by volume (opt-in)
POST /stripe/webhook — Stripe webhook receiver (signature verified)
POST /api/keys/generate — Generate a new API key
```

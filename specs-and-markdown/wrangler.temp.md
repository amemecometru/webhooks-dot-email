---
name:"wrangler.temp"
description:This is a new version of wrangler.jsonc that trims the fat on "head_sampling_rate": 0.1, updates the "routes" to match whats in the dash, adds a Queue & Consumer, etc.
wrangler deploy has not been ran yet - READ this file, and decide if we're going mv ahead w/ it.
---

Wrangler.jsonc:
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "senders",
  "main": "src/index.ts",
  "compatibility_date": "2026-09-27",
  "compatibility_flags": ["nodejs_compat"],

  // 1. Cut observability volume ~90%
  "observability": {
    "enabled": true,
    "head_sampling_rate": 0.1,
    "traces": { "enabled": true }
  },

  // 2. Close the duplicate public entry points
  "workers_dev": false,
  "preview_urls": false,

  "routes": [
    { "pattern": "*.webhooks.email", "zone_name": "webhooks.email" },
    { "pattern": "webhooks.email", "custom_domain": true },
    { "pattern": "mcp.webhooks.email", "custom_domain": true },
    { "pattern": "api.webhooks.email", "custom_domain": true }
  ],

  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "webhooks-email-db",
      "database_id": "03cddfda-aac2-4c7e-bfdf-d0b78a98ab30"
    }
  ],

  // 3. KV for the auth cache — you already have this namespace, it's just unbound
  "kv_namespaces": [
    { "binding": "AUTH_CACHE", "id": "5b35c96a0bdd418685bfb6ce68884acd" }
  ],

  "send_email": [{ "name": "EMAIL" }],
  "ai": { "binding": "AI" },

  // 4. Queues replaces the polling cron
  "queues": {
    "producers": [
      { "binding": "DELIVERY_QUEUE", "queue": "webhook-delivery" }
    ],
    "consumers": [
      {
        "queue": "webhook-delivery",
        "max_batch_size": 25,
        "max_batch_timeout": 5,
        "max_retries": 5,
        "retry_delay": 60,
        "max_concurrency": 10,
        "dead_letter_queue": "webhook-delivery-dlq"
      }
    ]
  },

  "triggers": {
    "crons": ["*/15 * * * *", "0 0 * * 1"]
  },

  "vars": { /* unchanged */ }
}
---

**The consumer is the `senders` Worker itself** — the same script that produces the messages. A "consumer" isn't a separate service; it's a `queue()` handler exported from your Worker. Cloudflare invokes that handler with a batch of messages, and the config block just tells it which queue to attach to.

And here's the line that makes this worth doing, from the [Queues docs](https://developers.cloudflare.com/queues/configuration/batching-retries/): *"When a queue is empty, a push-based (Worker) consumer's `queue` handler will not be invoked until there are messages to deliver. A queue does not attempt to push empty batches to a consumer and thus does not invoke unnecessary reads."*

That's the whole argument. Your every-minute cron fires 43,200 times a month whether or not there's work. A queue fires **zero** times when idle. Same reliability, no idle burn.

## The exact config changes

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "senders",
  "main": "src/index.ts",
  "compatibility_date": "2026-09-27",
  "compatibility_flags": ["nodejs_compat"],

  // 1. Cut observability volume ~90%
  "observability": {
    "enabled": true,
    "head_sampling_rate": 0.1,
    "traces": { "enabled": true }
  },

  // 2. Close the duplicate public entry points
  "workers_dev": false,
  "preview_urls": false,

  "routes": [
    { "pattern": "*.webhooks.email", "zone_name": "webhooks.email" },
    { "pattern": "webhooks.email", "custom_domain": true },
    { "pattern": "mcp.webhooks.email", "custom_domain": true },
    { "pattern": "api.webhooks.email", "custom_domain": true }
  ],

  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "webhooks-email-db",
      "database_id": "03cddfda-aac2-4c7e-bfdf-d0b78a98ab30"
    }
  ],

  // 3. KV for the auth cache — you already have this namespace, it's just unbound
  "kv_namespaces": [
    { "binding": "AUTH_CACHE", "id": "5b35c96a0bdd418685bfb6ce68884acd" }
  ],

  "send_email": [{ "name": "EMAIL" }],
  "ai": { "binding": "AI" },

  // 4. Queues replaces the polling cron
  "queues": {
    "producers": [
      { "binding": "DELIVERY_QUEUE", "queue": "webhook-delivery" }
    ],
    "consumers": [
      {
        "queue": "webhook-delivery",
        "max_batch_size": 25,
        "max_batch_timeout": 5,
        "max_retries": 5,
        "retry_delay": 60,
        "max_concurrency": 10,
        "dead_letter_queue": "webhook-delivery-dlq"
      }
    ]
  },

  "triggers": {
    "crons": ["*/15 * * * *", "0 0 * * 1"]
  },

  "vars": { /* unchanged */ }
}
```

Every consumer value maps to a var you already have: `max_batch_size: 25` ← `DELIVERY_BATCH_SIZE`, `max_retries: 5` ← `MAX_RETRIES`. `retry_delay: 60` gives a one-minute base backoff. `max_concurrency: 10` caps simultaneous invocations so a backlog can't spike your bill.

You don't need to pre-create the queues — `wrangler deploy` creates `webhook-delivery` and `webhook-delivery-dlq` automatically if they don't exist. The DLQ needs no consumer; failed messages land there for you to inspect in the dashboard.

## The handler

Add a fourth export alongside your existing `fetch`, `email`, and `scheduled`:

```ts
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) { /* existing */ },
  async email(message: ForwardableEmailMessage, env: Env, ctx: ExecutionContext) { /* existing */ },
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) { /* existing */ },

  async queue(batch: MessageBatch<DeliveryJob>, env: Env, ctx: ExecutionContext) {
    for (const msg of batch.messages) {
      try {
        await deliverWebhook(msg.body, env);   // your existing delivery fn
        msg.ack();
      } catch (err) {
        msg.retry({ delaySeconds: 60 });       // per-message, not whole-batch
      }
    }
  },
};
```

Ack and retry **per message**, not by throwing. If the handler throws, the entire batch retries and you re-deliver messages that already succeeded. Your `x-webhooks-email-attempt` header logic can move into `deliverWebhook` — `msg.attempts` gives you the count for free.

## Migration order matters

Don't reduce the cron in the same deploy that adds the queue. Sequence it:

1. Deploy with the queue binding **and** the cron still at `* * * * *`. Nothing changes behaviorally; the queue is inert until code writes to it.
2. Change the producer call sites from "insert row + wait for cron" to `await env.DELIVERY_QUEUE.send(job)`.
3. Verify deliveries work and the DLQ stays empty.
4. Then drop the cron to `*/15 * * * *` as a safety net for rows stuck from before the migration.

Doing 1–4 in one deploy means a window where nothing drains the queue and nothing polls D1.

## One thing to verify

You already have a KV namespace named **`WEBHOOKS_KV`** (`5b35c96a0bdd418685bfb6ce68884acd`) that isn't bound in this config. If that's the one you created for this project, the binding above is ready to use. If it belongs to something else, run `npx wrangler kv namespace create AUTH_CACHE` and swap in the new ID.

Want me to create `webhook-delivery` and `webhook-delivery-dlq` now so they exist before your first deploy, or leave it to wrangler to auto-create?

import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppVars, DeliveryJob, Env } from './types';
import { ensureDB } from './db/init';
import { base, notFound, onError, requireAuth, trackMetrics } from './middleware';
import { sendWebhook, webhookStatus } from './api/webhooks';
import { chargesSummaryRoute, emailStatus, sendEmailRoute } from './api/email';
import { handleRawMessage, inboundRoute } from './api/inbound';
import {
  createInbox,
  deleteInbox,
  inboxMessages,
  listInboxes,
  patchInbox,
  replyInbox,
} from './api/inboxes';
import { emailStatsRoute } from './api/stats';
import { sandboxMessages, sandboxPage, sandboxSession } from './api/sandbox';
import { stripeWebhook } from './api/stripe';
import { createDomain, deleteDomain, listDomains } from './api/domains';
import {
  createInboundRoute,
  generateKey,
  leaderboardRoute,
  listInboundRoutes,
  pricing,
  status,
} from './api/meta';
import { drainEmails, drainWebhooks, processEmailById, processWebhookById, requeueStuckSends } from './lib/queue';
import { weeklyBilling } from './lib/billing';
import { purgeOldMessages } from './lib/retention';
import { cleanupRateLimits } from './lib/rate-limit';
import { handleMcpRequest } from './mcp/server';
import { WEEKLY_BILLING_CRON } from './config/schedules';

const app = new Hono<{ Bindings: Env; Variables: AppVars }>();

app.onError(onError);
app.notFound(notFound);
app.use('*', base);

app.use('*', async (c, next) => {
  await ensureDB(c.env.DB).catch((err) =>
    console.error('ensureDB skipped:', (err as Error).message)
  );
  await next();
});

/* -------------------------------------------------------------------------- */
/* Public routes                                                              */
/* -------------------------------------------------------------------------- */

const index = (c: Context) =>
  c.json({
    service: 'webhooks.email',
    version: '1.0.0',
    endpoints: {
      'POST /webhooks/send': 'queue a webhook delivery ($0.001)',
      'GET /webhooks/:eventId': 'delivery receipt',
      'POST /email/send': 'send an email ($0.01)',
      'GET /email/status/:messageId': 'send receipt',
      'POST /email/inbound': 'programmatic inbound email',
      'GET /api/charges/summary': 'your metered usage',
      'POST /api/keys/generate': 'no-signup key',
      'POST /api/inbound/routes': 'where to fan out inbound email',
      'POST /stripe/webhook': 'Stripe events',
      'GET /status': 'public uptime + counters',
      'GET /pricing': 'public price list',
      'GET /leaderboard': 'opt-in volume leaderboard',
    },
    auth: 'Authorization: Bearer <api_key>',
    sandbox: 'https://mcp.webhooks.email',
  });

app.get('/', index);
app.get('/healthz', (c) => c.json({ ok: true }));
app.get('/status', status);
app.get('/pricing', pricing);
app.get('/leaderboard', leaderboardRoute);

app.post('/stripe/webhook', stripeWebhook);
app.post('/api/keys/generate', generateKey);
app.post('/email/inbound', trackMetrics('email.inbound'), inboundRoute);

app.get('/sandbox/:token', sandboxPage);
app.get('/sandbox/:token/messages.json', sandboxMessages);

/* -------------------------------------------------------------------------- */
/* Authenticated routes                                                       */
/* -------------------------------------------------------------------------- */

const auth = requireAuth();

app.use('/webhooks/send', auth);
app.post('/webhooks/send', trackMetrics('webhook.send'), sendWebhook);

app.use('/webhooks/:eventId', auth);
app.get('/webhooks/:eventId', trackMetrics('webhook.read'), webhookStatus);

app.use('/email/send', auth);
app.post('/email/send', trackMetrics('email.send'), sendEmailRoute);

app.use('/email/status/:messageId', auth);
app.get('/email/status/:messageId', trackMetrics('email.read'), emailStatus);

app.use('/api/charges/summary', auth);
app.get('/api/charges/summary', trackMetrics('charges.summary'), chargesSummaryRoute);

app.use('/api/inbound/routes', auth);
app.get('/api/inbound/routes', listInboundRoutes);
app.post('/api/inbound/routes', createInboundRoute);

app.use('/api/sandbox/session', auth);
app.post('/api/sandbox/session', sandboxSession);

app.use('/api/stats/emails', auth);
app.get('/api/stats/emails', emailStatsRoute);

app.use('/api/inboxes', auth);
app.get('/api/inboxes', listInboxes);
app.post('/api/inboxes', createInbox);

app.use('/api/inboxes/:inboxId', auth);
app.patch('/api/inboxes/:inboxId', patchInbox);
app.delete('/api/inboxes/:inboxId', deleteInbox);

app.use('/api/inboxes/:inboxId/messages', auth);
app.get('/api/inboxes/:inboxId/messages', inboxMessages);

app.use('/api/inboxes/:inboxId/reply', auth);
app.post('/api/inboxes/:inboxId/reply', replyInbox);

app.use('/api/domains', auth);
app.get('/api/domains', listDomains);
app.post('/api/domains', createDomain);

app.use('/api/domains/:domainId', auth);
app.delete('/api/domains/:domainId', deleteDomain);

/* -------------------------------------------------------------------------- */
/* Exports                                                                    */
/* -------------------------------------------------------------------------- */

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const host = new URL(request.url).hostname;

    if (host === env.MCP_HOST) {
      return handleMcpRequest(request, env, ctx);
    }

    return app.fetch(request, env, ctx);
  },

  async email(
    message: ForwardableEmailMessage,
    env: Env,
    ctx: ExecutionContext
  ) {
    await ensureDB(env.DB).catch((err) =>
      console.error('ensureDB skipped:', (err as Error).message)
    );
    await handleRawMessage(env, message, ctx);
  },

  async scheduled(
    controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext
  ) {    const task = (async () => {
      if (controller.cron === WEEKLY_BILLING_CRON) {
        await cleanupRateLimits(env.DB).catch((err) =>
          console.error('rate_limits cleanup failed:', (err as Error).message)
        );
        await weeklyBilling(env, new Date(controller.scheduledTime));
        try {
          await purgeOldMessages(env, new Date(controller.scheduledTime));
        } catch (err) {
          console.error('retention purge failed:', (err as Error).message);
        }
        return;
      }

      const batch = Number(env.DELIVERY_BATCH_SIZE || 25);
      const requeued = await requeueStuckSends(env);
      const webhooks = await drainWebhooks(env, batch);
      const emails = await drainEmails(env, batch);

      console.log(
        JSON.stringify({
          event: 'queue.drain',
          at: new Date().toISOString(),
          requeued_stuck_sends: requeued,
          webhooks,
          emails,
        })
      );
    })().catch((err) => {
      console.error(
        JSON.stringify({
          event: 'cron.failed',
          cron: controller.cron,
          error: (err as Error).message,
        })
      );
    });

    ctx.waitUntil(task);
  },

  /**
   * Queue consumer: deliver one job now instead of waiting for the cron.
   * Ack/retry is per message; a retry leaves the D1 row queued, and the cron
   * remains the safety net for anything the queue drops.
   */
  async queue(batch: MessageBatch<DeliveryJob>, env: Env, _ctx: ExecutionContext) {
    for (const msg of batch.messages) {
      try {
        const job = msg.body;
        const result =
          job.kind === 'webhook'
            ? await processWebhookById(env, job.id)
            : await processEmailById(env, job.id);
        if (result === 'rescheduled') msg.retry({ delaySeconds: 60 });
        else msg.ack();
      } catch (err) {
        console.error('queue.delivery_failed', (err as Error).message);
        msg.retry({ delaySeconds: 60 });
      }
    }
  },
} satisfies ExportedHandler<Env, DeliveryJob>;

export { app };

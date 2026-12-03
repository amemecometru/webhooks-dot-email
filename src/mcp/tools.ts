import { z } from 'zod';
import type { Agent, Env } from '../types';
import type { McpToolResult } from './types';

function textResult(value: unknown): McpToolResult {
  return {
    content: [
      {
        type: 'text',
        text: typeof value === 'string'
          ? value
          : JSON.stringify(value, null, 2),
      },
    ],
  };
}

function errorResult(message: string): McpToolResult {
  return {
    content: [{ type: 'text', text: message }],
    isError: true,
  };
}

export function registerWebhooksEmailTools(
  server: {
    registerTool(
      name: string,
      definition: {
        description: string;
        inputSchema: Record<string, z.ZodTypeAny>;
      },
      handler: (args: unknown) => Promise<McpToolResult>
    ): void;
  },
  env: Env,
  agent: Agent
): void {
  server.registerTool(
    'list_inboxes',
    {
      description: 'List inboxes owned by the authenticated account.',
      inputSchema: {},
    },
    async () => {
      const rows = await env.DB.prepare(
        `SELECT inbox_id, address, name, callback_url, status, created_at
           FROM inboxes
          WHERE agent_id = ?
          ORDER BY created_at DESC`
      )
        .bind(agent.agent_id)
        .all();

      return textResult({ inboxes: rows.results ?? [] });
    }
  );

  server.registerTool(
    'create_inbox',
    {
      description: 'Create an inbound email inbox.',
      inputSchema: {
        callback_url: z
          .string()
          .url()
          .refine((value) => value.startsWith('https://')),
        name: z.string().max(64).optional(),
      },
    },
    async (args) => {
      const parsed = z.object({
        callback_url: z
          .string()
          .url()
          .refine((value) => value.startsWith('https://')),
        name: z.string().max(64).optional(),
      }).safeParse(args);

      if (!parsed.success) {
        return errorResult('Invalid create_inbox arguments');
      }

      const limit = agent.plan === 'free'
        ? Number(env.FREE_INBOXES_MAX || 3)
        : Number(env.PAID_INBOXES_MAX || 100);

      const count = await env.DB.prepare(
        `SELECT COUNT(*) AS c
           FROM inboxes
          WHERE agent_id = ? AND status = 'active'`
      )
        .bind(agent.agent_id)
        .first<{ c: number }>();

      if (Number(count?.c ?? 0) >= limit) {
        return errorResult(`Inbox limit reached: ${limit}`);
      }

      const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
      const bytes = crypto.getRandomValues(new Uint8Array(20));
      let inboxId = 'ib_';
      for (const byte of bytes) inboxId += alphabet[byte % 32];

      const address = `${inboxId}@webhooks.email`;
      const createdAt = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO inboxes
           (inbox_id, agent_id, address, name, callback_url, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?)`
      )
        .bind(
          inboxId,
          agent.agent_id,
          address,
          parsed.data.name ?? null,
          parsed.data.callback_url,
          createdAt
        )
        .run();

      return textResult({
        inbox_id: inboxId,
        address,
        callback_url: parsed.data.callback_url,
        status: 'active',
        created_at: createdAt,
      });
    }
  );

  server.registerTool(
    'list_inbox_messages',
    {
      description: 'List recent messages received by one of the account’s inboxes.',
      inputSchema: {
        inbox_id: z.string().min(1).max(64),
        limit: z.number().int().min(1).max(50).optional(),
        before: z.string().optional(),
      },
    },
    async (args) => {
      const parsed = z.object({
        inbox_id: z.string().min(1).max(64),
        limit: z.number().int().min(1).max(50).optional(),
        before: z.string().optional(),
      }).safeParse(args);

      if (!parsed.success) {
        return errorResult('Invalid list_inbox_messages arguments');
      }

      const inbox = await env.DB.prepare(
        `SELECT inbox_id
           FROM inboxes
          WHERE inbox_id = ? AND agent_id = ?`
      )
        .bind(parsed.data.inbox_id, agent.agent_id)
        .first<{ inbox_id: string }>();

      if (!inbox) return errorResult('Inbox not found');

      const limit = parsed.data.limit ?? 20;
      let sql =
        `SELECT inbound_id, from_email, to_email, subject, body,
                status, received_at
           FROM inbound_emails
          WHERE inbox_id = ?`;
      const binds: unknown[] = [parsed.data.inbox_id];

      if (parsed.data.before) {
        sql += ` AND received_at < ?`;
        binds.push(parsed.data.before);
      }

      sql += ` ORDER BY received_at DESC LIMIT ?`;
      binds.push(limit + 1);

      const rows = await env.DB.prepare(sql).bind(...binds).all<{
        inbound_id: string;
        from_email: string;
        to_email: string;
        subject: string;
        body: string;
        status: string;
        received_at: string;
      }>();

      const results = rows.results ?? [];
      const hasMore = results.length > limit;
      const page = hasMore ? results.slice(0, limit) : results;

      return textResult({
        messages: page.map((row) => ({
          inbound_id: row.inbound_id,
          from: row.from_email,
          to: row.to_email,
          subject: row.subject,
          text_preview: row.body.slice(0, 280),
          status: row.status,
          received_at: row.received_at,
          content_trust: 'external',
        })),
        next_before: hasMore
          ? page.at(-1)?.received_at ?? null
          : null,
      });
    }
  );

  server.registerTool(
    'reply_to_inbox_message',
    {
      description: 'Reply to an inbound message through a user-owned inbox.',
      inputSchema: {
        inbox_id: z.string().min(1).max(64),
        inbound_id: z.string().min(1).max(64),
        text: z.string().min(1).max(1_000_000),
        html: z.string().max(1_000_000).optional(),
      },
    },
    async (args) => {
      const parsed = z.object({
        inbox_id: z.string().min(1).max(64),
        inbound_id: z.string().min(1).max(64),
        text: z.string().min(1).max(1_000_000),
        html: z.string().max(1_000_000).optional(),
      }).safeParse(args);

      if (!parsed.success) {
        return errorResult('Invalid reply_to_inbox_message arguments');
      }

      const inbox = await env.DB.prepare(
        `SELECT inbox_id, agent_id, address
           FROM inboxes
          WHERE inbox_id = ? AND agent_id = ? AND status = 'active'`
      )
        .bind(parsed.data.inbox_id, agent.agent_id)
        .first<{
          inbox_id: string;
          agent_id: string;
          address: string;
        }>();

      if (!inbox) return errorResult('Inbox not found');

      const inbound = await env.DB.prepare(
        `SELECT inbound_id, from_email, subject, message_id,
                in_reply_to, thread_id
           FROM inbound_emails
          WHERE inbound_id = ? AND inbox_id = ?`
      )
        .bind(parsed.data.inbound_id, parsed.data.inbox_id)
        .first<{
          inbound_id: string;
          from_email: string;
          subject: string;
          message_id: string | null;
          in_reply_to: string | null;
          thread_id: string | null;
        }>();

      if (!inbound) return errorResult('Inbound message not found');

      const replyWindowDays = Number(env.REPLY_WINDOW_DAYS || 30);
      const cutoff = new Date(
        Date.now() - replyWindowDays * 24 * 60 * 60 * 1000
      ).toISOString();

      const recentMessage = await env.DB.prepare(
        `SELECT 1
           FROM inbound_emails
          WHERE inbox_id = ?
            AND from_email = ?
            AND received_at >= ?
          LIMIT 1`
      )
        .bind(
          parsed.data.inbox_id,
          inbound.from_email,
          cutoff
        )
        .first();

      if (!recentMessage) {
        return errorResult('Recipient is outside the reply window');
      }

      const messageId =
        `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
      const subject = /^re:/i.test(inbound.subject)
        ? inbound.subject
        : `Re: ${inbound.subject}`;
      const originalMessageId =
        inbound.message_id || `<${inbound.inbound_id}@webhooks.email>`;
      const references = inbound.in_reply_to
        ? `${inbound.in_reply_to} ${originalMessageId}`
        : originalMessageId;

      await env.DB.prepare(
        `INSERT INTO emails
           (message_id, agent_id, to_email, from_email, subject, body, html,
            status, next_attempt_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)`
      )
        .bind(
          messageId,
          agent.agent_id,
          inbound.from_email,
          inbox.address,
          subject,
          parsed.data.text,
          parsed.data.html ?? null,
          new Date().toISOString(),
          new Date().toISOString()
        )
        .run();

      const row = await env.DB.prepare(
        `SELECT *
           FROM emails
          WHERE message_id = ?`
      )
        .bind(messageId)
        .first();

      if (!row) return errorResult('Failed to queue reply');

      const { attemptSend } = await import('../lib/queue');
      await attemptSend(env, row as never, Number(env.MAX_RETRIES || 5));

      return textResult({
        message_id: messageId,
        status: 'sent',
        thread_id: inbound.thread_id,
      });
    }
  );

  server.registerTool(
    'get_delivery_status',
    {
      description: 'Check status for an outbound email or webhook.',
      inputSchema: {
        kind: z.enum(['email', 'webhook']),
        id: z.string().min(1).max(80),
      },
    },
    async (args) => {
      const parsed = z.object({
        kind: z.enum(['email', 'webhook']),
        id: z.string().min(1).max(80),
      }).safeParse(args);

      if (!parsed.success) {
        return errorResult('Invalid get_delivery_status arguments');
      }

      if (parsed.data.kind === 'email') {
        const row = await env.DB.prepare(
          `SELECT message_id, to_email, status, attempts, last_error,
                  created_at, delivered_at
             FROM emails
            WHERE message_id = ? AND agent_id = ?`
        )
          .bind(parsed.data.id, agent.agent_id)
          .first();

        return row
          ? textResult(row)
          : errorResult('Email delivery not found');
      }

      const row = await env.DB.prepare(
        `SELECT event_id, event_type, status, delivery_attempts,
                response_status, last_error, created_at, delivered_at
           FROM webhooks
          WHERE event_id = ? AND agent_id = ?`
      )
        .bind(parsed.data.id, agent.agent_id)
        .first();

      return row
        ? textResult(row)
        : errorResult('Webhook delivery not found');
    }
  );
}

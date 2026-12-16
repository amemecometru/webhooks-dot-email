import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import type { Agent, Env } from '../types';
import type { McpToolResult } from './types';
import { DEFAULT_MAIL_DOMAIN, inboxAddress, domainOf } from '../config/domains';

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

/**
 * RFC 5322: References = parent's References + parent's Message-ID.
 * Falls back to In-Reply-To for rows written before Spec 015.
 */
function buildReferences(
  parentReferences: string | null,
  parentInReplyTo: string | null,
  parentMessageId: string
): string {
  const chain = (parentReferences || parentInReplyTo || '')
    .split(/\s+/)
    .filter(Boolean);

  if (chain.at(-1) !== parentMessageId) chain.push(parentMessageId);

  return chain.join(' ');
}

const callbackUrlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith('https://'), {
    message: 'callback_url must use https://',
  });

export function registerWebhooksEmailTools(
  server: McpServer,
  env: Env,
  agent: Agent
): void {
  server.registerTool(
    'list_inboxes',
    {
      description: 'List inboxes owned by the authenticated account.',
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
      inputSchema: z.object({
        callback_url: callbackUrlSchema,
        name: z.string().max(64).optional(),
      }),
    },
    async ({ callback_url, name }) => {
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

      const domain = DEFAULT_MAIL_DOMAIN;
      const address = inboxAddress(inboxId, domain);
      const createdAt = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO inboxes
           (inbox_id, agent_id, address, name, callback_url, status, created_at, domain)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
      )
        .bind(
          inboxId,
          agent.agent_id,
          address,
          name ?? null,
          callback_url,
          createdAt,
          domain
        )
        .run();

      return textResult({
        inbox_id: inboxId,
        address,
        callback_url,
        status: 'active',
        created_at: createdAt,
      });
    }
  );

  server.registerTool(
    'list_inbox_messages',
    {
      description: 'List recent messages received by one of the account’s inboxes.',
      inputSchema: z.object({
        inbox_id: z.string().min(1).max(64),
        limit: z.number().int().min(1).max(50).optional(),
        before: z.string().optional(),
      }),
    },
    async ({ inbox_id, limit, before }) => {
      const inbox = await env.DB.prepare(
        `SELECT inbox_id
           FROM inboxes
          WHERE inbox_id = ? AND agent_id = ?`
      )
        .bind(inbox_id, agent.agent_id)
        .first<{ inbox_id: string }>();

      if (!inbox) return errorResult('Inbox not found');

      const pageSize = limit ?? 20;
      let sql =
        `SELECT inbound_id, from_email, to_email, subject,
                substr(body, 1, 280) AS body_preview,
                status, received_at
           FROM inbound_emails
          WHERE inbox_id = ?`;
      const binds: unknown[] = [inbox_id];

      if (before) {
        sql += ` AND received_at < ?`;
        binds.push(before);
      }

      sql += ` ORDER BY received_at DESC LIMIT ?`;
      binds.push(pageSize + 1);

      const rows = await env.DB.prepare(sql).bind(...binds).all<{
        inbound_id: string;
        from_email: string;
        to_email: string;
        subject: string;
        body_preview: string;
        status: string;
        received_at: string;
      }>();

      const results = rows.results ?? [];
      const hasMore = results.length > pageSize;
      const page = hasMore ? results.slice(0, pageSize) : results;

      return textResult({
        messages: page.map((row) => ({
          inbound_id: row.inbound_id,
          from: row.from_email,
          to: row.to_email,
          subject: row.subject,
          text_preview: row.body_preview,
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
      inputSchema: z.object({
        inbox_id: z.string().min(1).max(64),
        inbound_id: z.string().min(1).max(64),
        text: z.string().min(1).max(1_000_000),
        html: z.string().max(1_000_000).optional(),
      }),
    },
    async ({ inbox_id, inbound_id, text, html }) => {
      const inbox = await env.DB.prepare(
        `SELECT inbox_id, agent_id, address
           FROM inboxes
          WHERE inbox_id = ? AND agent_id = ? AND status = 'active'`
      )
        .bind(inbox_id, agent.agent_id)
        .first<{
          inbox_id: string;
          agent_id: string;
          address: string;
        }>();

      if (!inbox) return errorResult('Inbox not found');

      const inbound = await env.DB.prepare(
        `SELECT inbound_id, from_email, subject, message_id,
                in_reply_to, "references", thread_id
           FROM inbound_emails
          WHERE inbound_id = ? AND inbox_id = ?`
      )
        .bind(inbound_id, inbox_id)
        .first<{
          inbound_id: string;
          from_email: string;
          subject: string;
          message_id: string | null;
          in_reply_to: string | null;
          references: string | null;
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
        .bind(inbox_id, inbound.from_email, cutoff)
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
        inbound.message_id || `<${inbound.inbound_id}@${domainOf(inbox.address)}>`;
      const references = buildReferences(
        inbound.references,
        inbound.in_reply_to,
        originalMessageId
      );
      const now = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO emails
           (message_id, agent_id, to_email, from_email, subject, body, html,
            in_reply_to, "references", status, next_attempt_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)`
      )
        .bind(
          messageId,
          agent.agent_id,
          inbound.from_email,
          inbox.address,
          subject,
          text,
          html ?? null,
          originalMessageId,
          references,
          now,
          now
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

      // Report what actually happened, not what we hoped happened.
      const delivery = await env.DB.prepare(
        `SELECT status, attempts, last_error, delivered_at
           FROM emails
          WHERE message_id = ?`
      )
        .bind(messageId)
        .first<{
          status: string;
          attempts: number;
          last_error: string | null;
          delivered_at: string | null;
        }>();

      return textResult({
        message_id: messageId,
        status: delivery?.status ?? 'queued',
        attempts: delivery?.attempts ?? 0,
        last_error: delivery?.last_error ?? null,
        delivered_at: delivery?.delivered_at ?? null,
        thread_id: inbound.thread_id,
      });
    }
  );

  server.registerTool(
    'get_delivery_status',
    {
      description: 'Check status for an outbound email or webhook.',
      inputSchema: z.object({
        kind: z.enum(['email', 'webhook']),
        id: z.string().min(1).max(80),
      }),
    },
    async ({ kind, id }) => {
      if (kind === 'email') {
        const row = await env.DB.prepare(
          `SELECT message_id, to_email, status, attempts, last_error,
                  created_at, delivered_at
             FROM emails
            WHERE message_id = ? AND agent_id = ?`
        )
          .bind(id, agent.agent_id)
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
        .bind(id, agent.agent_id)
        .first();

      return row
        ? textResult(row)
        : errorResult('Webhook delivery not found');
    }
  );
}

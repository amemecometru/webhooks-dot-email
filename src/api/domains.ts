import type { Ctx } from '../types';
import { domainCreateSchema } from '../types';
import { nowIso } from '../db/queries';
import { DEFAULT_MAIL_DOMAIN, normaliseDomain } from '../config/domains';
import {
  ensureInboxRule,
  isManagedHostname,
  provisionManagedSubdomain,
  provisioningConfigured,
  removeInboxRule,
} from '../lib/cf-domains';
import { parseJson } from './webhooks';

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

function genDomainId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  let out = 'dm_';
  for (let i = 0; i < 20; i++) out += BASE32[bytes[i] % 32];
  return out;
}

/** Names that must not be handed out as customer subdomains. */
const RESERVED = new Set([
  'www', 'api', 'mcp', 'mail', 'admin', 'smtp', 'imap', 'pop', 'mx', 'ns',
  'dns', 'webhooks', 'email', 'app', 'dashboard', 'sandbox', 'stripe',
  'billing', 'status', 'support', 'noreply', 'no-reply', 'root', 'master',
]);

interface DomainRow {
  domain_id: string;
  agent_id: string;
  hostname: string;
  kind: string;
  inbound_status: string;
  sending_status: string;
  inbox_max: number | null;
  created_at: string;
}

function publicDomain(row: DomainRow) {
  return {
    domain_id: row.domain_id,
    hostname: row.hostname,
    kind: row.kind,
    inbound_status: row.inbound_status,
    sending_status: row.sending_status,
    created_at: row.created_at,
  };
}

/* -------------------------------------------------------------------------- */
/*  POST /api/domains                                                         */
/* -------------------------------------------------------------------------- */

export async function createDomain(c: Ctx): Promise<Response> {
  const agent = c.get('agent');
  const parsed = domainCreateSchema.safeParse(await parseJson(c.req.raw));
  if (!parsed.success) {
    return c.json({ error: 'invalid_request', details: parsed.error.flatten() }, 400);
  }

  const hostname = normaliseDomain(parsed.data.hostname);

  if (!isManagedHostname(hostname)) {
    return c.json(
      {
        error: 'unsupported_domain',
        message: `only subdomains of ${DEFAULT_MAIL_DOMAIN} can be provisioned right now`,
      },
      400
    );
  }

  const label = hostname.slice(0, -(DEFAULT_MAIL_DOMAIN.length + 1)).split('.')[0];
  if (RESERVED.has(label)) return c.json({ error: 'reserved_subdomain' }, 409);

  if (agent.plan === 'free') return c.json({ error: 'plan_required' }, 403);

  const existing = await c.env.DB.prepare(
    `SELECT domain_id, agent_id FROM domains WHERE hostname = ?`
  )
    .bind(hostname)
    .first<{ domain_id: string; agent_id: string }>();
  if (existing) {
    return existing.agent_id === agent.agent_id
      ? c.json({ error: 'domain_exists', domain_id: existing.domain_id }, 409)
      : c.json({ error: 'domain_taken' }, 409);
  }

  const max = Number(c.env.DOMAINS_MAX_PER_AGENT || 5);
  const countRow = await c.env.DB.prepare(
    `SELECT COUNT(*) AS c FROM domains WHERE agent_id = ? AND inbound_status != 'disabled'`
  )
    .bind(agent.agent_id)
    .first<{ c: number }>();
  if (Number(countRow?.c ?? 0) >= max) {
    return c.json({ error: 'domain_limit_reached', limit: max }, 403);
  }

  if (!provisioningConfigured(c.env)) {
    return c.json({ error: 'provisioning_not_configured' }, 503);
  }

  try {
    await provisionManagedSubdomain(c.env, hostname);
  } catch (err) {
    console.error('domain.provision_failed', hostname, (err as Error).message);
    return c.json({ error: 'provisioning_failed', message: (err as Error).message }, 502);
  }

  const domainId = genDomainId();
  const createdAt = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO domains (domain_id, agent_id, hostname, kind, inbound_status, created_at)
     VALUES (?, ?, ?, 'managed', 'active', ?)`
  )
    .bind(domainId, agent.agent_id, hostname, createdAt)
    .run();

  return c.json(
    {
      domain_id: domainId,
      hostname,
      kind: 'managed',
      inbound_status: 'active',
      sending_status: 'none',
      created_at: createdAt,
    },
    201
  );
}

/* -------------------------------------------------------------------------- */
/*  GET /api/domains                                                          */
/* -------------------------------------------------------------------------- */

export async function listDomains(c: Ctx): Promise<Response> {
  const agent = c.get('agent');
  const rows = await c.env.DB.prepare(
    `SELECT domain_id, agent_id, hostname, kind, inbound_status, sending_status, inbox_max, created_at
       FROM domains
      WHERE agent_id = ?
      ORDER BY created_at DESC`
  )
    .bind(agent.agent_id)
    .all<DomainRow>();
  return c.json({ domains: (rows.results ?? []).map(publicDomain) });
}

/* -------------------------------------------------------------------------- */
/*  DELETE /api/domains/:domainId                                             */
/* -------------------------------------------------------------------------- */

export async function deleteDomain(c: Ctx): Promise<Response> {
  const agent = c.get('agent');
  const domainId = c.req.param('domainId');

  const row = await c.env.DB.prepare(
    `SELECT domain_id, agent_id, hostname FROM domains WHERE domain_id = ?`
  )
    .bind(domainId)
    .first<{ domain_id: string; agent_id: string; hostname: string }>();

  if (!row || row.agent_id !== agent.agent_id) {
    return c.json({ error: 'not_found' }, 404);
  }

  // Disable the inboxes on this domain and drop their routing rules, so mail
  // stops instead of continuing to arrive for "disabled" addresses.
  const inboxes = await c.env.DB.prepare(
    `SELECT inbox_id, address FROM inboxes WHERE domain = ? AND status = 'active'`
  )
    .bind(row.hostname)
    .all<{ inbox_id: string; address: string }>();

  for (const inbox of inboxes.results ?? []) {
    if (provisioningConfigured(c.env)) {
      await removeInboxRule(c.env, inbox.address).catch((err) =>
        console.error('removeInboxRule failed:', inbox.address, (err as Error).message)
      );
    }
    await c.env.DB.prepare(`UPDATE inboxes SET status = 'disabled' WHERE inbox_id = ?`)
      .bind(inbox.inbox_id)
      .run();
  }

  await c.env.DB.prepare(`UPDATE domains SET inbound_status = 'disabled' WHERE domain_id = ?`)
    .bind(domainId)
    .run();

  return c.json({ domain_id: domainId, inbound_status: 'disabled' });
}

/* -------------------------------------------------------------------------- */
/*  Helper used by inbox creation                                             */
/* -------------------------------------------------------------------------- */

/**
 * Validate a requested inbox domain for this agent. Returns the hostname when
 * the inbox may live there, or null. `webhooks.email` always passes.
 */
export async function usableDomain(c: Ctx, hostname: string): Promise<string | null> {
  const agent = c.get('agent');
  const h = normaliseDomain(hostname);
  if (h === DEFAULT_MAIL_DOMAIN) return h;
  const owned = await c.env.DB.prepare(
    `SELECT domain_id FROM domains WHERE hostname = ? AND agent_id = ? AND inbound_status = 'active'`
  )
    .bind(h, agent.agent_id)
    .first<{ domain_id: string }>();
  return owned ? h : null;
}

/** Create the inbound routing rule for a new address. */
export async function provisionInboxAddress(c: Ctx, address: string): Promise<Response | null> {
  if (!provisioningConfigured(c.env)) {
    return c.json({ error: 'provisioning_not_configured' }, 503);
  }
  try {
    await ensureInboxRule(c.env, address);
    return null;
  } catch (err) {
    console.error('inbox.provision_failed', address, (err as Error).message);
    return c.json({ error: 'provisioning_failed', message: (err as Error).message }, 502);
  }
}

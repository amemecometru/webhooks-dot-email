/**
 * Cloudflare API provisioning for managed mail subdomains (Spec 014).
 *
 * Creating a subdomain is four idempotent API calls:
 *   1. DNS: proxied AAAA 100:: so HTTP reaches the Worker route.
 *   2. DNS: the three Email Routing MX records.
 *   3. DNS: an SPF TXT record.
 *   4. Email Routing: enable routing on the subdomain.
 *
 * Inbound addresses on a subdomain get a literal routing rule each, because
 * catch-all rules only exist on the apex domain. All calls are safe to repeat.
 */

import type { Env } from '../types';
import { DEFAULT_MAIL_DOMAIN, normaliseDomain } from '../config/domains';

const API = 'https://api.cloudflare.com/client/v4';
const MX_HOSTS: Array<{ host: string; priority: number }> = [
  { host: 'route1.mx.cloudflare.net.', priority: 20 },
  { host: 'route2.mx.cloudflare.net.', priority: 44 },
  { host: 'route3.mx.cloudflare.net.', priority: 12 },
];
const SPF = 'v=spf1 include:_spf.mx.cloudflare.net ~all';

export class ProvisioningError extends Error {}

export function provisioningConfigured(env: Env): boolean {
  return Boolean(env.CLOUDFLARE_API_TOKEN && env.CF_ZONE_ID);
}

/** True when hostname is a proper subdomain of the service's mail domain. */
export function isManagedHostname(hostname: string): boolean {
  const h = normaliseDomain(hostname);
  return h.endsWith(`.${DEFAULT_MAIL_DOMAIN}`) && h !== DEFAULT_MAIL_DOMAIN;
}

interface CfEnvelope<T> {
  success?: boolean;
  result?: T;
  errors?: Array<{ message?: string }>;
}

async function cf<T>(env: Env, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
      'content-type': 'application/json',
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const data = (await res.json().catch(() => ({}))) as CfEnvelope<T>;
  if (!res.ok || !data.success) {
    const detail = (data.errors ?? [])
      .map((e) => e.message)
      .filter(Boolean)
      .join('; ');
    throw new ProvisioningError(detail || `Cloudflare API ${res.status}`);
  }
  return data.result as T;
}

interface DnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  priority?: number | null;
}

/** Ensure the DNS records an Email Routing subdomain needs. Idempotent. */
export async function ensureSubdomainDns(env: Env, hostname: string): Promise<void> {
  const h = normaliseDomain(hostname);
  const existing = await cf<DnsRecord[]>(
    env,
    `/zones/${env.CF_ZONE_ID}/dns_records?per_page=100&name=${encodeURIComponent(h)}`
  );
  const has = (type: string, content: string) =>
    existing.some((r) => r.type === type && r.content.replace(/\.$/, '') === content.replace(/\.$/, ''));

  const create = (body: Record<string, unknown>) =>
    cf(env, `/zones/${env.CF_ZONE_ID}/dns_records`, {
      method: 'POST',
      body: JSON.stringify(body),
    });

  if (!has('AAAA', '100::')) {
    await create({ type: 'AAAA', name: h, content: '100::', proxied: true });
  }
  for (const mx of MX_HOSTS) {
    if (!has('MX', mx.host)) {
      await create({ type: 'MX', name: h, content: mx.host, priority: mx.priority });
    }
  }
  if (!has('TXT', SPF)) {
    await create({ type: 'TXT', name: h, content: SPF });
  }
}

/** Enable Email Routing on a subdomain of the zone. Idempotent. */
export async function enableSubdomainRouting(env: Env, hostname: string): Promise<void> {
  await cf(env, `/zones/${env.CF_ZONE_ID}/email/routing/dns`, {
    method: 'POST',
    body: JSON.stringify({ name: normaliseDomain(hostname) }),
  });
}

/** Provision a managed subdomain end to end. Idempotent. */
export async function provisionManagedSubdomain(env: Env, hostname: string): Promise<void> {
  if (!provisioningConfigured(env)) throw new ProvisioningError('provisioning_not_configured');
  await ensureSubdomainDns(env, hostname);
  await enableSubdomainRouting(env, hostname);
}

interface RoutingRule {
  id: string;
  matchers?: Array<{ type?: string; field?: string; value?: string }>;
}

async function findRuleForAddress(env: Env, address: string): Promise<string | null> {
  const rules = await cf<RoutingRule[]>(
    env,
    `/zones/${env.CF_ZONE_ID}/email/routing/rules?per_page=200`
  );
  const match = (rules ?? []).find((r) =>
    (r.matchers ?? []).some(
      (m) => m.type === 'literal' && m.field === 'to' && (m.value ?? '').toLowerCase() === address.toLowerCase()
    )
  );
  return match?.id ?? null;
}

/** Ensure a literal routing rule delivers one address to this Worker. */
export async function ensureInboxRule(env: Env, address: string): Promise<void> {
  if (!provisioningConfigured(env)) throw new ProvisioningError('provisioning_not_configured');
  if (await findRuleForAddress(env, address)) return;
  await cf(env, `/zones/${env.CF_ZONE_ID}/email/routing/rules`, {
    method: 'POST',
    body: JSON.stringify({
      name: address,
      enabled: true,
      matchers: [{ type: 'literal', field: 'to', value: address.toLowerCase() }],
      actions: [{ type: 'worker', value: ['senders'] }],
    }),
  });
}

/** Remove the routing rule for an address, if one exists. */
export async function removeInboxRule(env: Env, address: string): Promise<void> {
  if (!provisioningConfigured(env)) throw new ProvisioningError('provisioning_not_configured');
  const id = await findRuleForAddress(env, address);
  if (!id) return;
  await cf(env, `/zones/${env.CF_ZONE_ID}/email/routing/rules/${id}`, { method: 'DELETE' });
}

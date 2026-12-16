/**
 * Mail domains. Every address the service receives or sends from is
 * `<local>@<domain>`. `webhooks.email` is the default; additional domains
 * (managed subdomains, customer domains) are recorded in the `domains` table
 * and resolved per inbox.
 */

export const DEFAULT_MAIL_DOMAIN = 'webhooks.email';

/** Normalise a domain: lowercase, trimmed, no trailing dot. */
export function normaliseDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/\.$/, '');
}

/** The full inbox address for an inbox id on a given mail domain. */
export function inboxAddress(inboxId: string, domain?: string | null): string {
  const d = domain ? normaliseDomain(domain) : DEFAULT_MAIL_DOMAIN;
  return `${inboxId}@${d}`;
}

/** The mail domain of an address, or the default when it has none. */
export function domainOf(address: string | null | undefined): string {
  const value = address ?? '';
  const at = value.lastIndexOf('@');
  return at > 0 && at < value.length - 1
    ? normaliseDomain(value.slice(at + 1))
    : DEFAULT_MAIL_DOMAIN;
}

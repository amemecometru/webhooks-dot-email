/**
 * Cron schedules. These values MUST match `triggers.crons` in wrangler.jsonc;
 * the test suite asserts that alignment.
 */

/** Weekly Stripe billing, Monday 00:00 UTC. */
export const WEEKLY_BILLING_CRON = '0 0 * * 1';

/** Safety-net D1 queue drain (the default branch in `scheduled()`). The
 *  delivery queue is the primary path; this catches rows it misses. */
export const DRAIN_CRON = '*/15 * * * *';

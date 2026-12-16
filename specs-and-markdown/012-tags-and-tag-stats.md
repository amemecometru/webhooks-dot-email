# Spec 012: Tags on send and stats by tag

Status: ready for implementation
Owner: opencode
Depends on: Spec 001 (merged). Spec 002 (merged to main). Spec 010 and 011 are independent of this spec and can land before or after it.

## Goal

A developer can label each outbound email with tags (for example `signup`, `invoice`, `tenant:acme`) and then ask: how many of the emails with this tag were sent, failed, or are still queued in the last week?

This closes the per-email-only gap in the launch plan (Resend's observability is per message). It is the first slice of the analytics product. It reports only what we know ourselves: our own send statuses. Provider bounce and complaint events arrive in a later spec (provider ingestion). Until then, those counts are not returned at all, rather than being returned as zero.

## Decisions (do not re-open)

- Tags are sent on `POST /email/send` as an optional `tags` array. Max 5 tags per message.
- A tag is 1–32 characters from `a-z 0-9 _ - : .`, lowercased on input. Anything else → 400.
- Tags are stored as a JSON array on the `emails` row. They are not a separate table in this spec.
- Tags are attached to outbound sends only. Inbound and webhook sends are out of scope.
- Stats are computed on read with a single SQL query. No pre-aggregation table in this spec.
- The stats response reports only statuses we set: `queued`, `sending`, `sent`, `failed`. It does not report `delivered`, `bounce`, or `complaint`, because nothing sets those yet. Do not add fields for them.

## Data

Add to `src/db/schema.sql` and `src/db/init.ts`:

```sql
ALTER TABLE emails ADD COLUMN tags TEXT;  -- JSON array of strings, NULL when none
CREATE INDEX IF NOT EXISTS idx_emails_agent_created ON emails(agent_id, created_at DESC);
```

`idx_emails_agent_created` is shared with Spec 011. If 011 is merged first, skip the index line here. The `init.ts` migration must tolerate the column already existing: check `PRAGMA table_info(emails)` first, and only add the column if it is missing. Do not catch-and-ignore the error from `ALTER TABLE`.

Existing rows keep `tags = NULL`. They count as untagged.

## Tag validation

New helper `src/lib/tags.ts`:

- `TAG_RE = /^[a-z0-9_:.-]{1,32}$/` applied after `toLowerCase()`.
- `normaliseTags(input: unknown): string[] | null`:
  - `undefined` or `null` → returns `null` (no tags).
  - Not an array, more than 5 entries, any non-string entry, any entry failing `TAG_RE` → returns the error marker. The caller turns that into a 400.
  - Duplicates are removed, order preserved.
  - Empty array → `null`.

Add to `sendEmailSchema` in `src/types.ts`:

```ts
tags: z.array(z.string()).max(5).optional()
```

Then run `normaliseTags` in `sendEmailRoute` (`src/api/email.ts`) and return 400 with `{ "error": "validation_failed", "details": [{ "path": "tags", "message": "..." }] }` on failure. Keep the same error shape the other validation errors use.

## Changes to send

`enqueueEmail` in `src/db/queries.ts` gets a `tags?: string[] | null` parameter and writes `JSON.stringify(tags)` or `NULL`. The insert statement and its bindings change together. Check the bind count.

`sendEmailRoute` passes the normalised tags through. Nothing else in the send path changes. Charges, the free-plan cap, and the fast path behave exactly as before.

`GET /email/status/:messageId` (existing) also returns `tags` (array or `null`). This is the only change to that response.

## Stats endpoint

### GET /api/stats/emails (authenticated)

Query parameters:

- `period`: `day` | `week` | `month`. Default `week`. Maps to the window from `periodStartFor` in `src/db/queries.ts`.
- `tag` (optional): one tag, validated with `TAG_RE`. Filters the totals to messages carrying that tag. Invalid format → 400.

Response:

```json
{
  "period": "week",
  "window": { "start": "<ISO>", "end": "<ISO>" },
  "tag": "signup" | null,
  "totals": { "queued": 0, "sending": 0, "sent": 0, "failed": 0, "total": 0 },
  "by_tag": [ { "tag": "signup", "total": 42, "sent": 40, "failed": 1, "queued": 1 } ],
  "untagged": { "total": 7, "sent": 6, "failed": 1, "queued": 0 }
}
```

Rules:

- `totals` and `untagged` always cover the whole window. If `tag` is set, `totals` is restricted to that tag and `by_tag` is `[]`. `untagged` is `null` in that case.
- `by_tag` lists up to 20 tags, ordered by `total` descending. Tags beyond the top 20 are not listed. Include `"truncated": true` when there are more.
- A message with several tags is counted once for each tag. So the sum of `by_tag` totals can exceed `totals.total`. Say so in the endpoint docs, and do not sum them to derive `totals`.
- Counts use `status` as stored. `sending` is included because rows are briefly in that state. Do not invent new statuses.

### SQL

Use one query for totals and one for `by_tag`. Do not loop in JavaScript.

Totals with optional tag filter (`?1` = agent id, `?2` = window start, `?3` = tag or NULL):

```sql
SELECT status, COUNT(*) AS n
  FROM emails
 WHERE agent_id = ?1
   AND created_at >= ?2
   AND (?3 IS NULL OR EXISTS (
         SELECT 1 FROM json_each(emails.tags) WHERE json_each.value = ?3))
 GROUP BY status;
```

Per-tag breakdown:

```sql
SELECT j.value AS tag, e.status, COUNT(*) AS n
  FROM emails e, json_each(e.tags) j
 WHERE e.agent_id = ?1
   AND e.created_at >= ?2
   AND e.tags IS NOT NULL
 GROUP BY j.value, e.status;
```

Fold the rows into the response shape in TypeScript. Compute `total` as the sum of the statuses.

## Test plan

Add `suite('tags and stats')` to `test/run-tests.mjs`:

1. `tags: ['Signup', 'billing:acme']` is accepted and stored lowercased.
2. `tags` with 6 entries → 400, no `emails` row, no charge.
3. A tag with a space or a capital-letter-plus-symbol (`"bad tag!"`) → 400.
4. A tag of 33 characters → 400. Exactly 32 → accepted.
5. Duplicate tags are stored once.
6. Empty `tags: []` is stored as `NULL`.
7. Omitting `tags` still sends normally (regression).
8. `GET /email/status/:id` returns `tags` as an array.
9. Stats: three messages (two `signup`, one `signup` + `invoice`), one of them `failed` → `by_tag` shows `signup` total 3, `invoice` total 1, `totals.total` 3.
10. `?tag=invoice` → `totals.total` 1, `by_tag` `[]`, `untagged` `null`.
11. `?tag=Bad!` → 400.
12. Stats never include another agent's messages.
13. `period=day` excludes a message older than 24 hours.
14. `by_tag` with 25 distinct tags → 20 entries, `truncated: true`.
15. Migration: running `init.ts` twice does not error, and does not add the column twice.
16. Existing tests still pass. Do not delete or weaken any.

Run `npm run typecheck && npm test`. Zero failures.

## Out of scope

- Provider bounce and complaint counts (provider ingestion spec, later).
- Tags on inbound, inbox, or webhook messages.
- Tag-based webhooks or alerts (Slack and PagerDuty alerting belongs to the analytics product, later).
- Tag management UI, renaming, or deleting tags.
- Pre-aggregated rollup tables. Revisit only if the stats query is slow on real volume.

## Risks

- **`json_each` performance.** Fine at small volume. Watch query time once an agent has tens of thousands of tagged messages. If it's slow, add a `message_tags(message_id, agent_id, tag, created_at)` table in a follow-up spec. Do not do it here.
- **Misleading totals.** The sum of `by_tag` is not the total. The response docs must say so, or a reader will add them up.
- **Status meaning.** `sent` means we handed the message to Cloudflare's send binding. It does not mean the recipient received it. Name it accordingly in the response docs.

## Definition of done

- All acceptance tests pass, and `npm run typecheck` is clean.
- Migration is idempotent.
- No changes to charges, billing, or the free-plan cap.
- No secrets read or added. Do not touch `.env` or Stripe keys.
- Commit message: `feat(stats): tags on send and stats by tag`

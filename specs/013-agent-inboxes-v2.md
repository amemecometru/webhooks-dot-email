# Spec 013: Agent inboxes v2 (what makes them better)

Status: ready for implementation
Owner: opencode
Depends on: Spec 010 (agent inboxes, merged to the spec branch but not yet on main), Spec 002 Part C (inbound caps). Spec 004 (attachments) is needed for the attachment fields below and can land after this spec; those fields are nullable until then.

## Goal

An agent that receives mail should get something it can act on safely, and an agent that replies should not become a spam relay. Spec 010 delivers mail. This spec makes the mail useful to an agent and safe to act on.

Four properties, in priority order:

1. **Reply-ready content.** Each message carries the new text the sender wrote, with quoted history and signatures removed, plus the thread it belongs to.
2. **Untrusted by default.** Every inbound body is labelled as external content, so an agent does not follow instructions inside an email as if they came from its operator.
3. **Replies that can't be abused.** An inbox can only reply to addresses that have written to it first. Replies carry correct threading headers.
4. **Reliable and verifiable delivery.** Inbound webhooks are signed and replayable. (Signing is Spec 003. This spec only depends on it.)

## Decisions (do not re-open)

- **Reply-only sending.** An inbox can send to an address only if that address has sent to the same inbox, within `REPLY_WINDOW_DAYS` (default 30). Anything else → `403 { "error": "recipient_not_in_thread" }`. This is the spam-relay guard. Do not add an override.
- **The `from` address of a reply is always the inbox address.** Callers cannot set a different `from`.
- **Reply parsing is best-effort and never destructive.** The raw `text` is always delivered. `reply_text` is an addition, never a replacement.
- **Threading uses standard headers** (`Message-ID`, `In-Reply-To`, `References`). No proprietary thread id is shown to senders. We derive `thread_id` from the root `Message-ID`.
- **No LLM in the parsing path.** Parsing is deterministic rules. An AI pass can come later, behind its own spec and its own price.

## Changes to the inbound payload

Extend the `email.inbound` payload from Spec 010 with these fields. Existing fields keep their names and meanings.

```json
{
  "event": "email.inbound",
  "inbox_id": "ib_...",
  "inbound_id": "inb_...",
  "message_id": "<rfc822-id>",
  "thread_id": "<root-message-id-hash>",
  "in_reply_to": "<rfc822-id>" | null,
  "from": "...",
  "to": "ib_...@webhooks.email",
  "subject": "...",
  "text": "...",
  "reply_text": "...",
  "reply_text_confidence": "high" | "low",
  "content_trust": "external",
  "received_at": "...",
  "attachments": []
}
```

Definitions:

- `message_id`: the `Message-ID` header from the inbound mail, stored as received. If missing, generate `<inb_id@webhooks.email>` and mark nothing else.
- `thread_id`: the first 16 hex characters of SHA-256 over the root `Message-ID`. The root is the first entry in `References`, or `In-Reply-To`, or `message_id` if neither is present. Store `thread_id` on `inbound_emails` so lookups are indexed.
- `reply_text`: the new text only. See "Reply parsing" below.
- `reply_text_confidence`: `high` when a known quote marker was found and cut; `low` when no marker was found and the full text is returned as `reply_text`.
- `content_trust`: always the string `"external"`. This is a constant in v2. It tells agents that `text`, `reply_text`, `subject`, and `from` are written by a third party.
- `attachments`: array, empty until Spec 004 lands. Nullable fields are fine; do not invent attachment data.

## Reply parsing

New module `src/lib/reply-parse.ts`. Pure function, no I/O, fully unit-tested.

`extractReply(text: string): { reply: string; confidence: 'high' | 'low' }`

Rules, applied in order, on the plain-text body:

1. Normalise line endings to `\n`.
2. Find the earliest line matching any of these markers, and cut from that line onward:
   - `^On .+ wrote:$` (also when the line wraps; match the `wrote:` line that closes it)
   - `^-{2,} ?Original Message ?-{2,}$` (case-insensitive)
   - `^From: .+` followed within 3 lines by `^Sent:` or `^Date:`
   - `^>` (a line beginning with `>`), when it follows at least one non-quoted line
   - `^_{5,}$` or `^-{5,}$` on a line by itself
   - `^--\s*$` (the standard signature delimiter), when it is the last such line in the message
3. Trim trailing whitespace and blank lines.
4. If nothing was cut, return the whole text with `confidence: 'low'`.
5. If cutting leaves an empty string, return the whole text with `confidence: 'low'`. Never return empty `reply_text`.

Do not attempt HTML parsing in this spec. Plain text only. HTML-only messages use `html` stripped to text (existing `stripHtml`) before extraction.

## Untrusted content

Every inbound webhook and every API response that returns inbound text sets `content_trust: "external"`. The `GET /api/inboxes/:id/messages` response includes it on each message.

The sandbox viewer (Spec 011) must not label external content as operator content. Add a fixed label above each message body: "From an external sender".

## Reply endpoint

### POST /api/inboxes/:inboxId/reply (authenticated)

Body (strict):

```json
{
  "in_reply_to_inbound_id": "inb_...",
  "text": "...",
  "html": "..."   // optional
}
```

Rules:

1. The inbound message must belong to this inbox (`inbound_emails.inbox_id` matches). Otherwise `404`.
2. The recipient is the original `from` of that inbound message. The caller cannot choose a different recipient.
3. The recipient must have sent to this inbox within `REPLY_WINDOW_DAYS`. Check against `inbound_emails` for this inbox. Otherwise `403 recipient_not_in_thread`.
4. `from` = the inbox address. `subject` = `Re: <original subject>` unless the original already starts with `Re:` (case-insensitive), in which case reuse it.
5. Threading headers: `In-Reply-To` = the original `message_id`; `References` = the original `References` (if any) followed by the original `message_id`.
6. Send through the existing `sendEmail` path (`src/lib/email-service.ts`). Pass the headers through `buildMime` extensions. Header values go through the existing CRLF stripping.
7. Charges: `email.send` at the normal rate, to the inbox owner. Free-plan caps from Spec 011 apply.
8. Response `202`: `{ "message_id": "msg_...", "status": "queued", "thread_id": "..." }`.

Do not add a `to` field. Do not add a `from` field. Do not add a way to send to an arbitrary address from an inbox. A new outbound address is a deliberate future spec, not an option here.

## Per-inbox sender allowlist

Add an optional list to each inbox: `allowed_senders` (JSON array of lowercase addresses or `@domain.com` patterns, max 50).

- If the list is set and non-empty, inbound mail from a sender not on it is stored with `status = 'rejected_sender'`, not fanned out, not charged.
- If unset or empty, all senders are accepted (default).
- `PATCH /api/inboxes/:inboxId` accepts `allowed_senders`. Validate each entry.

This closes the per-sender allowlist gap from the launch plan.

## Schema changes

Add to `src/db/schema.sql` and `src/db/init.ts`. Use the same `PRAGMA table_info` migration approach as Spec 012. Do not catch-and-ignore `ALTER TABLE` errors.

```sql
ALTER TABLE inboxes ADD COLUMN allowed_senders TEXT;            -- JSON array or NULL
ALTER TABLE inbound_emails ADD COLUMN message_id TEXT;
ALTER TABLE inbound_emails ADD COLUMN in_reply_to TEXT;
ALTER TABLE inbound_emails ADD COLUMN thread_id TEXT;
ALTER TABLE inbound_emails ADD COLUMN reply_text TEXT;
ALTER TABLE inbound_emails ADD COLUMN reply_text_confidence TEXT;
CREATE INDEX IF NOT EXISTS idx_inbound_thread ON inbound_emails(inbox_id, thread_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbound_sender_inbox ON inbound_emails(inbox_id, from_email);
```

Existing rows keep NULLs. Reply-allowed checks use `from_email` with the index above.

## Vars

- `REPLY_WINDOW_DAYS` (30) in `wrangler.jsonc`.
- `REPLY_PER_INBOX_PER_HOUR` (60): a per-inbox rate limit on replies, using the Spec 002 `consumeLimit` helper.

## Test plan

Add `suite('agent inboxes v2')` to `test/run-tests.mjs`, plus unit tests for `reply-parse.ts`.

Reply parsing (unit):

1. Gmail-style `On <date> <name> wrote:` cut → `confidence: high`, quote removed.
2. Outlook-style `From:` / `Sent:` block cut → `confidence: high`.
3. `> ` quoted lines after a reply cut → `confidence: high`.
4. `-- ` signature cut when it is the last delimiter.
5. No marker → full text, `confidence: low`.
6. Marker on the first line → full text returned, `confidence: low` (never empty).
7. CRLF input produces the same result as LF input.
8. A line starting with `>` as the very first line does not cut everything.

Inbound (integration):

9. Payload includes `message_id`, `thread_id`, `reply_text`, `reply_text_confidence`, and `content_trust: "external"`.
10. Two messages sharing a root `References` get the same `thread_id`.
11. Missing `Message-ID` → generated id is used and no other field is invented.
12. Allowlist set, sender not on it → `status = 'rejected_sender'`, no webhook, no charge.
13. Allowlist unset → sender accepted.

Reply:

14. Reply to a message in this inbox → 202, `from` is the inbox address, `In-Reply-To` and `References` set correctly.
15. Reply to an address that never wrote to this inbox → 403 `recipient_not_in_thread`, nothing sent.
16. Reply to an address that wrote 31 days ago with a 30-day window → 403.
17. Reply to a message from a different inbox → 404.
18. Subject `Re:` is not doubled.
19. Body containing CRLF cannot inject headers (reuse the existing header injection test).
20. Reply counts toward `email.send` charges to the inbox owner, once.
21. Reply rate limit: 61st reply in an hour → 429, no charge.

Regressions:

22. Spec 010 tests still pass. Spec 002 tests still pass. Do not delete or weaken any.

Run `npm run typecheck && npm test`. Zero failures.

## Out of scope

- Attachments (Spec 004).
- Webhook signing and replay (Spec 003).
- Sending to addresses outside a thread. A deliberate future spec, with its own abuse review.
- AI or LLM-based parsing or summarisation.
- Custom inbox domains.
- Threads as a UI. The API is the product here.

## Risks

- **Reply parsing is heuristic.** Some clients will defeat it. `confidence: low` exists for that reason. Agents must not treat `reply_text` as authoritative when confidence is low.
- **Prompt injection stays possible.** `content_trust: "external"` is a label, not a defence. Agents still need to treat email content as data. Document this clearly in the API docs.
- **Reply abuse depends on the thread check.** If the `from_email` comparison has a bug (case, plus-addressing), the guard fails open. The tests in items 15 and 16 must use mixed-case and plus-addressed senders.

## Definition of done

- All acceptance tests pass, and `npm run typecheck` is clean.
- Reply parsing is a pure module with its own unit tests.
- New vars in `wrangler.jsonc`.
- Migration is idempotent.
- No secrets read or added.
- Commit message: `feat(inboxes): reply-ready parsing, untrusted labelling, thread-only replies`

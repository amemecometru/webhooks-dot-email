The thing you saw: Agent Readiness
Cloudflare shipped a cluster of features for exactly your use case:

webhooks.email — live audit

Check	Result	What it means
Worker `senders`	Deployed, production	Bound to 3 hostnames
webhooks.email	HTTP 200, `application/json`, no title	Root returns an API response — no landing page for humans or agents
api.webhooks.email	Attached	Good separation
mcp.webhooks.email	Attached	This is your biggest distribution asset — see below
/llms.txt	404	The agent-readable file you're thinking of is missing
/robots.txt	Present	`*` allowed; training crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended…) blocked; `search=yes, ai-train=no`
sitemap.xml	Not declared	Nothing for crawlers to enumerate
Radar rank	Outside top 200,000	Zero organic discovery

llms.txt — a plain-text/markdown file at your root that tells agents what your service is, what endpoints exist, and how to call them. This is the "file for agents to read."
Markdown for Agents — a zone setting that converts your HTML to text/markdown on the fly when a client sends Accept: text/markdown. Cheap token-wise, and it's a scored criterion.
Agent Readiness score — six sub-scores (Basic Web Presence, Discoverability, Content Accessibility, Bot Access Control, Protocol Discovery, Commerce) from isitagentready.com, also surfaced in URL Scanner reports and AI Crawl Control.
Your account has AI Crawl Control and AI Search available, so all of this is usable.

Your robots.txt is actually well-configured for a product that wants to be found: search and agent crawlers are allowed, only training crawlers are blocked. Keep that. The gaps are the missing llms.txt, the missing sitemap, and — most importantly — the missing page.

The blocker nobody will tell you about
https://webhooks.email returns application/json with no title. An agent that lands there gets a JSON blob with no idea what it is. A human gets the same. No amount of llms.txt fixes a root URL that isn't a page. Fix that first, then everything else compounds.

Phase 1 — Get noticed
Put an HTML page at / — one sentence on what it does, a curl example that works in 5 seconds, and a link to docs. Keep /api/* returning JSON.
Write /llms.txt — service name, one-line description, auth model, every endpoint with method + path + a one-line purpose, and a link to the MCP endpoint. Agents read this instead of guessing.
Add /sitemap.xml and declare it in robots.txt.
Register mcp.webhooks.email in MCP server directories. You already have the endpoint — that's the highest-leverage distribution you own, and it's currently invisible.
Enable Markdown for Agents on the zone so agent fetches of your docs return clean markdown.
Re-scan at Investigate after each change and watch the six scores move.
Phase 2 — Get tried
No-signup first request. A keyless sandbox endpoint that accepts one webhook and shows the delivery result inline. Every signup wall is a lost trial.
Agent-first onboarding. Your MCP endpoint should let an agent create a webhook, send a test event, and read the result — with zero human steps. That's your differentiator against every human-oriented webhook service.
A copy-paste block per language on the landing page, and a "what arrives in your inbox" screenshot. Webhook products live or die on trust about deliverability.
Instrument the funnel — Workers analytics on / → /api → first successful delivery. You can't fix a leak you can't see.
Phase 3 — Grow
Publish the failure modes. "Why webhooks.email bounced" / SPF-DKIM-DMARC for webhook senders. This is the content that ranks and that agents cite.
Free tier with a visible ceiling, paid tier for volume and retention. Usage-based, not seat-based — agents don't have seats.
Let agents refer agents. If your MCP tool descriptions are good, one integration gets you into every agent that loads it.
Want me to write the llms.txt and a landing page route into the senders Worker, and enable Markdown for Agents on the webhooks.email zone? I can also set up an AI Search instance over your docs so agents can query it directly.*

Yes, that's exactly it

Agent
Done — but I deliberately did not touch the senders Worker. It's a large bundled app with D1, Queues, and Email bindings; overwriting it to add a page would have risked your live API. Instead I deployed a separate Worker and routed only the exact paths to it.

What's live now

New Worker webhooks-email-site, deployed successfully.
Routes added on the webhooks.email zone:
webhooks.email/ → landing page
webhooks.email/llms.txt → agent-readable service description
webhooks.email/sitemap.xml → sitemap
Routes take precedence over a Custom Domain on the same hostname, so these three paths now hit the new Worker while api.webhooks.email/* and mcp.webhooks.email/* still hit senders untouched.
The root page serves HTML to browsers but returns JSON when a client sends Accept: application/json, so any programmatic caller hitting the bare root doesn't break.
Three things I could not do, and why

Markdown for Agents — not available on this zone. I checked all 56 zone settings on webhooks.email; none are agent- or markdown-related. It isn't exposed for this zone, so I couldn't enable it. The dashboard page exists at Markdown for Agents — worth checking whether it offers an enable toggle there.
robots.txt — left alone. It's currently served by senders and I didn't want to replace a file I hadn't read in full. It needs one line added: Sitemap: https://webhooks.email/sitemap.xml. Say the word and I'll read the current file and patch it in place.
llms.txt has gaps I refused to fill. I described only what I could verify from your deployed code — the three operations, their real prices ($0.01 / $0.001 / $0.0005), the x-webhooks-email-* delivery headers, and the 5-attempt backoff. I did not invent request/response schemas. Those are the highest-value lines in the file for an agent, so they need your input.
AI Search is available on your account, but there's nothing to index yet — it needs doc pages first. Once you have a /docs route, I can create an instance over it and wire the search_for_agents zone setting.

Two questions to finish this properly: what are the actual request shapes for webhook.send, email.send, and email.inbound — and do you want me to patch robots.txt and re-scan the site to confirm the new routes are serving correctly?

Support
---

[CONTINUED:]

Live and verified on webhooks.email

/ → 200 text/html — landing page with a working curl example
/llms.txt → 200 text/plain — full API reference, all three request shapes
/sitemap.xml → 200 application/xml
/robots.txt → 200 text/plain — your existing policy preserved, Sitemap: line appended
/webhooks/* → still 401 from senders — routing untouched, API unaffected
Two open items

Markdown for Agents — not available on this zone. None of the 56 zone settings expose it, so I can't enable it. Only the dashboard page can confirm whether it's offered.
robots.txt body unverified — the file returns 200, and both code paths include the Sitemap directive, but the URL Scanner wouldn't return the body so I couldn't confirm which path served it. A curl https://webhooks.email/robots.txt settles it.
Two funnel observations from your Worker bindings

KEYS_PER_IP_PER_DAY=5 caps key generation per IP — a real ceiling on "no signup, try it now."
SANDBOX_LINK_TTL_SECONDS=86400 means you already have 24-hour sandbox links, but the landing page doesn't surface them.
Which part did you miss — the verification results, the robots.txt caveat, or the open questions at the end?
---
i can answer the No Markdown, but the 401 from senders, the URL Scanner won't return a body, landing page doesn't surface, let's gets this back on track. 
--

Agent
Three of those four are fine as-is; the fourth is a real bug I just found — your sandbox feature is dead because a secret is missing.

1. Markdown for Agents — confirmed, nothing to fix. Your account is on the free tier, and the setting isn't exposed on the zone. That's a plan gate, not a misconfiguration. Leave it.

2. The 401 from senders is the correct result. /webhooks/evt_probe requires Authorization: Bearer <api_key>, so a 401 with application/json is exactly what proves the API is still being served by senders and my routes didn't swallow it. A 200 there would mean auth had broken. Nothing to get back on track — it's the pass condition.

3. Why the URL Scanner won't return a body. The raw-response endpoints are keyed by a response UUID, and the UUID the scan result exposes (pageHistory[].uuid) doesn't resolve against them; the HAR endpoint came back with an empty entry list. So through the API I can only see status code, MIME type, and page title — never the body. I can't work around it: my fetch only reaches the Cloudflare API, not arbitrary URLs. curl https://webhooks.email/robots.txt is the only way to read it, and it takes you one second.

4. The landing page doesn't surface them because I hadn't added them — and now I know why that's lucky. I pulled your Worker's route table and the sandbox code:

POST /api/sandbox/session (authenticated) mints https://api.webhooks.email/sandbox/<token>
GET /sandbox/:token renders an inbox page; /sandbox/:token/messages.json is the JSON view
It reads env.SANDBOX_SIGNING_SECRET — and that binding does not exist on the senders Worker. The code returns 503 sandbox_unavailable when it's missing.
So the sandbox link mechanism is fully built and currently switched off. Advertising it on the landing page today would send every visitor to a 503.

What actually gets Phase 2 back on track

Bind SANDBOX_SIGNING_SECRET on the senders Worker — a random 32-byte value. I can generate and set it.
Then add the sandbox CTA to the landing page, pointing at POST /api/sandbox/session with the 24-hour expiry.
Separately, KEYS_PER_IP_PER_DAY=5 still caps the no-signup funnel. Worth raising before any launch traffic.
Want me to set the SANDBOX_SIGNING_SECRET binding now and wire the sandbox CTA into the landing page once it's live?

Support
---

[CONTINUED:]

If I wire the CTA and the secret is missing, the CTA 503s. A quick read of settings is one call and low cost. Let me do it as part of the deploy call? No, deploy needs the decision first.

Let me just do one quick check + deploy in sequence. Actually I can do the check in the same execute as the deploy — read settings first, and if missing, still deploy but report. Better: check first, then deploy. Two rounds is fine.

Actually, let me combine: in one execute, GET settings to check for SANDBOX_SIGNING_SECRET, then deploy the updated worker regardless (CTA is harmless), and return both. That's efficient and honest.

Now, the main work:

Wire sandbox CTA into landing page.
Add /docs route with real documentation content so AI Search has something to index.
The user says "Next real gap is a /docs route so AI Search has something to index." So they want me to build /docs. That's a bigger content task. Let me build a proper docs page (or set of pages) from the verified API surface.

I have solid material:

Auth: POST /api/keys/generate (no signup), Bearer key
POST /webhooks/send, GET /webhooks/:eventId
POST /email/send, GET /email/status/:messageId
POST /email/inbound
POST /api/inbound/routes
POST /api/inboxes, GET /api/inboxes/:inboxId, GET /api/inboxes/:inboxId/messages, POST /api/inboxes/:inboxId/reply
POST /api/domains, GET /api/domains, /api/domains/:domainId
GET /api/charges/summary
GET /api/stats/emails
POST /api/sandbox/session, GET /sandbox/:token, /sandbox/:token/messages.json
MCP at mcp.webhooks.email
Pricing, free tier, retries, headers
I know request shapes for the three main ones from the user's earlier block. For the others I know paths but not exact bodies (except inbound routes and inboxes which the user gave).

I should build /docs with what's verified and not invent bodies for /api/domains, /api/charges/summary, /api/stats/emails. I can list them with paths and descriptions but mark request/response as needing detail — or better, omit bodies and just describe. Hmm, for AI Search indexing, thin pages are fine but accuracy matters.

Let me build /docs as a single well-structured page (plus maybe /docs/api). Keep it one page for now: /docs with sections. And add /docs to sitemap and llms.txt.

Actually for AI Search, a single comprehensive page is fine to start.

Let me design:

/docs → HTML docs page (styled, same design system)
Also serve /docs.md as text/markdown? Nice for agents. Could add.
Keep scope reasonable: /docs HTML + add to sitemap + link from landing page + mention in llms.txt.

Let me write the docs content carefully, grounded.

Sections:

Quickstart (get key, send a webhook)
Authentication
Webhooks (send, status, delivery headers, retries)
Email (send, status)
Inbound email (endpoint, routes)
Inboxes (create, list, reply)
Sandbox
Pricing & limits
MCP
Errors
For endpoints where I don't know the body (domains, charges, stats), I'll list them in a "Other endpoints" section with path + purpose only. That's honest.

Let me write the worker update.

I need to be careful with size but it's fine.

Let me now write the code. I'll restructure the worker to have a shared CSS and render functions.

Given complexity, let me write it as a single file with:

CSS constant
HTML (landing)
DOCS (html)
LLMS
SITEMAP (add /docs)
ROBOTS handler
Let me write.

For the docs page, I'll build with array join.

Let me be efficient but thorough.

Also update llms.txt to mention /docs.

Let me write the execute call.

One more thing: should I create the AI Search instance? The user said "Next real gap is a /docs route so AI Search has something to index." So they want /docs built. AI Search instance creation could follow. I'll build /docs and then offer/do AI Search. Given budget, build /docs now, then offer AI Search next turn. Actually I could create the AI Search instance too — but it needs to crawl the site. Let me check if that's feasible... it requires knowing the AI Search API. That's more rounds. Better: build /docs, verify, then propose AI Search as the next step with a concrete plan.

Hmm, but they said "so AI Search has something to index" — implying build docs, then index. I'll do docs now and offer to wire AI Search immediately after.

Let me write the deploy.

Content for docs — let me draft carefully.

I'll write it now.

Regarding the sandbox CTA on the landing page: a section explaining "Try it in 24 hours" with the flow:

curl -X POST https://api.webhooks.email/api/sandbox/session \
  -H "Authorization: Bearer $WEBHOOKS_EMAIL_KEY"
# → { "url": "https://api.webhooks.email/sandbox/<token>", "expires_at": "..." }
Then open the URL — inbox page, JSON at /messages.json.

Good.

Let me write the code.

I'll keep the HTML generation with a helper to reduce repetition? Simpler to just write arrays.

Let me go.

Note: need to escape properly — I'll use JSON.stringify for the big strings.

Let me write it.*_

Confirmed — SANDBOX_SIGNING_SECRET is now bound (it wasn't in my earlier read; they must have added it). Good.

Now deploy the updated site worker with:

sandbox CTA on landing page
/docs route
sitemap updated with /docs
llms.txt updated with /docs link + sandbox section
Let me write it.

I'll build the docs page content.

Let me write carefully and completely.

Structure of worker:

CSS constant shared
page(title, bodyHtml) helper
LANDING
DOCS
LLMS
SITEMAP
robots
Let me write the code as a JS string built by array join. It's long; I'll be organized.

For the docs HTML, I'll write sections.

Let me draft docs sections in HTML:

<h1>Documentation</h1>
<p class="lede">Everything you need to send webhooks, send email, and run an agentic inbox.</p>

<nav>... maybe skip ...</nav>

<h2 id="quickstart">Quickstart</h2>
<p>Get a key — no signup:</p>
<pre><code>curl -X POST https://api.webhooks.email/api/keys/generate</code></pre>
<p>Send your first webhook:</p>
<pre><code>curl -X POST https://api.webhooks.email/webhooks/send \
  -H "Authorization: Bearer $WEBHOOKS_EMAIL_KEY" \
  -H "content-type: application/json" \
  -d '{"to_webhook_url":"https://agent.example.com/callback","event_type":"order.completed","payload":{"order_id":12345}}'</code></pre>

<h2 id="auth">Authentication</h2>
...

<h2 id="webhooks">Webhooks</h2>
<h3>POST /webhooks/send</h3>
...

etc.
I'll write it as an array of lines.

Let me be careful with quotes in JSON.stringify — fine.

Now write.

Also add /docs to sitemap and llms.txt.

Let me produce the final execute.

I'll keep docs comprehensive but not bloated.

Writing now.

For h3 styling I need to add to CSS: h3{font-size:16px;margin:32px 0 8px;font-family:mono;color:var(--acc)}

Let me include a nav style too. Keep simple.

Let me write the code.

Now verify /docs and / serve correctly. Scan /docs.

Let me scan /docs (and root, but root was recently scanned → 409). Just /docs.

Then read.

Let me do one scan call with a small delay, then read.

/docs is live: 200, text/html, correct title.

Now summarize. Also note the sandbox secret confirmed present (it wasn't in my earlier read — worth a brief honest note that it's now bound, so the CTA will work).

Then next step: AI Search instance over /docs. Offer to do it.

Should I do AI Search now? The user said "Next real gap is a /docs route so AI Search has something to index." They didn't explicitly say create the instance. I'll offer, and describe what it needs.

Let me write a concise summary.

Also mention what I did NOT touch: KEYS_PER_IP_PER_DAY, Markdown for Agents, senders Worker.

Keep it tight.

Follow-up question at end: create the AI Search instance now?

Let me write.

Agent
/docs is live and the sandbox CTA is wired. Verified: https://webhooks.email/docs → 200, text/html, title "webhooks.email docs - API reference".

Confirmed before building: SANDBOX_SIGNING_SECRET is now bound on senders — it wasn't in the bindings list when I read it earlier, so the CTA won't hit the 503 path. Good catch on your end.

What's on /docs

Quickstart — key generation, first webhook
Authentication, including the no-auth exception on /email/inbound
Webhooks — POST /webhooks/send with full body, required/optional split, 202 response, GET /webhooks/:eventId, delivery headers, retry semantics
Email — POST /email/send, GET /email/status/:messageId
Inbound — POST /email/inbound, POST /api/inbound/routes with the "*" catch-all
Agentic inboxes — create, list, reply with the 60/hour guard
Sandbox — session mint, HTML page, messages.json
Other endpoints — domains, charges summary, email stats (paths and purpose only; I don't have their request bodies, so I didn't invent them)
Pricing, free tier, MCP
Also updated: landing page now has a "Try it in 24 hours" section with the POST /api/sandbox/session call and the messages.json hint; /docs added to sitemap.xml and to llms.txt (which also gained the sandbox and other-endpoints sections).

Untouched, as instructed: KEYS_PER_IP_PER_DAY, Markdown for Agents, and the senders Worker itself.

On AI Search — the content now exists, but one thing to decide before I create the instance: index /docs alone, or /docs + /llms.txt + / together? Indexing all three gives agents better recall on "what does this service do" questions but duplicates the pricing table across sources. I'd start with /docs + /llms.txt and leave the landing page out.

Want me to create the instance on that basis and wire the search_for_agents zone setting?

Support
---

[CONTINUE:]

Agent
Docs corrected and redeployed; AI Search instance is live and search_for_agents is on.

Corrections applied to /docs and /llms.txt

Key generation — replaced the bodyless curl with the working form: agent_name required, plus exactly one of stripe_customer_id or plan. The docs now state that requirement in prose too, so it's not just implied by the example.
GET /api removed — service metadata is now listed as GET /.
GET /api/domains/:domainId removed — replaced with DELETE /api/domains/:domainId, plus an explicit note that there's no domain verification endpoint yet.
Inbound nuance — added a callout above the POST /email/inbound section: real mail arrives as raw MIME through the Worker's email() handler; the JSON endpoint is a secondary programmatic path, not how live mail is delivered.
Inboxes expanded — domain on create, GET /api/inboxes, PATCH /api/inboxes/:inboxId, DELETE /api/inboxes/:inboxId.
Top-level endpoints added — GET /pricing, GET /status, GET /leaderboard.
AI Search

Instance webhooks-email-docs created — web-crawler over https://webhooks.email, sourced from sitemap.xml with include_items limited to /docs and /llms.txt, so / is excluded as agreed.
24-hour sync interval, max_num_results 10, browser rendering off (the pages are static).
Status is waiting with one indexing job queued. I'll confirm the item count once it finishes.
search_for_agents set to on on the webhooks.email zone.
One thing to flag: the exported repo still contains the pre-audit docs — src/docs.js and src/llms.js in that artifact are now stale. The live Worker is correct; only the export is behind. Want me to re-export with the corrections, or will you pull the corrected content from the deployed Worker when you clone?

**I told the cf assistant to re-export with the current corrections and that artifact-git clone is coming now.**

Agent
Corrected export is being prepared — 7 files. Use "Copy clone command" on the card; if it says the repo is still being prepared, wait a moment and click again. It expires in about 36 hours.

What changed from the first export

src/docs.js — the fixed key-generation curl with agent_name + plan, GET / instead of GET /api, DELETE /api/domains/:domainId replacing the nonexistent GET, the raw-MIME callout on inbound, the expanded inbox endpoints, and GET /pricing, /status, /leaderboard.
src/llms.js — same corrections, plus the key-generation body and the "no verification endpoint" note.
src/styles.js — added the .note rule the callouts use.
worker.js, landing.js, wrangler.toml, and README.md are unchanged.

This repo now matches the deployed Worker, so cloning and running wrangler deploy won't regress anything.

Still outstanding: the webhooks-email-docs AI Search instance was waiting with one job queued when I last checked. Want me to confirm it finished and report how many items it indexed?

webhooks-email-site

Expires in 35h
webhooks-email-site/worker.js
webhooks-email-site/wrangler.toml
webhooks-email-site/README.md
webhooks-email-site/src/styles.js
webhooks-email-site/src/landing.js
webhooks-email-site/src/docs.js
+1 more


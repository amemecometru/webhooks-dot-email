Line item	Included	Overage rate	Monthly cost
Workers Paid plan	$5/mo minimum	—	$5.00
Workers requests	10M / mo	$0.30 / million	$0.00
CPU time	30M ms / mo	$0.02 / million ms	$0.00
Inbound email (Email Routing)	Unlimited	$0 — always free	$0.00
Outbound email (Email Sending)	3,000 / mo account-wide	$0.35 / 1,000	$33.95
Queues (webhook fan-out)	1M ops / mo	$0.40 / million ops	$0.20
D1	25B reads, 50M writes, 5GB	$0.001/M reads	~$0.00
Total			~$39 / mo

At $9/mo × 100 customers = $900 MRR against ~$39 COGS → ~96% gross margin. The economics are good, but note where the money goes:

Inbound is free and unlimited. Email Routing has no per-message charge on either plan. Your inbox product is ~100% margin.
Outbound is ~99% of your variable cost. Email Sending is $0.35/1,000 after 3,000/month.
The 3,000 included sends are per account, not per customer. So a "3,000 sends included" allowance costs you about $1.04 per customer per month once you're past the first one. That's 11.5% of a $9 plan — acceptable, but it's a real number, not free.
On your $0.40–$0.80/1k send price: $0.40/1k leaves you $0.05/1k — a 12.5% margin, which is reselling at near cost. $0.80/1k leaves $0.45/1k, a 56% margin. If you want to compete on send price you're competing with Cloudflare's own published $0.35/1k, and you can't win that. Price the inbox and the domain, not the send. $9/mo including unlimited inbound + 3,000 outbound + one managed subdomain, with overage at $0.80/1k, is defensible and keeps you positive on every account.

4. Free tier comps
Resend — 3,000/mo (100/day)
Mailgun — 100/day
Postmark — 100/mo
SendGrid — 100/day for 60 days
SES — none
Your current vars are FREE_INBOXES_MAX: 3, FREE_SEND_PER_MONTH: 100, FREE_INBOUND_PER_DAY: 100. That's stingier than comps on sends (100/mo vs Resend's 3,000/mo) and roughly in line on inbound. Since inbound costs you nothing, the free tier should lean hard on inbound and stay tight on sends — which is what you've done. One managed subdomain free is normal, not generous.

On naming: don't do acme001. Sequential names are enumerable, leak your customer count, and invite squatting. Use the same random scheme as your inboxes (ib_ + 20 base32), e.g. k7f2m.webhooks.email.

Which do you want first — should I rewrite spec 014 around the zone-per-customer model (the only shape that survives the 30-domain cap), or start the safe code half (inboxes.domain + one inboxAddress() helper replacing the three hardcoded @webhooks.email sites)?

Support
Type @ to tag a resource or ? for shortcuts


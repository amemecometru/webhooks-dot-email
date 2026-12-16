DNS records

[ Type:MX ]
Hostname             webhooks.email
Priority             20
Value:               route1.mx.cloudflare.net.
unlocked
``

[ Type:MX ]
Hostname             webhooks.email 
Priority             44
Value                route2.mx.cloudflare.net.
unlocked
``

[ Type:MX ]
Hostname              webhooks.email
Priority              12
Value                 route3.mx.cloudflare.net.
unlocked
``

[ Type:TXT ]
Hostname              cf2024-1._domainkey.webhooks.email
Value                 "v=DKIM1; h=sha256; k=rsa; p=MIIBIjANBgk
                      qhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAiweykoi
                      +o48IOGuP7GR3X0MOExCUDY/BCRHoWBnh3rChl7Wh
                      dyCxW3jgq1daEjPPqoi7sJvdg5hEQVsgVRQP4DcnQDVjGMbASQtrY4WmB1VebF+RPJB2ECPsEDTpeiI5ZyUAwJaVX7r6bznU67g7LvFq35yIo4sdlmtZGV+i0H4cpYH9+3JJ78km4KXwaf9xUJCWF6nxeD+qG6Fyruw1Qlbds2r85U9dkNDVAS3gioCvELryh1TxKGiVTkg4wqHTyHfWsp7KD3WQHYJn0RyfJJu6YEmL77zonn7p2SRMvTMP3ZEXibnC9gz3nnhR6wcYL8Q7zXypKTMD58bTixDSJwIDAQAB"
unlocked

[ Type:TXT ]
Hostname              webhooks.email
Value                 "v=spf1 include:_spf.mx.cloudflare.net ~all"
unlocked


[ Subdomains ]
mcp.webhooks.email
Status:    Enabled
DNS records:Locked

DNS records for mcp.webhooks.email

[ Type:MX ]
Hostname           mcp.webhooks.email
Priority           20
Value              route1.mx.cloudflare.net.
Locked

[ Type:MX ]
Hostname           mcp.webhooks.email
Priority           44
Value              route2.mx.cloudflare.net.
unlocked

[ Type:MX ]
Hostname           mcp.webhooks.email
Priority           12
Value              route3.mx.cloudflare.net.
unlocked

[Type:TXT]
Hostname           mcp.webhooks.email
Value              "v=spf1 include:_spf.mx.cloudflare.net ~all"
Locked
```

[ FORWARD w/ CUSTOM HEADERS: (Email-workers) ]
export default {
	async email(message, env, ctx): Promise<void> {
		// Create custom headers
		const customHeaders = new Headers();
		customHeaders.set("X-Processed-By", "Email-Worker");
		customHeaders.set("X-Processing-Time", new Date().toISOString());
		customHeaders.set("X-Original-Recipient", message.to);
		customHeaders.set("X-Spam-Score", "0.1"); // Example spam score

		// Forward with custom headers
		await message.forward("processed@example.com", customHeaders);
	},
};

[ Reply to emails ]
Send automatic replies with message.reply(). Replies built this way are threaded with the original message and pass through the same SMTP session, so they preserve the original Message-ID chain.

Replies through the Workers API must satisfy the following requirements, otherwise reply() throws an exception:

The incoming email must have a valid DMARC result.
An email can only be replied to once per EmailMessage event.
The recipient in the reply must match the sender of the incoming email.
The outgoing sender domain must match the domain that received the email.
The reply is rejected if the incoming email has more than 100 entries in its References header, to prevent reply loops and abuse.
The reply payload is an EmailMessage built from a raw MIME string. The examples below use mimetext ↗︎ to build the MIME body. The mimetext package requires the nodejs_compat compatibility flag.

[ Simple auto-reply ]
import { EmailMessage } from "cloudflare:email";
import { createMimeMessage } from "mimetext";

export default {
	async email(message, env, ctx): Promise<void> {
		const subject = message.headers.get("subject") || "";
		const messageId = message.headers.get("Message-ID");

		const reply = createMimeMessage();
		if (messageId) {
			reply.setHeader("In-Reply-To", messageId);
			reply.setHeader("References", messageId);
		}
		reply.setSender(message.to);
		reply.setRecipient(message.from);
		reply.setSubject(`Re: ${subject}`);
		reply.addMessage({
			contentType: "text/plain",
			data: "Thank you for your message. We have received your email and will respond shortly.",
		});
		reply.addMessage({
			contentType: "text/html",
			data: "<h1>Thank you for your message</h1><p>We have received your email and will respond shortly.</p>",
		});

		await message.reply(
			new EmailMessage(message.to, message.from, reply.asRaw()),
		);

		// Also forward to human team
		await message.forward("team@example.com");
	},
};

[ Smart auto-reply ]
import { EmailMessage } from "cloudflare:email";
import { createMimeMessage } from "mimetext";

export default {
	async email(message, env, ctx): Promise<void> {
		const sender = message.from;
		const recipient = message.to;
		const subject = message.headers.get("subject") || "";
		const messageId = message.headers.get("Message-ID");

		// Don't reply to automated emails
		if (
			sender.includes("noreply") ||
			sender.includes("no-reply") ||
			subject.toLowerCase().includes("automated")
		) {
			await message.forward("team@example.com");
			return;
		}

		// Customized auto-reply based on recipient
		let html = "";

		if (recipient.includes("support@")) {
			html = `
                <h1>Support Request Received</h1>
                <p>Thank you for contacting support. Your request has been assigned ticket #${Date.now()}.</p>
                <p>Expected response time: 2-4 hours during business hours.</p>
            `;
		} else if (recipient.includes("sales@")) {
			html = `
                <h1>Sales Inquiry Received</h1>
                <p>Thank you for your interest in our products.</p>
                <p>A sales representative will contact you within 24 hours.</p>
            `;
		} else {
			html = `
                <h1>Message Received</h1>
                <p>Thank you for your message. We will respond within 2 business days.</p>
            `;
		}

		const reply = createMimeMessage();
		if (messageId) {
			reply.setHeader("In-Reply-To", messageId);
			reply.setHeader("References", messageId);
		}
		reply.setSender(recipient);
		reply.setRecipient(sender);
		reply.setSubject(`Re: ${subject}`);
		reply.addMessage({
			contentType: "text/plain",
			data: html.replace(/<[^>]*>/g, ""),
		});
		reply.addMessage({ contentType: "text/html", data: html });

		await message.reply(new EmailMessage(recipient, sender, reply.asRaw()));

		// Forward to appropriate team
		await message.forward("team@example.com");
	},
};
```



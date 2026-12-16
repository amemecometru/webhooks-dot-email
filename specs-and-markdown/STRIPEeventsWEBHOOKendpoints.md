# API keys

Use API keys to authenticate API requests.

Stripe uses API keys to authenticate requests from your integration and determine which Stripe resources it can access. Choose the key type that matches where your code runs and grant server-side keys only the permissions your integration needs.

Use the [API keys](https://dashboard.stripe.com/apikeys) page in the Dashboard to create, reveal, expire, and rotate keys for the account or sandbox you’re viewing. This guide covers keys used with the Stripe API. To learn about API v2 endpoints, behavior, and testing, see the [API v2 overview](https://docs.stripe.com/api-v2-overview.md).

If a request doesn’t include a valid key, Stripe returns an [invalid request error](https://docs.stripe.com/error-handling.md#invalid-request-errors). If a request includes an expired key, Stripe returns an [authentication error](https://docs.stripe.com/error-handling.md#authentication-errors). Use [Workbench request logs](https://docs.stripe.com/workbench.md) to inspect API requests and troubleshoot errors.

> #### If you're new to Stripe
> 
> - **Keep your business safe:** Read our [best practices](https://docs.stripe.com/keys-best-practices.md) for managing keys.
> - **Build and test**: Create or select a [sandbox](https://docs.stripe.com/sandboxes.md) and use its test keys. For new integrations, use a separate general sandbox so settings and data remain isolated from live mode. Sandbox keys start with `pk_test_` for publishable keys, `rk_test_` for restricted keys, and `sk_test_` for secret keys.
> - **When you’re ready to accept real payments**: [Switch to your live mode keys](https://docs.stripe.com/keys.md#switch-to-live-mode), which start with `pk_live_`, `rk_live_`, and `sk_live_`.
> - **If you need to find a webhook signing secret**: Webhook secrets are separate from API keys. Find them in the [Webhooks](https://dashboard.stripe.com/webhooks) section of the Dashboard under each webhook endpoint.

## Key types 

Stripe supports the following API key types:

| Type | Safe to expose | Description |
| --- | --- | --- |
| Publishable API key `pk_...` | Yes | API key for Stripe.js, Elements, and mobile SDKs. It can identify your account and create tokens or PaymentMethods from payment details, but it can’t perform sensitive operations such as creating charges or reading account data. You can include it in front-end code or applications you distribute. |
| Restricted API key (RAK) `rk_...` | No | API key with permissions you control. Limit the damage to your business that a fraudulent actor could cause if they obtained your key. Create as many RAKs as you want and assign them to different parts of your application. Stripe Apps can also use [RAK authentication](https://docs.stripe.com/stripe-apps/api-authentication/rak.md) to generate a permissioned key when a user installs an app. [This guide](https://docs.stripe.com/keys/restricted-api-keys.md) explains how to configure and use RAKs. |
| Secret API key `sk_...` | No | API key that has unrestricted permissions on all Stripe APIs. Because you can’t limit their permissions, we don’t recommend using secret keys for new use cases, and for existing integrations, we recommend migrating secret key usage to RAKs. |
| Organization API key `sk_org_...` | No | API key that works at the organization level. Same as account-level restricted or secret keys, but operates at the [organization](https://docs.stripe.com/get-started/account/orgs.md) level to manage multiple Stripe accounts at once. [This guide](https://docs.stripe.com/keys/organization-api-keys.md) explains how to configure and use organization API keys. |

We also support [managed API keys](https://docs.stripe.com/keys/managed-api-keys.md) issued by certain hosting platforms. Managed keys are secret API keys that a hosting platform delivers directly to your hosted applications. You don’t need to handle managed keys directly; your hosting provider issues and rotates them for you.

> #### Webhook signing secrets
> 
> Webhook signing secrets aren’t API keys—they’re per-webhook secrets that your webhook receiver uses to authenticate that webhooks actually came from Stripe. You can find the signing secret for each webhook endpoint in the [Webhooks](https://dashboard.stripe.com/webhooks) section of the Dashboard.

You’re responsible for managing your API keys safely. Read our guide to [best practices for protecting API keys](https://docs.stripe.com/keys-best-practices.md).

### Sandbox versus live mode 

All Stripe API requests occur in either a *sandbox* (A sandbox is an isolated test environment that allows you to test Stripe functionality in your account without affecting your live integration. Use sandboxes to safely experiment with new features and changes) or *live mode* (Use this mode when you’re ready to launch your app. Card networks or payment providers process payments). You can use a sandbox to test your integration and access test data, and live mode to access actual account data. Each mode has its own set of API keys, and objects in one mode aren’t accessible to the other. For example, a sandbox [product object](https://docs.stripe.com/api/products/object.md) can’t be part of a live mode payment.

| Type | When to use | Objects | How to use | Considerations |
| --- | --- | --- | --- | --- |
| Sandboxes | Use a sandbox, and its associated test API keys, as you build your integration. In a sandbox, card networks and payment providers don’t process payments. | API calls return simulated objects. For example, you can retrieve and use test [Customer](https://docs.stripe.com/api/customers/object.md), [PaymentIntent](https://docs.stripe.com/api/payment_intents/object.md), [Refund](https://docs.stripe.com/api/refunds/object.md), and [Subscription](https://docs.stripe.com/api/subscriptions/object.md) objects. | Use [test credit cards and accounts](https://docs.stripe.com/testing.md#cards). You can’t accept real payment methods or work with real accounts. | [Identity](https://docs.stripe.com/identity.md) doesn’t perform any verification checks. Also, Connect [account objects](https://docs.stripe.com/api/accounts/object.md) don’t return sensitive fields. |
| Live mode | Use live mode, and its associated live API keys, when you’re ready to launch your integration and accept real money. In live mode, card networks and payment providers do process payments. | API calls return real objects. For example, you can retrieve and use real [Customer](https://docs.stripe.com/api/customers/object.md), [PaymentIntent](https://docs.stripe.com/api/payment_intents/object.md), [Refund](https://docs.stripe.com/api/refunds/object.md), and [Subscription](https://docs.stripe.com/api/subscriptions/object.md) objects. | Accept real credit cards and work with customer accounts. You can accept actual payment authorizations, charges, and captures for credit cards and accounts. | Disputes have a more nuanced flow and a simpler [testing process](https://docs.stripe.com/testing.md#disputes). Also, some [payment methods](https://docs.stripe.com/payments/payment-methods.md) have a more nuanced flow and require more steps. |

### API keys for autonomous agents 

When you create a restricted API key, you can tag it as belonging to an autonomous agent, an AI system that operates independently to complete tasks such as processing refunds or managing subscriptions. To tag a key as an agent key, select **Authorizing agent access to your account** when Stripe prompts you for the key’s intended use during creation.

Agent-tagged keys work the same as other restricted API keys for authentication and permissions.

The difference is in governance: agent-tagged keys are automatically subject to [approval rules](https://docs.stripe.com/account/approvals.md), which require a designated reviewer to approve sensitive actions before they take effect. Stripe provides a set of default rules when you create your first agent-tagged key. These rules cover high-risk actions such as payouts, refunds, and account configuration changes.

This is the recommended way to give autonomous agents access to your Stripe account. The approval rules act as a safeguard against agent mistakes, unexpected behavior, and hallucinations—giving you visibility and control without blocking agents from doing their jobs.

## Protect your keys 

Only publishable keys are safe to expose outside your application’s backend. You’re responsible for protecting other Stripe API keys, including restricted API keys. To protect your keys:

- Store sensitive keys in a secrets vault provided by your hosting platform. [This blog post](https://stripe.dev/blog/securing-stripe-api-keys-aws-automatic-rotation) offers an example. If you can’t use a secrets vault, use environment variables to provide keys to your backend applications.
- Don’t put keys in source code or configuration files checked into version control.
- Configure [access policies](https://docs.stripe.com/keys.md#access-policies) so keys can only be used from your known servers.
- [Rotate keys](https://docs.stripe.com/keys.md#rolling-keys) when team members with access to the keys leave your organization.
- Don’t share keys over email, chat, or other unencrypted channels.

For a comprehensive guide, see [best practices for managing secret API keys](https://docs.stripe.com/keys-best-practices.md). We also maintain [a library of skills](https://github.com/stripe/ai/tree/main/skills) to help AI agents follow these best practices.

## Manage your API keys

The following sections describe how to create and manage keys on the API keys page.

#### Create a restricted API key 

Use [restricted API keys](https://docs.stripe.com/keys/restricted-api-keys.md) (RAKs) for most use cases. You can use a RAK to assign the exact permissions your integration needs, which can help reduce the damage a fraudulent actor could cause to your business if they obtained your key.

- Follow the instructions on [Restricted API Keys](https://docs.stripe.com/keys/restricted-api-keys.md) to create a RAK, configure its permissions, and migrate from secret keys.

#### Create a secret API key 

Create an unrestricted secret API key only when your integration requires access to all Stripe APIs and resources without restriction. If a fraudulent actor obtains your secret key, they can harm your business. We recommend using RAKs instead.

1. On the [API keys](https://dashboard.stripe.com/apikeys) page, click **Create secret key**.
2. In the dialog, enter the verification code that we send you by email or text message. If the dialog doesn’t continue automatically, click **Continue**.
3. Enter a name in the **Key name** field, then click **Create**.
4. Click the key value to copy it.
5. Save the key value. You can’t retrieve it later.
6. In the **Add a note** field, enter the location where you saved the key, then click **Done**.

### Reveal an API key 

When you create a secret key in live mode, Stripe displays it one time before you save it. Copy the key before you save it because you can’t reveal it later. We can’t recover keys that you’ve forgotten or lost access to. If you lose a key, rotate or delete it and create another. In live mode, you can reveal only API keys that Stripe creates for you, such as a default secret key or a key generated by a scheduled rotation. In sandbox mode, you can always see all of your API keys, including restricted and secret keys. Publishable API keys aren’t sensitive, so we show them by default and you don’t need to do anything to reveal them.

> Store sensitive keys in a place where you won’t lose them, such as a secrets vault provided by your platform. Don’t put keys in your application’s code.

**Reveal a RAK in live mode**

You can reveal only live-mode RAKs that we created for you. If you create a RAK yourself, you can’t reveal it after you’ve seen it once.

1. On the [API keys](https://dashboard.stripe.com/apikeys) page in live mode, in the **Restricted keys** list, click **Reveal live key** for the key you want to reveal.
2. Click the key value to copy it.
3. Save the key value in your platform’s [secrets vault](https://docs.stripe.com/keys-best-practices.md#use-a-secrets-vault). If your platform doesn’t provide one, use an environment variable.
4. Click **Hide live key**.

**Reveal a secret API key in live mode**

You can reveal only live-mode secret keys that we created for you. If you create a secret key yourself, you can’t reveal it after you’ve seen it once.

1. On the [API keys](https://dashboard.stripe.com/apikeys) page in live mode, in the **Standard keys** list, click **Reveal live key** for the key you want to reveal.
2. Click the key value to copy it.
3. Save the key value in your platform’s [secrets vault](https://docs.stripe.com/keys-best-practices.md#use-a-secrets-vault). If your platform doesn’t provide one, use an environment variable.
4. Click **Hide live key**.
5. Click the overflow menu (⋯), then select **Edit key** for the key you want to add a note to.
6. In the **Note** field, enter the location where you saved the key, then click **Save**.

### Limit an API key to certain IP addresses 

[Access policies](https://docs.stripe.com/keys.md#access-policies) have replaced IP address restrictions. Use policies, not restrictions.

### Change an API key’s name or note 

1. On the [API keys](https://dashboard.stripe.com/apikeys) page, click the overflow menu (⋯) for the key you want to change.
2. Select **Edit key**.
3. Do the following:
   - To change the name, enter a new name in the **Key name** field.
   - To change the note text, enter the new note text in the **Note** field.
4. Click **Save**.

### Expire an API key 

If you expire a secret API key or a restricted API key, you must create a new one and update any code that uses the expired key. Code that uses the expired key can no longer make API calls.

> You can’t expire a publishable key.

1. On the [API keys](https://dashboard.stripe.com/apikeys) page, in the **Restricted keys** or **Standard keys** list, click the overflow menu (⋯) for the key you want to expire.
2. Select **Expire key**.
3. In the dialog, click **Expire key**. If you no longer want to expire the key, click **Cancel**.

### Rotate an API key 

Rotating an API key revokes it and generates a replacement key that’s ready to use immediately. You can also schedule an API key to rotate after a certain time. The replacement key is named as follows:

- The replacement publishable key name is always `Publishable key`.
- The replacement secret key name is always `Secret key`.
- The replacement restricted key name is the same as the rotated key.

You can rename a secret or restricted API key by editing the key.

Rotate an API key in scenarios such as:

- If you lose a secret or restricted API key in live mode, and you can’t recover it from the Dashboard.
- If a secret or restricted API key is compromised, and you need to revoke it to block any potentially malicious API requests that might use the key.
- If a team member with access to the key leaves your organization or changes roles.
- If your policy requires rotating keys at certain intervals.

#### Rotate safely to avoid downtime

To avoid downtime during key rotation:

1. **Use the grace period**: When you rotate a key in the Dashboard, both the old and new keys work for up to 7 days. This lets you migrate gradually without downtime. If you need more than 7 days, create a new key manually, migrate to it, then expire the old one when you’re done.
2. **Roll out gradually**: If possible, use the new key from a small subset of your servers or services first, and watch your server logs for errors before deploying further.
3. **Monitor before revoking**: Before the old key expires, [check its request logs](https://docs.stripe.com/keys.md#view-request-logs), and expire it only after its request volume has been at zero for a few hours or days.

#### Rotate an API key in the Dashboard

1. On the [API keys](https://dashboard.stripe.com/apikeys) page, click the overflow menu (⋯) for the key you want to rotate.
2. Select **Rotate key**.
3. Select an expiration date from the **Expiration** dropdown. If you choose **Now**, the old key is deleted. If you specify a time, the remaining time until the key expires displays below the key name.
4. Click **Rotate API key**.
5. Click the key value to copy it.
6. Save the key value. You can’t retrieve it later.
7. In the **Add a note** field, enter the location where you saved the key, then click **Save** or **Done**.

### Restore an API key’s access 

An API key might have its access limited if it hasn’t been used to create transfers, payouts, or update payout destinations for over 180 days. You can’t use a limited access key to create payouts and transfers or to create payout destinations. You can restore access to use the key normally or to perform a blocked action.

#### Restore access for an API key

1. On the [API keys](https://dashboard.stripe.com/apikeys) page, click the overflow menu (⋯) for the key you want to restore.
2. Select **Restore access**.
3. Click **Restore**.

## View API request logs for a key 

To [open the API request logs](https://docs.stripe.com/workbench/overview.md#request-logs), click the overflow menu (⋯) for any key, then select **View request logs**. Opening the logs redirects you to Workbench in the Stripe Dashboard.

## Switch to live mode 

When you’re ready to accept real payments, use live mode API keys instead of sandbox keys. On the [API keys](https://dashboard.stripe.com/apikeys) page, toggle from **sandbox mode** to **live mode**. The page now shows your live mode API keys.

> #### Complete go-live checklist
> 
> Switching API keys is only one step. Review the full [go-live checklist](https://docs.stripe.com/get-started/checklist/go-live.md) to make sure your integration is production ready.

### Publishable keys (client-side)

Copy your **live mode publishable key** (starts with `pk_live_`) and replace the `pk_test_` key in your client-side code. It’s safe to embed this key in your code or apps.

### Restricted or secret API keys (server-side)

Server-side API keys are sensitive, so review our [best practices for managing secret API keys](https://docs.stripe.com/keys-best-practices.md). We recommend generating [restricted API keys](https://docs.stripe.com/keys/restricted-api-keys.md) for your server-side code to limit the damage to your business if your keys are ever exposed or compromised.

1. Before you start using a live mode key in your backend application, remove any hardcoded API keys from your code. Instead, use a [secrets vault](https://docs.stripe.com/keys-best-practices.md#use-a-secrets-vault) to supply the sandbox key, and confirm that your application still works. If your platform doesn’t provide a secrets vault, you can use an environment variable.
2. [Reveal](https://docs.stripe.com/keys.md#reveal-an-api-key) and copy your **live mode keys** (which start with `rk_live_` or `sk_live_`). Store the key value securely in your server environment.
3. Configure your server environment to supply live mode keys instead of sandbox keys to your application.

#### Webhook signing keys (server-side)

If you use webhooks, update each webhook endpoint’s URL and copy the new **signing secret** from the [Webhooks](https://dashboard.stripe.com/webhooks) section of the Dashboard.

## Access policies

You can restrict access to a key by attaching an access policy to it. If someone attempts a request using a key they can’t access, Stripe blocks the request and notifies you.

Stripe recommends configuring access policies on all live mode keys. That notifies you of any unauthorized access, so you can rotate the keys accordingly.

You can manage access by assigning different policies to different keys. For example, you can distinguish between staging and production environments by assigning different policies to their respective keys.

### Access policy types

Stripe supports the following types of access policies:

- **IP addresses**: Restrict access to one or more specific IPv4 addresses or CIDR ranges. Use this approach if your servers have fixed IP addresses.
- **Advanced**: Restrict access by Autonomous System Number (ASN), country, and common threat categories. If you’re dynamically scaling, you can provide access to your cloud provider using the ASN and country.

An advanced access policy can use any combination of the following rules:

- **ASNs to allow**: Requests from specified ASNs are allowed; all others are blocked.
- **Countries**: Requests from specified countries are allowed; all others are blocked.
- **Sources**: Requests from selected sources are blocked. You can select the following sources:
  - **Anonymous VPNs**: Third-party VPN services sold for privacy and anonymity (not including corporate VPNs). Consider blocking these if you don’t use VPNs to access the Stripe API.
  - **Public proxies**: Open proxy servers from public lists. Consider blocking these if you don’t use public proxies to access the Stripe API.
  - **Residential proxies**: Proxies associated with residential ISPs. Consider blocking these if you don’t use residential ISPs to access the Stripe API.
  - **Tor exit nodes**: Traffic from the Tor network. Consider blocking these if you don’t access the Stripe API over Tor.

Selecting multiple rules combines them using AND logic. For example, if you allow ASN 16509 (Amazon), allow the United States, and block Tor exit nodes, then the policy only allows requests from AWS IPs in the US that are not known to be Tor exit nodes. It blocks all other requests.

### Create an access policy

To create an access policy, go to the [Access policies](https://dashboard.stripe.com/api-access-policies) page in your Dashboard and follow these steps:

1. Click **+ Create policy**.
2. Enter a name (for example, “Production servers”) and an optional description.
3. Select **IP addresses** or **Advanced**.
4. Depending on the selected type, configure the policy:
   - **IP addresses:** Enter one or more valid public IPv4 addresses or CIDR ranges. For example, `192.0.2.0/24` covers the range 192.0.2.0–192.0.2.255.
   - **Advanced:** Specify any combination of ASNs to allow, countries to allow, and sources to block, as described in [Access policy types](https://docs.stripe.com/keys.md#access-policy-types).
5. Click **Next**.
6. Review the policy details, then click **Create policy**.
7. If prompted to authenticate, follow the on-screen instructions.

If the creation succeeded, the new policy appears in the list.

### Apply or remove an access policy

To apply an access policy to an API key, go to the [API keys](https://dashboard.stripe.com/apikeys) page in your Dashboard and follow these steps:

1. In the **Standard keys** or **Restricted keys** list, find the key you want to update and open its overflow menu (⋯).
2. Select **Manage access policy**.
3. In the **Access policy** dropdown, select the policy you want.
4. Review the details of the selected policy, then click **Save**.
5. If prompted to authenticate, follow the on-screen instructions.

To remove an access policy from a key, go to the [API keys](https://dashboard.stripe.com/apikeys) page in your Dashboard and follow these steps:

1. In the **Standard keys** or **Restricted keys** list, find the key you want to update and open its overflow menu (⋯).
2. Select **Manage access policy**.
3. In the **Access policy** dropdown, select **None**.
4. Click **Save**.

### Update an access policy

To make changes to an access policy, go to the [Access policies](https://dashboard.stripe.com/api-access-policies) page in your Dashboard and follow these steps:

1. Find the policy you want to change, and open its overflow menu (⋯).
2. Select **Edit policy**.
3. Update the policy options as described in [Create an access policy](https://docs.stripe.com/keys.md#create-an-access-policy), then click **Next**.
4. Review the policy details, then click **Save**.
5. If prompted to authenticate, follow the on-screen instructions.

When you update an access policy, the changes apply immediately to all API keys it’s assigned to.

### Delete an access policy

To delete an access policy, go to the [Access policies](https://dashboard.stripe.com/api-access-policies) page in your Dashboard and follow these steps:

1. Find the policy you want to delete and open its overflow menu (⋯).
2. Select **Delete policy**.
3. Review the confirmation dialog to understand the impact, then click **Delete policy**.

Deleting an access policy immediately removes it from all API keys it was applied to. Those keys allow requests from any source until you apply another policy to them.

## See also

- [Best practices for managing secret API keys](https://docs.stripe.com/keys-best-practices.md)
- [Protecting against compromised API keys](https://support.stripe.com/questions/protecting-against-compromised-api-keys)
- [Why does my API key have limited access](https://support.stripe.com/questions/why-does-my-api-key-have-limited-access)
- [Test your integration](https://docs.stripe.com/testing.md)


**Two Permissions missing are: 
No.1. Missing required param: customer.
{
  "customer": <required>
}
Impact
Occurrences
6 in the last 7 days
Path
/v1/billing/meters/:id/event_summaries
Source
curl/8.14.1
Logs
```

No.2. Permission denied. 
The provided key 'rk_live_...CJK2' does not have the required permissions for this endpoint on account 'acct_1SN59UQyNHJ9tQdy'. 
Enabling Accounts Read ('connected_account_read') permissions on this key would allow this request to continue. 
You can edit permissions at https://dashboard.stripe.com/b/acct_1SN59UQyNHJ9tQdy?destination=%2Fapikeys%2Fmk_1TLbnlQyNHJ9tQdyOGUPI4iy%2Fedit
Impact
Occurrences
2 in the last 7 days
Path
/v1/account
Source
curl/8.14.1
Logs







# Receive Stripe events in your webhook endpoint

Listen for events from Stripe on your webhook endpoint so your integration can automatically trigger reactions.

You can create an HTTPS webhook endpoint to receive events. After you register a webhook endpoint, Stripe pushes real-time data to it when [events](https://docs.stripe.com/events/how-events-work.md#event-formats) happen in your Stripe account. Stripe uses HTTPS to send webhook events to your app as a JSON payload that includes event information.

Receiving webhook events helps you respond to asynchronous events, such as when a customer’s bank confirms a payment, a customer disputes a charge, or a recurring payment succeeds.

You can also consume Stripe events in your AWS or Azure infrastructure by sending events directly to [Amazon EventBridge](https://docs.stripe.com/event-destinations/eventbridge.md) or [Azure Event Grid](https://docs.stripe.com/event-destinations/eventgrid.md).

Complete the steps below to start receiving webhook events in your app. You can register and create one endpoint to handle several different event types at the same time or set up individual endpoints for specific events.

## Set up your endpoint

Use [EventDestinations](https://docs.stripe.com/api/v2/event-destinations.md) or the [Webhooks tab in Workbench](https://dashboard.stripe.com/webhooks) to create and register your webhook endpoint with an accessible URL so Stripe knows where to deliver events. You can register up to 16 event destinations with Stripe. Registered webhook endpoints must be publicly accessible HTTPS URLs.

- If you have a localhost server but don’t have a publicly accessible HTTPS URL, you can use a tunnelling tool such as [ngrok](https://ngrok.com/) to generate a temporary publicly accessible HTTPS URL to use for testing purposes.
- Alternatively, you can [test locally using Stripe CLI](https://docs.stripe.com/webhooks.md#local-listener) before registering a publicly accessible HTTPS URL.

### Webhook URL format 

The URL format to register a webhook endpoint is:

```
https://<your-website>/<your-webhook-endpoint>
```

For example, if your domain is `https://example.com` and the route to your webhook endpoint is `/webhook-handler`, specify `https://example.com/webhook-handler` as the endpoint URL.

### Create an event destination for your webhook endpoint 

#### Dashboard

To create a new webhook endpoint in the Dashboard:

1. Open the [Webhooks](https://dashboard.stripe.com/webhooks) tab in Workbench.
2. Click **Create an event destination**.
3. Select **Your account** to listen to events from your own account.
4. Choose the payload format: **Thin** (recommended) or **Snapshot**. For snapshot destinations, also select the API version.
5. Select the event types you want to receive. See the [thin event catalog](https://docs.stripe.com/api/v2/core/events/event-types.md) or the [snapshot event catalog](https://docs.stripe.com/api/events/types.md) for available types.
6. Select **Continue**, then select **Webhook endpoint** as the destination type.
7. Click **Continue**, then provide the **Endpoint URL** and an optional description for the webhook.
8. On the webhook settings page, a signing secret beginning with `whsec_` appears. Click **Reveal secret** and copy the value to use when you [create a handler](https://docs.stripe.com/webhooks.md#webhook-endpoint-def).

> [Workbench](https://docs.stripe.com/workbench.md) replaces the existing [Developers Dashboard](https://docs.stripe.com/development/dashboard.md). You can still [create a new webhook endpoint](https://docs.stripe.com/development/dashboard/webhooks.md) in the Developers Dashboard, although we recommend using Workbench.

#### API

Use the [/v2/core/event_destinations](https://docs.stripe.com/api/v2/event-destinations.md) endpoint to register a new endpoint.

#### Snapshot events

To listen to [snapshot events](https://docs.stripe.com/api/events/types.md) from your own account, set the [event_payload](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-event_payload) value to `snapshot` and the [enabled_events](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-enabled_events) value to the event types that you want to send to the webhook endpoint:

```node
// Don't put any keys in code. See https://docs.stripe.com/keys-best-practices.
// Find your keys at https://dashboard.stripe.com/apikeys.
const stripe = require('stripe')('<<YOUR_SECRET_KEY>>');

const eventDestination = await stripe.v2.core.eventDestinations.create({
  name: 'My event destination',
  type: 'webhook_endpoint',
  events_from: ['@self'],
  event_payload: 'snapshot',
  enabled_events: ['payment_intent.succeeded', 'payment_intent.payment_failed'],
  webhook_endpoint: {
    url: 'https://mycompanysite.com/webhook',
  },
  include: ['webhook_endpoint.signing_secret'],
});
```

The output contains a `webhook_endpoint.signing_secret` value that starts with `whsec_`. Copy this value to use when you [create a handler](https://docs.stripe.com/webhooks.md#webhook-endpoint-def).

#### Thin events

If you are using [thin events](https://docs.stripe.com/api/v2/core/events/event-types.md), you will need to register a separate webhook endpoint. Read more about [the differences between thin and snapshot events](https://docs.stripe.com/events/how-events-work.md#event-formats).

To listen to [thin events](https://docs.stripe.com/api/v2/core/events/event-types.md) from your own account, set the [event_payload](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-event_payload) value to `thin` and the [enabled_events](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-enabled_events) value to the event types that you want to send to the webhook endpoint:

```node
// Don't put any keys in code. See https://docs.stripe.com/keys-best-practices.
// Find your keys at https://dashboard.stripe.com/apikeys.
const stripe = require('stripe')('<<YOUR_SECRET_KEY>>');

const eventDestination = await stripe.v2.core.eventDestinations.create({
  name: 'My event destination',
  type: 'webhook_endpoint',
  events_from: ['@self'],
  event_payload: 'thin',
  enabled_events: ['v1.billing.meter.error_report_triggered'],
  webhook_endpoint: {
    url: 'https://mycompanysite.com/webhook',
  },
  include: ['webhook_endpoint.signing_secret'],
});
```

The output contains a `webhook_endpoint.signing_secret` value that starts with `whsec_`. Copy this value to use when you [create a handler](https://docs.stripe.com/webhooks.md#webhook-endpoint-def).

### Test locally without a registered URL 

If you don’t have a registered publicly accessible HTTPS URL, you can test webhooks locally by using the Stripe CLI to [forward events to your local endpoint](https://docs.stripe.com/cli/listen):

1. If you haven’t already, [install the Stripe CLI](https://docs.stripe.com/cli/install) on your machine.

2. Log in to your Stripe account and set up the CLI by running `stripe login` on the command line.

3. Allow your local host to receive a simulated event by running [stripe listen](https://docs.stripe.com/cli/listen), depending on the scope and type of event:

   #### Forward snapshot events

   Use the following command to forward [snapshot events](https://docs.stripe.com/events/how-events-work.md#event-formats) from your account to your local listener.

   ```bash
   stripe listen --forward-to localhost:4242/webhook
   ```

   #### Forward thin events

   Use the following command to forward [thin events](https://docs.stripe.com/events/how-events-work.md#event-formats) from your account to your local listener.

   ```bash
   stripe listen --forward-thin-to localhost:4242/webhook --thin-events "*"
   ```

   This command assumes you have a localhost website on port 4242 with a `POST /webhook` endpoint, which you can configure when you [create a handler](https://docs.stripe.com/webhooks.md#webhook-endpoint-def).

4. The `stripe listen` command outputs the `{{WEBHOOK_SIGNING_SECRET}}`. Copy this value to use when you [create a handler](https://docs.stripe.com/webhooks.md#webhook-endpoint-def).

   ```output
   Ready! Your webhook signing secret is '{{WEBHOOK_SIGNING_SECRET}}' (^C to quit)
   ```

> To use the `--forward-to` argument with `stripe listen`, you must run the command with [Stripe CLI](https://docs.stripe.com/cli.md) in a terminal. This command can’t be run in the [Workbench Shell](https://docs.stripe.com/workbench/shell.md) because it doesn’t support the `--forward-to` argument.

## Create a handler

Set up an HTTP or HTTPS endpoint function that can accept webhook requests with a POST method. If you’re still developing your endpoint function on your local machine, it can use HTTP. After it’s publicly accessible, your webhook endpoint function must use HTTPS.

Use the Stripe API reference to identify the [thin event objects](https://docs.stripe.com/api/v2/core/events/event-types.md) or [snapshot event objects](https://docs.stripe.com/api/events/types.md) your webhook handler needs to process.

Set up your endpoint function so that it:

- Handles POST requests with a JSON payload that includes event information.
- Verifies the webhook request is generated by Stripe using the JSON payload, the `Stripe-Signature` header, and the `whsec_` webhook signing secret from the previous step. If verification fails, you get an error.
- Quickly returns a successful status code (`2xx`) before any complex logic that might cause a timeout. For example, you must return a `200` response before updating a customer’s invoice as paid in your accounting system.

> #### Don't manipulate the raw body request
> 
> Stripe requires the raw body of the request to perform signature verification. If you’re using a framework, make sure it doesn’t manipulate the raw body. Any manipulation to the raw body of the request causes the verification to fail.
> 
> Learn how to [troubleshoot signature verification errors](https://docs.stripe.com/events/manage-webhook-endpoints.md#signature-errors).

#### Example endpoint 

This code snippet is a webhook function configured to receive events through a webhook event destination, handle the specified events, and return a successful `2xx` response. For most integrations, use the [thin](https://docs.stripe.com/events/how-events-work.md#event-formats) event handler for new integrations. Use the [snapshot](https://docs.stripe.com/events/how-events-work.md#event-formats) event handler if a third-party tool requires the complete `Event` object payload or you need `previous_attributes` without an additional API call.

#### Snapshot event handler

When you create a snapshot event handler, use the API object definition at the time of the event for your logic by accessing the event’s `data.object` fields. You can also retrieve the API resource from the Stripe API to access the latest and up-to-date object definition.

#### Node.js

```javascript
const express = require('express');
const app = express();

// Replace this endpoint secret with your unique endpoint secret key
// If you're testing with the CLI, run 'stripe listen' to find the secret key
// If you defined your endpoint using the API or the Dashboard, check your webhook settings for your endpoint secret: https://dashboard.stripe.com/webhooks
const endpointSecret = 'whsec_...';

// The express.raw middleware keeps the request body unparsed;
// this is necessary for the signature verification process
app.post('/webhook', express.raw({type: 'application/json'}), (request, response) => {
  let event;
  if (endpointSecret) {
    // Get the signature sent by Stripe
    const signature = request.headers['stripe-signature'];
    try {
      event = stripe.webhooks.constructEvent(
        request.body,
        signature,
        endpointSecret
      );
    } catch (err) {
      console.log(`⚠️ Webhook signature verification failed.`, err.message);
      return response.sendStatus(400);
    }
  }

  // Handle the event
  switch (event.type) {
    case 'payment_intent.succeeded':
      const paymentIntent = event.data.object;
      // Then define and call a method to handle the successful payment intent.
      // handlePaymentIntentSucceeded(paymentIntent);
      break;
    case 'payment_method.attached':
      const paymentMethod = event.data.object;
      // Then define and call a method to handle the successful attachment of a PaymentMethod.
      // handlePaymentMethodAttached(paymentMethod);
      break;
    // ... handle other event types
    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  // Return a response to acknowledge receipt of the event
  response.json({received: true});
});

app.listen(4242, () => console.log('Running on port 4242'));
```

#### Thin event handler (Clover+)

When you create a thin event handler, use the `fetchRelatedObject()` method to retrieve the latest version of the object associated with the event. Events might contain [additional data](https://docs.stripe.com/events/how-events-work.md#fetch-data) that you can only retrieve through the `.fetchEvent()` instance method on `EventNotification`. The exact shape of that data depends on the `type` of the Event.

Event types must be available at the time of release to generate classes in that SDK version. To handle Events the SDK doesn’t have classes for, use the `UnknownEventNotification` class.

#### Typescript

```typescript
import {Stripe} from 'stripe';
import express from 'express';

const app = express();

const apiKey = process.env.STRIPE_API_KEY ?? '';
const webhookSecret = process.env.WEBHOOK_SECRET ?? '';

const client = new Stripe(apiKey);

app.post(
  '/webhook',
  express.raw({type: 'application/json'}),
  async (req, res) => {
    const sig = req.headers['stripe-signature'] ?? '';

    try {
      const eventNotification = client.parseEventNotification(
        req.body,
        sig,
        webhookSecret
      );

      // TS will narrow event based on the `type` property
      if (eventNotification.type == 'v1.billing.meter.error_report_triggered') {
        // this this block, eventNotification is correctly
        // a Stripe.Events.V1BillingMeterErrorReportTriggeredEventNotification

        // there's basic info about the related object in the notification
        console.log(
          `Meter w/ id ${eventNotification.related_object.id} had a problem`
        );

        // or you can fetch the full object from the API for more details
        const meter = await eventNotification.fetchRelatedObject();
        console.log(`Meter ${meter.display_name} (${meter.id}) had a problem`);

        // And you can always fetch the full event:
        const event = await eventNotification.fetchEvent();
        console.log(`More info: ${event.data.developer_message_summary}`);
      } else if (eventNotification.type === 'v1.billing.meter.no_meter_found') {
        // in this block, eventNotification is correctly
        // a Stripe.Events.V1BillingMeterNoMeterFoundEventNotification

        // that interface doesn't define `fetchRelatedObject()` because the event
        // has no related object. so this line would correctly give a type error:
        // eventNotification.fetchRelatedObject();

        // but fetching the event always works:
        const event = await eventNotification.fetchEvent();
        console.log(
          `Err: No meter found: ${event.data.developer_message_summary}`
        );
      // Events that were introduced after this SDK version release are
      // represented as `UnknownEventNotification`s.
      // They're valid, the SDK just doesn't have corresponding classes for them.
      // In that case, you ignore the type mismatch and cast to UnknownEventNotification
      // @ts-expect-error
      } else if (eventNotification.type === 'some.new.event') {
        const unknownEvent = eventNotification as Stripe.Events.UnknownEventNotification;

        // you can still fetch the related object, if one exists
        // but its type is `unknown`
        const obj = await unknownEvent.fetchRelatedObject();

        // and you can still fetch the event:
        const event = await unknownEvent.fetchEvent();
        // @ts-expect-error
        console.log(`Got new event: ${event.data}`);
      }

      res.sendStatus(200);
    } catch (err) {
      console.log(`Webhook Error: ${(err as any).stack}`);
      res.status(400).send(`Webhook Error: ${(err as any).message}`);
    }
  }
);

app.listen(4242, () => console.log('Running on port 4242'));
```

## Test your handler

Before you go live with your webhook endpoint function, we recommend testing your application integration by triggering events in a sandbox or sending test events with the [Stripe CLI](https://docs.stripe.com/cli.md).

### Trigger test events 

To send test events, trigger an event type that your event destination is subscribed to by manually creating an object in the Stripe Dashboard. Learn how to trigger events with [Stripe for VS Code](https://docs.stripe.com/stripe-vscode.md).

#### Trigger a snapshot event

You can use the following command in either [Stripe Shell](https://docs.stripe.com/workbench/shell.md) or [Stripe CLI](https://docs.stripe.com/cli.md). This example triggers a `payment_intent.succeeded` event:

```bash
stripe trigger payment_intent.succeeded
Running fixture for: payment_intent
Trigger succeeded! Check dashboard for event details.
```

#### Trigger a thin event

You can use the following command in the [Stripe CLI](https://docs.stripe.com/cli.md). This example triggers a `v1.billing.meter.error_report_triggered` event:

```bash
stripe trigger v1.billing.meter.error_report_triggered
Setting up fixture for: list_billing_meters
Running fixture for: list_billing_meters
Setting up fixture for: billing_meter
Running fixture for: billing_meter
Setting up fixture for: list_billing_meters_after_creation
Running fixture for: list_billing_meters_after_creation
Setting up fixture for: billing_meter_event_session
Running fixture for: billing_meter_event_session
Setting up fixture for: create_billing_meter_event_stream
Running fixture for: create_billing_meter_event_stream
Trigger succeeded! Check dashboard for event details.
```

## Optional: Create an event destination for Connect

When you [create an event destination](https://docs.stripe.com/webhooks.md#create-webhook-endpoint) as a Connect platform, you choose which scope it listens to:

#### Dashboard

- **Your account**: Events from resources in your account.
- **Connected accounts**: Events from resources that belong to your connected accounts.

#### API

- [events_from=[“@self”]](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-events_from): Events from resources in your account.
- [events_from=[“@accounts”]](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-events_from): Events from resources that belong to your connected accounts.

Register an event destination for **Connected accounts** to receive events for resources that belong to your connected accounts. Examples include [direct charges](https://docs.stripe.com/connect/direct-charges.md), Customers and payment methods of connected accounts, payout failures, and legacy snapshot connected-account lifecycle updates, such as onboarding, verification, external-account changes, and account disconnections. For Accounts v2, this scope only receives snapshot events for Account objects representing your connected accounts.

Depending on your Connect integration, you may also need to register an event destination for **Your account**. Reasons include:

- Processing events for resources in your platform account, including platform Customers, platform-owned charges, [destination charges](https://docs.stripe.com/connect/destination-charges.md), and [separate charges and transfers](https://docs.stripe.com/connect/separate-charges-and-transfers.md).
- Processing thin events related to Accounts v2 objects representing connected accounts.

See [Connect webhooks](https://docs.stripe.com/connect/webhooks.md?accounts-namespace=v2) for more details.

### Test Connect locally without a registered URL 

#### Snapshot events

Use the following command to forward [snapshot events](https://docs.stripe.com/events/how-events-work.md#event-formats) from connected accounts to your local listener.

```bash
stripe listen --forward-connect-to localhost:4242/webhook
```

#### Thin events

Use the following command to forward [thin events](https://docs.stripe.com/events/how-events-work.md#event-formats) from connected accounts to your local listener.

```bash
stripe listen --forward-thin-connect-to localhost:4242/webhook --thin-events "*"
```

## Optional: Create an event destination for Organizations

When you [create an event destination](https://docs.stripe.com/webhooks.md#create-webhook-endpoint) as an Organization, you choose which scope it listens to:

#### Dashboard

- **Accounts in your organization**: Events from resources in your organization’s accounts.
- **Connected accounts**: Events from resources inside your organization’s connected accounts.

#### API

- [events_from=[“@organization_members”]](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-events_from): Events from resources in your organization’s accounts.
- [events_from=[“@organization_members/@accounts”]](https://docs.stripe.com/api/v2/core/event-destinations/create.md#v2_create_event_destinations-events_from): Events from resources inside your organization’s connected accounts.

### Unsupported event type behaviors for organization event destinations

Stripe sends most event types asynchronously, but waits for a response for some event types. In these cases, Stripe behaves differently based on whether the event destination responds.

If your event destination receives [Organization](https://docs.stripe.com/get-started/account/orgs.md) events, those requiring a response have the following limitations:

- You can’t subscribe to `issuing_authorization.request` for organization destinations. Instead, set up a [webhook endpoint](https://docs.stripe.com/webhooks.md#example-endpoint) in a Stripe account within the organization to subscribe to this event type. Use `issuing_authorization.request` to authorize purchase requests in real-time.
- Organization destinations receiving `checkout_sessions.completed` can’t [handle redirect behavior](https://docs.stripe.com/checkout/fulfillment.md#redirect-hosted-checkout) when you embed [Checkout](https://docs.stripe.com/payments/checkout.md) directly in your website or redirect customers to a Stripe-hosted payment page. To influence Checkout redirect behavior, process this event type with a [webhook endpoint](https://docs.stripe.com/webhooks.md#example-endpoint) configured in a Stripe account within the organization.
- Organization destinations responding unsuccessfully to an `invoice.created` event can’t influence [automatic invoice finalization when using automatic collection](https://docs.stripe.com/billing/subscriptions/webhooks.md#understand). You must process this event type with a [webhook endpoint](https://docs.stripe.com/webhooks.md#example-endpoint) configured in a Stripe account within the organization to trigger automatic invoice finalization.

#### Using context 

#### Snapshot events

This code snippet is a webhook function configured to check for received events, detect the originating account if applicable, handle the event, and return a `200` response.

#### Node.js

```javascript
// This example uses Express to receive webhooks
const express = require('express');
const app = express();

app.use(express.json({ type: 'application/json' }));

// Define your API key variables (in production, load from environment variables or secrets)
const ACCOUNT_123_API_KEY = 'sk_test_123';
const ACCOUNT_456_API_KEY = 'sk_test_456';

const accountApiKeys = {
  account_123: ACCOUNT_123_API_KEY,
  account_456: ACCOUNT_456_API_KEY,
};

app.post('/webhook', async (request, response) => {
  const event = request.body;

  const context = event.context;
  if (!context) {
    console.error('Missing context in event');
    return response.status(400).send('Missing context');
  }

  const apiKey = accountApiKeys[context];
  if (!apiKey) {
    console.error(`No API key found for context: ${context}`);
    return response.status(400).send('Unknown context');
  }

  const stripe = Stripe(apiKey);

  try {
    switch (event.type) {
      case 'customer.created': {
        const customer = event.data.object;
        const latestCustomer = await stripe.customers.retrieve(customer.id);
        handleCustomerCreated(latestCustomer, context);
        break;
      }
      case 'payment_method.attached': {
        const paymentMethod = event.data.object;
        const latestPaymentMethod = await stripe.paymentMethods.retrieve(paymentMethod.id);
        handlePaymentMethodAttached(latestPaymentMethod, context);
        break;
      }
      // ... handle other event types
      default:
        console.log(`Unhandled event type ${event.type}`);
    }

    response.json({ received: true });
  } catch (err) {
    console.error(`Error processing event: ${err.message}`);
    response.status(500).send('Internal error');
  }
});

app.listen(4242, () => console.log('Running on port 4242'));
```

#### Thin event handler (Clover+)

Use the `EventNotification`’s `context` property to identify the account for events within your [organization](https://docs.stripe.com/get-started/account/orgs.md). You must set the [Stripe-Context header](https://docs.stripe.com/context.md) manually for all API calls except `.fetchRelatedObject()` and `.fetchEvent()`, which do this for you automatically.

#### Typescript

```typescript
const orgApiKey = process.env.STRIPE_API_KEY;
const webhookSecret = process.env.WEBHOOK_SECRET;
const client = new Stripe(orgApiKey);

// inside your webhook handler
const eventNotification = client.parseEventNotification(
  req.body,
  sig,
  webhookSecret
);

// uses `context` automatically:
await eventNotification.fetchEvent()

// pass context manually for other requests:
client.invoices.list(undefined, {
  stripeContext: eventNotification.context,
});
```

## Debug webhook integrations 

Multiple types of issues can occur when delivering events to your webhook endpoint:

- Stripe might not be able to deliver an event to your webhook endpoint.
- Your webhook endpoint might have an SSL issue.
- Your network connectivity is intermittent.
- Your webhook endpoint isn’t receiving events that you expect to receive.

### View event deliveries 

To view event deliveries, open [Workbench](https://docs.stripe.com/workbench.md), select the webhook endpoint under **Webhooks**, then select the **Event deliveries** tab. The **Event deliveries** tab provides a list of events and whether they’re `Delivered`, `Pending`, or `Failed`. Click an event to view metadata, including the HTTP status code of the delivery attempt and the time of pending future deliveries.

You can also use the [Stripe CLI](https://docs.stripe.com/cli.md) to [listen for events](https://docs.stripe.com/webhooks.md#test-webhook) directly in your terminal.

### Fix HTTP status codes

When an event displays a status code of `200`, it indicates successful delivery to the webhook endpoint. You might also receive a status code other than `200`. View the table below for a list of common HTTP status codes and recommended solutions.

| Pending webhook status | Description | Fix |
| --- | --- | --- |
| (Unable to connect) ERR | We’re unable to establish a connection to the destination server. | Make sure that your host domain is publicly accessible to the internet. |
| (`302`) ERR (or other `3xx` status) | The destination server attempted to redirect the request to another location. We consider redirect responses to webhook requests as failures. | Set the webhook endpoint destination to the URL resolved by the redirect. |
| (`400`) ERR (or other `4xx` status) | The destination server can’t or won’t process the request. This might occur when the server detects an error (`400`), when the destination URL has access restrictions, (`401`, `403`, `405`), or when the destination URL doesn’t exist (`404`). | Make sure that your endpoint is publicly accessible to the internet and accepts a POST HTTP method. |
| (`500`) ERR (or other `5xx` status) | The destination server encountered an error while processing the request. | Review your application’s logs to understand why it’s returning a `500` error. |
| (TLS error) ERR | We couldn’t establish a secure connection to the destination server. Issues with the SSL/TLS certificate or an intermediate certificate in the destination server’s certificate chain usually cause these errors. Stripe requires *TLS* (TLS refers to the process of securely transmitting data between the client—the app or browser that your customer is using—and your server. This was originally performed using the SSL (Secure Sockets Layer) protocol) version `v1.2` or higher. | Perform an [SSL server test](https://www.ssllabs.com/ssltest/) to find issues that might cause this error. |
| (Timed out) ERR | The destination server took too long to respond to the webhook request. | Make sure you defer complex logic and return a successful response immediately in your webhook handling code. |

## Event delivery behaviors 

This section helps you understand different behaviors to expect regarding how Stripe sends events to your webhook endpoint.

### Automatic retries

Stripe attempts to deliver events to your destination for up to three days with an exponential back off in live mode. View when the next retry will occur, if applicable, in your event destination’s **Event deliveries** tab. We retry event deliveries created in a sandbox three times over the course of a few hours. If your destination has been disabled or deleted when we attempt a retry, we prevent future retries of that event. However, if you disable and then re-enable the event destination before we’re able to retry, you still see future retry attempts.

### Manual retries

There are two ways to manually retry events:

- In the Stripe Dashboard, click **Resend** when looking at a specific event. This works for up to 15 days after the event creation.
- With the [Stripe CLI](https://docs.stripe.com/cli/events/resend), run the `stripe events resend <event_id> --webhook-endpoint=<endpoint_id>` command. This works for up to 30 days after the event creation.

Manually resending an event that failed to reach a webhook endpoint doesn’t cancel Stripe’s [automatic retry behavior](https://docs.stripe.com/webhooks.md#automatic-retries), even if it results in a `2xx` status code. Learn how to [process undelivered webhook events](https://docs.stripe.com/events/manage-webhook-endpoints.md#process-undelivered-events) to stop future retries.

### Event ordering

Stripe doesn’t guarantee the delivery of events in the order that they’re generated. For example, creating a subscription might generate the following events:

- `customer.subscription.created`
- `invoice.created`
- `invoice.paid`
- `charge.created` (if there’s a charge)

Make sure that your event destination isn’t dependent on receiving events in a specific order. Snapshot events record `created` in seconds, so distinct events can share a timestamp. Don’t use `created` to determine event order or whether you’ve already processed an event. Track [event IDs](https://docs.stripe.com/api/events/object.md#event_object-id) to identify duplicate deliveries instead. You can also use the API to retrieve any missing objects. For example, you can retrieve the invoice, charge, and subscription objects with the information from `invoice.paid` if you receive this event first.

### API versioning

The API version in your account settings when the event occurs dictates the API version, and therefore the structure of an [Event](https://docs.stripe.com/api/events.md) sent to your destination. For example, if your account is set to an older API version, such as 2015-02-16, and you change the API version for a specific request with [versioning](https://docs.stripe.com/api.md#versioning), the [Event](https://docs.stripe.com/api/events.md) object generated and sent to your destination is still based on the 2015-02-16 API version. You can’t change [Event](https://docs.stripe.com/api/events.md) objects after creation. For example, if you update a charge, the original charge event remains unchanged. As a result, subsequent updates to your account’s API version don’t retroactively alter existing [Event](https://docs.stripe.com/api/events.md) objects. Retrieving an older [Event](https://docs.stripe.com/api/events.md) by calling `/v1/events` using a newer API version also has no impact on the structure of the received event. You can set test event destinations to either your default API version or the latest API version. The [Event](https://docs.stripe.com/api/events.md) sent to the destination is structured for the event destination’s specified version.

## Best practices for using webhooks 

Review these best practices to make sure your webhook endpoints remain secure and function well with your integration.

### Handle duplicate events

Webhook endpoints might occasionally receive the same event more than once. You can guard against duplicated event receipts by logging the [event IDs](https://docs.stripe.com/api/events/object.md#event_object-id) you’ve processed, and then not processing already-logged events.

In some cases, two separate Event objects are generated and sent. To identify these duplicates, use the ID of the object in `data.object` along with the `event.type`.

### Only listen to event types your integration requires

Configure your webhook endpoints to receive only the types of events required by your integration. Listening for extra events (or all events) puts undue strain on your server and we don’t recommend it.

You can [change the events](https://docs.stripe.com/api/webhook_endpoints/update.md#update_webhook_endpoint-enabled_events) that a webhook endpoint receives in the Dashboard or with the API.

### Handle events asynchronously

Configure your handler to process incoming events with an asynchronous queue. You might encounter scalability issues if you choose to process events synchronously. Any large spike in webhook deliveries (for example, during the beginning of the month when all subscriptions renew) might overwhelm your endpoint hosts.

Asynchronous queues allow you to process the concurrent events at a rate your system can support.

### Exempt webhook route from CSRF protection 

If you’re using Rails, Django, or another web framework, your site might automatically check that every POST request contains a *CSRF token*. This is an important security feature that helps protect you and your users from [cross-site request forgery](https://www.owasp.org/index.php/Cross-Site_Request_Forgery_\(CSRF\)) attempts. However, this security measure might also prevent your site from processing legitimate events. If so, you might need to exempt the webhooks route from CSRF protection.

#### Rails

```ruby
class StripeController < ApplicationController
  # If your controller accepts requests other than Stripe webhooks,
  # you'll probably want to use `protect_from_forgery` to add CSRF
  # protection for your application. But don't forget to exempt
  # your webhook route!
  protect_from_forgery except: :webhook

  def webhook
    # Process webhook data in `params`
  end
end
```

### Receive events with an HTTPS server

If you use an HTTPS URL for your webhook endpoint (required in live mode), Stripe validates that the connection to your server is secure before sending your webhook data. For this to work, your server must be correctly configured to support HTTPS with a valid server certificate. Stripe webhooks support only *TLS* (TLS refers to the process of securely transmitting data between the client—the app or browser that your customer is using—and your server. This was originally performed using the SSL (Secure Sockets Layer) protocol) versions v1.2 and v1.3.

### Roll endpoint signing secrets periodically 

The secret used for verifying that events come from Stripe is modifiable in the [Webhooks](https://dashboard.stripe.com/webhooks) tab in Workbench. To keep them safe, we recommend that you roll (change) secrets periodically, or when you suspect a compromised secret.

To roll a secret:

1. Click each endpoint in the Workbench [Webhooks](https://dashboard.stripe.com/webhooks) tab that you want to roll the secret for.
2. Navigate to the overflow menu (⋯) and click **Roll secret**. You can choose to immediately expire the current secret or delay its expiration for up to 24 hours to allow yourself time to update the verification code on your server. During this time, multiple secrets are active for the endpoint. Stripe generates one signature per secret until expiration.

### Verify events are sent from Stripe 

Without verification, an attacker could send fake webhook events to your endpoint to trigger actions like fulfilling orders, granting account access, or modifying records. Always verify that webhook events originate from Stripe before acting on them.

Use both of these protections:

- **IP allowlisting**: Stripe sends webhook events from a set list of [IP addresses](https://docs.stripe.com/ips.md). Configure your server or firewall to only accept webhook requests from these addresses.
- **Signature verification**: Stripe signs every webhook event by including a signature in the `Stripe-Signature` header. Verify this signature using our [official libraries](https://docs.stripe.com/webhooks.md#verify-signature) or [manually](https://docs.stripe.com/webhooks.md#verify-manually) to confirm that the event wasn’t sent or modified by a third party.

The following section describes how to verify webhook signatures:

1. Retrieve your endpoint’s secret.
2. Verify the signature.

#### Retrieving your endpoint’s secret 

Use Workbench and go to the [Webhooks](https://dashboard.stripe.com/webhooks) tab to view all your endpoints. Select an endpoint that you want to obtain the secret for, then click **Click to reveal**.

Stripe generates a unique secret key for each endpoint. If you use the same endpoint for both [test and live API keys](https://docs.stripe.com/keys.md#test-live-modes), the secret is different for each one. Additionally, if you use multiple endpoints, you must obtain a secret for each one you want to verify signatures on. After this setup, Stripe starts to sign each webhook it sends to the endpoint.

#### Verify the signature 

#### Verify with official libraries (recommended)

### Verify webhook signatures with official libraries

We recommend using our official libraries to verify signatures. You perform the verification by providing the event payload, the `Stripe-Signature` header, and the endpoint’s secret. If verification fails, you get an error.

If you get a signature verification error, read our [troubleshooting guide](https://docs.stripe.com/events/manage-webhook-endpoints.md#signature-errors).

> Stripe requires the raw body of the request to perform signature verification. If you’re using a framework, make sure it doesn’t manipulate the raw body. Any manipulation to the raw body of the request causes the verification to fail.

#### Node.js

```javascript

// Don't put any keys in code. See https://docs.stripe.com/keys-best-practices.
// Find your keys at https://dashboard.stripe.com/apikeys.
const stripe = require('stripe')('<<YOUR_SECRET_KEY>>');

// If you are testing your webhook locally with the Stripe CLI you
// can find the endpoint's secret by running `stripe listen`
// Otherwise, find your endpoint's secret in your webhook settings in the Developer Dashboard
const endpointSecret = 'whsec_...';

// This example uses Express to receive webhooks
const express = require('express');

const app = express();

// Match the raw body to content type application/json
app.post('/webhook', express.raw({type: 'application/json'}), (request, response) => {
  const sig = request.headers['stripe-signature'];

  let event;

  try {
    event = stripe.webhooks.constructEvent(request.body, sig, endpointSecret);
  }
  catch (err) {
    response.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the event
  switch (event.type) {
    case 'payment_intent.succeeded':
      const paymentIntent = event.data.object;
      console.log('PaymentIntent was successful!');
      break;
    case 'payment_method.attached':
      const paymentMethod = event.data.object;
      console.log('PaymentMethod was attached to a Customer!');
      break;
    // ... handle other event types
    default:
      console.log(`Unhandled event type ${event.type}`);
  }

  // Return a response to acknowledge receipt of the event
  response.json({received: true});
});

app.listen(4242, () => console.log('Running on port 4242'));
```

#### Verify manually

### Verify webhook signatures manually 

Although we recommend that you use our official libraries to verify webhook event signatures, you can create a custom solution by following this section.

The `Stripe-Signature` header included in each signed event contains a timestamp and one or more signatures that you must verify. The timestamp has a `t=` prefix, and each signature has a *scheme* prefix. Schemes start with `v`, followed by an integer. Currently, the only valid live signature scheme is `v1`. To aid with testing, Stripe sends an additional signature with a fake `v0` scheme, for test events.

```
Stripe-Signature:
t=1492774577,
v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd,
v0=6ffbb59b2300aae63f272406069a9788598b792a944a07aba816edb039989a39
```

> We provide newlines for clarity, but a real `Stripe-Signature` header is on a single line.

Stripe generates signatures using a hash-based message authentication code ([HMAC](https://en.wikipedia.org/wiki/Hash-based_message_authentication_code)) with [SHA-256](https://en.wikipedia.org/wiki/SHA-2). To prevent [downgrade attacks](https://en.wikipedia.org/wiki/Downgrade_attack), ignore all schemes that aren’t `v1`.

You can have multiple signatures with the same scheme-secret pair when you [roll an endpoint’s secret](https://docs.stripe.com/webhooks.md#roll-endpoint-secrets), and keep the previous secret active for up to 24 hours. During this time, your endpoint has multiple active secrets and Stripe generates one signature for each secret.

To create a manual solution for verifying signatures, you must complete the following steps:

#### Step 1: Extract the timestamp and signatures from the header 

Split the header using the `,` character as the separator to get a list of elements. Then split each element using the `=` character as the separator to get a prefix and value pair.

The value for the prefix `t` corresponds to the timestamp, and `v1` corresponds to the signature (or signatures). You can discard all other elements.

#### Step 2: Prepare the signed_payload string 

The `signed_payload` string is created by concatenating:

- The timestamp (as a string)
- The character `.`
- The actual JSON payload (that is, the request body)

#### Step 3: Determine the expected signature 

Compute an HMAC with the SHA256 hash function. Use the endpoint’s signing secret as the key, and use the `signed_payload` string as the message.

#### Step 4: Compare the signatures 

Compare the signature (or signatures) in the header to the expected signature. For an equality match, compute the difference between the current timestamp and the received timestamp, then decide if the difference is within your tolerance.

To protect against timing attacks, use a constant-time-string comparison to compare the expected signature to each of the received signatures.

### Preventing replay attacks 

A [replay attack](https://en.wikipedia.org/wiki/Replay_attack) is when an attacker intercepts a valid payload and its signature, then re-transmits them. To mitigate such attacks, Stripe includes a timestamp in the `Stripe-Signature` header. Because this timestamp is part of the signed payload, it’s also verified by the signature, so an attacker can’t change the timestamp without invalidating the signature. If the signature is valid but the timestamp is too old, you can have your application reject the payload.

Our libraries have a default tolerance of 5 minutes between the timestamp and the current time. You can change this tolerance by providing an additional parameter when verifying signatures. Use Network Time Protocol ([NTP](https://en.wikipedia.org/wiki/Network_Time_Protocol)) to make sure that your server’s clock is accurate and synchronizes with the time on Stripe’s servers.

> Don’t use a tolerance value of `0`. Using a tolerance value of `0` disables the recency check entirely.

Stripe generates the timestamp and signature each time we send an event to your endpoint. If Stripe retries an event (for example, your endpoint previously replied with a non-`2xx` status code), then we generate a new signature and timestamp for the new delivery attempt.

### Quickly return a 2xx response 

Your [endpoint](https://docs.stripe.com/webhooks.md#example-endpoint) must quickly return a successful status code (`2xx`) before any complex logic that could cause a timeout. For example, you must return a `200` response before updating a customer’s invoice as paid in your accounting system.

## See also

- [List of thin event types](https://docs.stripe.com/api/v2/core/events/event-types.md)
- [List of snapshot event types](https://docs.stripe.com/api/events/.md)
- [Interactive webhook endpoint builder](https://docs.stripe.com/webhooks/quickstart.md)

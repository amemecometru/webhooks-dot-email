---
name:github-"copilot-review" - of ("https://webhooks.email/docs")
description:The query to github copilot was to:"Read "https://webhooks.email/docs" - Please take the approach of a human-dev either browsing random, or an autonomous agent looking for an agentic-inbox with a domain. Take the tour at https://webhooks.email/docs and show me what is right and what is wrong.
This is simpy a copy & paste of copilot' output.
--- 

Assistant response

Thinking
I’ll evaluate the public docs experience and the implementation, then separate polished surfaces from real usability or trust issues.


Thought and used 10 tools
The live tour is blocked at the DNS/liveness layer, so I’m tracing whether this is a deployment/domain regression or an intentionally missing docs route.


Thought and used 21 tools

Searched GitHub for "/docs" in amemecometru/webhooks-dot-email · 1 result

Searched GitHub for docs webhooks.email in amemecometru/webhooks-dot-email · 0 results

List branches on GitHub

List commits on GitHub

Resolve the service subdomains
Input

{
  "command": "getent hosts webhooks.email mcp.webhooks.email api.webhooks.email || true",
  "description": "Resolve the service subdomains"
}
Output


<shellId: 1 completed with exit code 0>

Thinking

Get file contents from GitHub

Get file contents from GitHub

Get file contents from GitHub

Get file contents from GitHub

Searched GitHub for app.get('/docs' in amemecometru/webhooks-dot-email · 0 results
Input

{
  "query": "app.get('/docs' repo:amemecometru/webhooks-dot-email",
  "perPage": 20
}
Output

{"total_count":0,"incomplete_results":false,"items":[]}

Searched GitHub for inboundRoutes|callback_webhook|from_email in amemecometru/webhooks-dot-email · 0 results
Input

{
  "query": "inboundRoutes|callback_webhook|from_email repo:amemecometru/webhooks-dot-email",
  "perPage": 50
}
Output

{"total_count":0,"incomplete_results":false,"items":[]}

Searched GitHub for Authorization|generateKey|api_key in amemecometru/webhooks-dot-email · 0 results
Input

{
  "query": "Authorization|generateKey|api_key repo:amemecometru/webhooks-dot-email",
  "perPage": 50
}
Output

{"total_count":0,"incomplete_results":false,"items":[]}

Check repository metadata and public status

Thinking

List GitHub Actions workflows in a repository
Input

{
  "method": "list_workflows",
  "owner": "amemecometru",
  "repo": "webhooks-dot-email",
  "perPage": 100
}
Output

{"total_count":0}

Search repositories on GitHub

Search commits
Input

{
  "query": "repo:amemecometru/webhooks-dot-email docs",
  "perPage": 20
}
Output

{"total_count":0,"incomplete_results":false,"items":[]}

Search issues on GitHub

Thinking

Searched GitHub for mcp in amemecometru/webhooks-dot-email · 5 results
Input

{
  "query": "mcp repo:amemecometru/webhooks-dot-email",
  "perPage": 100
}
Output

{"total_count":5,"incomplete_results":false,"items":[{"name":"meta.ts","path":"src/api/meta.ts","sha":"7919c0c987fdad8b3f0c4f408ecfa3c8d4f519bf","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/src/api/meta.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"    docs: `https://${c.env.API_HOST}/docs`,\n    sandbox: `https://${c.env.MCP_HOST}`,\n  });","matches":[{"text":"MCP","indices":[74,77]}]},{"object_url":"https://api.github.com/repositories/1404900496/contents/src/api/meta.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"      docs: `https://${c.env.API_HOST}/docs`,\n      sandbox: `https://${c.env.MCP_HOST}`,\n    },","matches":[{"text":"MCP","indices":[78,81]}]}]},{"name":"index.ts","path":"src/index.ts","sha":"74ddd677a5952df1e89eb262d7396c925a6dd967","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/src/index.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"      'GET /leaderboard': 'opt-in volume leaderboard',\n    },\n    auth: 'Authorization: Bearer \u003capi_key\u003e',\n    sandbox: 'https://mcp.webhooks.email',\n  });\n\napp.get('/', index);","matches":[{"text":"mcp","indices":[129,132]}]}]},{"name":"types.ts","path":"src/types.ts","sha":"076eda87300bcc31e9015fee5745ce6f97261289","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/src/types.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"\n  ENVIRONMENT: string;\n  API_HOST: string;\n  MCP_HOST: string;\n  OUTBOUND_EMAIL: string;\n  WEBHOOK_TIMEOUT_MS: string;\n  MAX_RETRIES: string;","matches":[{"text":"MCP","indices":[46,49]}]}]},{"name":"wrangler.jsonc","path":"wrangler.jsonc","sha":"cf98406f61de65ec6ed9de811e5675d7ef4b4ffa","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/wrangler.jsonc?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"    { \"pattern\": \"webhooks.email/*\", \"custom_domain\": true },\n    { \"pattern\": \"mcp.webhooks.email/*\", \"custom_domain\": true },\n    { \"pattern\": \"api.webhooks.email/*\", \"custom_domain\": true }","matches":[{"text":"mcp","indices":[80,83]}]},{"object_url":"https://api.github.com/repositories/1404900496/contents/wrangler.jsonc?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"    \"API_HOST\": \"api.webhooks.email\",\n    \"MCP_HOST\": \"mcp.webhooks.email\",\n    \"OUTBOUND_EMAIL\": \"noreply@webhooks.email\",","matches":[{"text":"MCP","indices":[43,46]},{"text":"mcp","indices":[55,58]}]}]},{"name":"run-tests.mjs","path":"test/run-tests.mjs","sha":"1f26196c6eafb9758d6656c39c4d52b81d85c1da","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/test/run-tests.mjs?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"  EMAIL,\n  ENVIRONMENT: 'test',\n  API_HOST: 'webhooks.email',\n  MCP_HOST: 'mcp.webhooks.email',\n  OUTBOUND_EMAIL: 'noreply@webhooks.email',\n  WEBHOOK_TIMEOUT_MS: '2000',\n  MAX_RETRIES: '5',","matches":[{"text":"MCP","indices":[64,67]},{"text":"mcp","indices":[75,78]}]}]}]}

Searched GitHub for MCP in amemecometru/webhooks-dot-email · 5 results
Input

{
  "query": "MCP repo:amemecometru/webhooks-dot-email",
  "perPage": 100
}
Output

{"total_count":5,"incomplete_results":false,"items":[{"name":"meta.ts","path":"src/api/meta.ts","sha":"7919c0c987fdad8b3f0c4f408ecfa3c8d4f519bf","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/src/api/meta.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"    docs: `https://${c.env.API_HOST}/docs`,\n    sandbox: `https://${c.env.MCP_HOST}`,\n  });","matches":[{"text":"MCP","indices":[74,77]}]},{"object_url":"https://api.github.com/repositories/1404900496/contents/src/api/meta.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"      docs: `https://${c.env.API_HOST}/docs`,\n      sandbox: `https://${c.env.MCP_HOST}`,\n    },","matches":[{"text":"MCP","indices":[78,81]}]}]},{"name":"index.ts","path":"src/index.ts","sha":"74ddd677a5952df1e89eb262d7396c925a6dd967","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/src/index.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"      'GET /leaderboard': 'opt-in volume leaderboard',\n    },\n    auth: 'Authorization: Bearer \u003capi_key\u003e',\n    sandbox: 'https://mcp.webhooks.email',\n  });\n\napp.get('/', index);","matches":[{"text":"mcp","indices":[129,132]}]}]},{"name":"types.ts","path":"src/types.ts","sha":"076eda87300bcc31e9015fee5745ce6f97261289","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/src/types.ts?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"\n  ENVIRONMENT: string;\n  API_HOST: string;\n  MCP_HOST: string;\n  OUTBOUND_EMAIL: string;\n  WEBHOOK_TIMEOUT_MS: string;\n  MAX_RETRIES: string;","matches":[{"text":"MCP","indices":[46,49]}]}]},{"name":"wrangler.jsonc","path":"wrangler.jsonc","sha":"cf98406f61de65ec6ed9de811e5675d7ef4b4ffa","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/wrangler.jsonc?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"    { \"pattern\": \"webhooks.email/*\", \"custom_domain\": true },\n    { \"pattern\": \"mcp.webhooks.email/*\", \"custom_domain\": true },\n    { \"pattern\": \"api.webhooks.email/*\", \"custom_domain\": true }","matches":[{"text":"mcp","indices":[80,83]}]},{"object_url":"https://api.github.com/repositories/1404900496/contents/wrangler.jsonc?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"    \"API_HOST\": \"api.webhooks.email\",\n    \"MCP_HOST\": \"mcp.webhooks.email\",\n    \"OUTBOUND_EMAIL\": \"noreply@webhooks.email\",","matches":[{"text":"MCP","indices":[43,46]},{"text":"mcp","indices":[55,58]}]}]},{"name":"run-tests.mjs","path":"test/run-tests.mjs","sha":"1f26196c6eafb9758d6656c39c4d52b81d85c1da","repository":"amemecometru/webhooks-dot-email","text_matches":[{"object_url":"https://api.github.com/repositories/1404900496/contents/test/run-tests.mjs?ref=9f1855b12cc3fb6c14e9c551a542cf63e256baa3","object_type":"FileContent","property":"content","fragment":"  EMAIL,\n  ENVIRONMENT: 'test',\n  API_HOST: 'webhooks.email',\n  MCP_HOST: 'mcp.webhooks.email',\n  OUTBOUND_EMAIL: 'noreply@webhooks.email',\n  WEBHOOK_TIMEOUT_MS: '2000',\n  MAX_RETRIES: '5',","matches":[{"text":"MCP","indices":[64,67]},{"text":"mcp","indices":[75,78]}]}]}]}

Searched GitHub for openapi in amemecometru/webhooks-dot-email · 0 results

Searched GitHub for swagger in amemecometru/webhooks-dot-email · 0 results
Outcome: The tour cannot currently start. webhooks.email does not resolve in DNS, and the browser returns ERR_NAME_NOT_RESOLVED. The same failure occurs for both subdomains and /docs.

What is right

The worker is genuinely agent-oriented: no-signup API keys, a 10-second setup target, bearer authentication, public pricing/status, and inbound-email webhook fan-out.
It is technically well structured: queued delivery, retries, metering, exact-path auth, and PBKDF2-hashed API keys are sensible foundations.
The API response is machine-readable, which helps agents discover endpoints programmatically.
What is wrong

Critical: /docs is not implemented. The repository has no /docs route or documentation page.
Critical: The generated docs URL points to api.webhooks.email/docs, but this is also just a Worker route configuration; no corresponding docs handler exists.
Critical: The MCP and agentic-inbox promises have no implementation in the repository—only URLs to mcp.webhooks.email.
High: The public homepage is raw JSON, so a human developer sees an API manifest rather than a usable product tour or “get started” flow.
High: email/send returns a status URL as api.webhooks.email/email/status/... without https://.
Medium: Repository metadata has no homepage or description, and the project has no deployed workflow or DNS evidence. The most recent commit is six months old relative to the current date.
The strongest fix is to restore DNS/deployment first, then add a real docs landing page with a live key-generation demo, inbound-address setup, a webhook receiver, and a copyable curl/MCP quickstart.

Repository:
amemecometru/webhooks-dot-email.


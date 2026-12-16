import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import type { Env } from '../types';
import { authenticateMcpRequest, mcpAuthError } from './auth';
import { registerWebhooksEmailTools } from './tools';

export async function handleMcpRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const agent = await authenticateMcpRequest(request, env);
  if (!agent) return mcpAuthError();

  // The factory runs once per MCP request, so `agent` and `env` are
  // captured per-caller. No Durable Object, no session, no shared state.
  const handler = createMcpHandler(() => {
    const server = new McpServer({
      name: 'webhooks-dot-email',
      version: '1.0.0',
    });

    registerWebhooksEmailTools(server, env, agent);
    return server;
  });

  return handler(request, env, ctx);
}

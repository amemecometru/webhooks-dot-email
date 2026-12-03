import type { Agent, Env } from '../types';
import { authenticateMcpRequest, mcpAuthError } from './auth';
import { registerWebhooksEmailTools } from './tools';

export interface McpServerLike {
  registerTool(
    name: string,
    definition: {
      description: string;
      inputSchema: Record<string, unknown>;
    },
    handler: (args: unknown) => Promise<unknown>
  ): void;
}

export async function handleMcpRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const agent = await authenticateMcpRequest(request, env);
  if (!agent) return mcpAuthError();

  /*
   * The package must be verified against your installed dependency set before
   * deployment. Use the installed SDK’s official Worker adapter.
   *
   * Typical shape:
   *
   * const server = new McpServer({
   *   name: 'webhooks-dot-email',
   *   version: '1.0.0',
   * });
   *
   * registerWebhooksEmailTools(server as never, env, agent);
   *
   * return createMcpHandler(server)(request, env, ctx);
   */
  return Response.json(
    {
      error:
        'MCP SDK adapter not yet connected',
      detail:
        'Install and verify the official SDK, then replace this response with createMcpHandler.',
    },
    { status: 501 }
  );
}

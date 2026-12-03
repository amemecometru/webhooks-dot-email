import type { Agent, Env } from '../types';
import { validateApiKey } from '../lib/auth';

export async function authenticateMcpRequest(
  request: Request,
  env: Env
): Promise<Agent | null> {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return null;
  return validateApiKey(authorization.slice(7).trim(), env);
}

export function mcpAuthError(): Response {
  return Response.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Missing or invalid MCP API key',
      },
      id: null,
    },
    {
      status: 401,
      headers: {
        'WWW-Authenticate': 'Bearer',
        'Cache-Control': 'no-store',
      },
    }
  );
}

// MCP の入口（Streamable HTTP）。Authorization: Bearer <設定画面で作ったトークン>
import { createMcpHandler } from 'mcp-handler';
import { userIdFromToken } from '@/lib/data';
import { MCP_INSTRUCTIONS, registerTools } from '@/lib/mcp-tools';

async function handle(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const userId = await userIdFromToken(token);
  if (!userId) {
    return new Response(JSON.stringify({ error: 'トークンがないか、まちがっている。midplot の設定画面でトークンを作って' }), {
      status: 401,
      headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer realm="midplot"' },
    });
  }
  const handler = createMcpHandler(
    (server) => registerTools(server as never, userId),
    { serverInfo: { name: 'midplot', version: '0.2.0' }, instructions: MCP_INSTRUCTIONS },
  );
  return handler(req);
}

export { handle as GET, handle as POST, handle as DELETE };

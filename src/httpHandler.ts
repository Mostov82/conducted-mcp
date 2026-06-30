/**
 * Web-standard Streamable HTTP handler (CM-008).
 *
 * A pure `Request -> Response` (Fetch) handler that serves the existing
 * `createServer()` core over MCP's Streamable HTTP transport in **stateless**
 * mode. It imports nothing from `node:*`, so it runs on any Web-Standard runtime
 * — Node.js 18+, Cloudflare Workers (the CM-009 target), Deno, Bun. CM-009 reuses
 * this verbatim as a Worker `fetch` handler; the local Node host (`http.ts`) only
 * bridges Node `req`/`res` to it.
 *
 * Stateless (Model C): a fresh `McpServer` + transport are created per request,
 * `sessionIdGenerator` is undefined, and no session state is retained between
 * requests — no session store, no Durable Objects. `enableJsonResponse` is on
 * because the server is pure request/response (it never pushes notifications), so
 * plain JSON responses are the right fit and keep the Workers path trivial.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

/** The MCP endpoint path. */
export const MCP_PATH = "/mcp";

/** A JSON response with the standard headers. */
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A JSON-RPC error envelope (id is null for transport-level errors). */
function rpcError(code: number, message: string): Record<string, unknown> {
  return { jsonrpc: "2.0", error: { code, message }, id: null };
}

/**
 * The Streamable HTTP fetch handler. Routes `/health` and the MCP endpoint;
 * everything else is a 404. Each MCP request gets its own stateless server +
 * transport.
 */
export async function mcpFetch(request: Request): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/health") {
    return json({ status: "ok", server: SERVER_NAME, version: SERVER_VERSION });
  }

  if (url.pathname !== MCP_PATH) {
    return json(rpcError(-32000, `Not found. The MCP endpoint is ${MCP_PATH}.`), 404);
  }

  // Stateless: a fresh server + transport per request (Model C — no session store).
  // Omitting `sessionIdGenerator` disables session management (stateless mode).
  const server = createServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    // The transport routes by method (POST = request, GET/DELETE -> 405 in
    // stateless mode) and returns the full Response.
    return await transport.handleRequest(request);
  } catch {
    return json(rpcError(-32603, "Internal server error"), 500);
  }
}

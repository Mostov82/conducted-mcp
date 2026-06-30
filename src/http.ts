/**
 * Local Node host for the Streamable HTTP transport (CM-008).
 *
 * This is the **only** Node-specific piece: it bridges a Node `http` server's
 * `IncomingMessage`/`ServerResponse` to the runtime-portable web-standard
 * `mcpFetch` handler in `httpHandler.ts`. The CM-009 Cloudflare Worker does NOT
 * use this file — it imports `mcpFetch` directly. Keeping the bridge isolated
 * here is the portability seam (CM-008 escalation trigger #2).
 *
 * Diagnostics go to stderr so they never interfere with anything reading stdout.
 */
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { Server } from "node:http";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { mcpFetch, MCP_PATH } from "./httpHandler.js";

/** Build a web-standard `Request` from a Node request and its already-read body. */
function toWebRequest(req: IncomingMessage, body: Buffer): Request {
  const host = req.headers.host ?? "localhost";
  const url = `http://${host}${req.url ?? "/"}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const v of value) headers.append(key, v);
    else if (value !== undefined) headers.set(key, value);
  }
  const method = req.method ?? "GET";
  const init: RequestInit = { method, headers };
  if (method !== "GET" && method !== "HEAD" && body.length > 0) init.body = body;
  return new Request(url, init);
}

/** Read a Node request stream fully into a Buffer. */
async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** Write a web-standard `Response` back to a Node response (streams the body). */
async function writeNodeResponse(res: ServerResponse, response: Response): Promise<void> {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) {
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]).pipe(res);
  } else {
    res.end();
  }
}

/**
 * Start the local Streamable HTTP server. Pass `0` for an ephemeral port (used by
 * tests). Resolves with the server handle and the actual bound port.
 */
export function startHttpServer(
  port: number = Number(process.env.PORT ?? process.env.MCP_PORT ?? 3000),
): Promise<{ server: Server; port: number }> {
  const httpServer = createHttpServer((req, res) => {
    void (async () => {
      try {
        const request = toWebRequest(req, await readBody(req));
        await writeNodeResponse(res, await mcpFetch(request));
      } catch (error) {
        console.error("[conducted-mcp:http] request error:", error);
        if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32603, message: "Internal server error" },
            id: null,
          }),
        );
      }
    })();
  });

  return new Promise((resolve) => {
    httpServer.listen(port, () => {
      const address = httpServer.address();
      const boundPort = typeof address === "object" && address !== null ? address.port : port;
      resolve({ server: httpServer, port: boundPort });
    });
  });
}

/** Entry point when run directly (`node dist/http.js` / `tsx src/http.ts`). */
async function main(): Promise<void> {
  const { port } = await startHttpServer();
  console.error(
    `[conducted-mcp] Streamable HTTP server on http://localhost:${port}${MCP_PATH} (health: /health)`,
  );
}

// Only run the server when this module is the entry point — not when imported
// (e.g. by the test, which calls `startHttpServer` itself).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error("[conducted-mcp:http] fatal:", error);
    process.exit(1);
  });
}

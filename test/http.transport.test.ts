import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Server } from "node:http";
import { startHttpServer } from "../src/http.js";

const EXPECTED_RESOURCE_COUNT = 12;
const EXPECTED_TOOLS = [
  "validate_artifact",
  "kickoff_questions",
  "kickoff_plan",
  "next_procedure",
  "standup_due",
  "evaluate_gate",
  "decision_log_guidance",
];

let server: Server;
let baseUrl: string;
let client: Client;

beforeAll(async () => {
  const started = await startHttpServer(0); // ephemeral port
  server = started.server;
  baseUrl = `http://localhost:${started.port}`;
  client = new Client({ name: "http-smoke-client", version: "0.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`)));
});

afterAll(async () => {
  await client.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("Streamable HTTP transport — parity with stdio", () => {
  it("enumerates exactly the 12 methodology resources", async () => {
    const { resources } = await client.listResources();
    expect(resources).toHaveLength(EXPECTED_RESOURCE_COUNT);
  });

  it("enumerates exactly the 7 tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...EXPECTED_TOOLS].sort());
  });

  it("lists the kickoff prompt", async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toContain("kickoff");
  });

  it("advertises both resources and tools capabilities", () => {
    const caps = client.getServerCapabilities();
    expect(caps?.resources).toBeDefined();
    expect(caps?.tools).toBeDefined();
  });

  it("calls a sample tool over HTTP", async () => {
    const result = (await client.callTool({
      name: "next_procedure",
      arguments: { phase: "session_open" },
    })) as { content?: Array<{ type: string; text?: string }> };
    const text = (result.content ?? []).find((c) => c.type === "text")?.text;
    expect(text).toBeDefined();
    const parsed = JSON.parse(text!) as { phase: string; steps: string[] };
    expect(parsed.phase).toBe("session_open");
    expect(parsed.steps.length).toBeGreaterThan(0);
  });

  it("reads a resource over HTTP", async () => {
    const result = await client.readResource({ uri: "conducted://conventions" });
    expect(result.contents[0]?.mimeType).toBe("text/markdown");
    expect((result.contents[0]?.text as string).length).toBeGreaterThan(0);
  });
});

describe("Streamable HTTP transport — stateless + health (Model C)", () => {
  it("returns no mcp-session-id header (stateless mode)", async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "raw", version: "0" },
        },
      }),
    });
    // Stateless: the server assigns and returns no session id on any request.
    expect(res.headers.get("mcp-session-id")).toBeNull();
    await res.body?.cancel();
  });

  it("two independent clients each work with no shared session", async () => {
    const c2 = new Client({ name: "http-smoke-client-2", version: "0.0.0" });
    await c2.connect(new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`)));
    const { tools } = await c2.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...EXPECTED_TOOLS].sort());
    await c2.close();
  });

  it("serves a health endpoint", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; server: string };
    expect(body.status).toBe("ok");
    expect(body.server).toBe("conducted-mcp");
  });

  it("404s an unknown path", async () => {
    const res = await fetch(`${baseUrl}/nope`);
    expect(res.status).toBe(404);
  });
});

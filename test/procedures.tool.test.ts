import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import type { Procedure } from "../src/procedures/index.js";

let client: Client;

beforeAll(async () => {
  const server = createServer();
  client = new Client({ name: "procedure-smoke-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterAll(async () => {
  await client.close();
});

function jsonOf<T>(callResult: { content?: unknown }): T {
  const content = callResult.content as Array<{ type: string; text?: string }>;
  const textBlock = content.find((c) => c.type === "text");
  expect(textBlock?.text, "tool returned a text content block").toBeDefined();
  return JSON.parse(textBlock!.text!) as T;
}

describe("next_procedure tool — MCP surface", () => {
  it("is listed in tools/list alongside the existing tools", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("next_procedure");
    // Additive: does not disturb the existing tools.
    expect(names).toEqual(
      expect.arrayContaining([
        "validate_artifact",
        "kickoff_questions",
        "kickoff_plan",
        "next_procedure",
      ]),
    );
  });

  it("returns a procedure for a phase, with structuredContent mirroring the text", async () => {
    const callResult = await client.callTool({
      name: "next_procedure",
      arguments: { phase: "session_open", facts: { ticket: "CM-004" } },
    });
    const result = jsonOf<Procedure>(callResult as { content?: unknown });
    expect(result.phase).toBe("session_open");
    expect(result.steps.length).toBeGreaterThan(0);
    expect(result.reads_first.join("\n")).toContain("CM-004");
    expect((callResult as { structuredContent?: Procedure }).structuredContent).toEqual(result);
  });

  it("rejects an unknown phase via schema validation", async () => {
    const callResult = (await client.callTool({
      name: "next_procedure",
      arguments: { phase: "deploy" },
    })) as { isError?: boolean; content?: Array<{ type: string; text?: string }> };
    expect(callResult.isError).toBe(true);
    const text = (callResult.content ?? []).map((c) => c.text ?? "").join("\n");
    expect(text).toMatch(/phase/i);
  });
});

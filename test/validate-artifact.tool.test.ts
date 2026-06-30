import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import type { ValidationResult } from "../src/validators/index.js";

let client: Client;

beforeAll(async () => {
  const server = createServer();
  client = new Client({ name: "tool-smoke-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterAll(async () => {
  await client.close();
});

/** Parse the JSON text content of a tools/call result into a ValidationResult. */
function resultOf(callResult: { content?: unknown }): ValidationResult {
  const content = callResult.content as Array<{ type: string; text?: string }>;
  const textBlock = content.find((c) => c.type === "text");
  expect(textBlock?.text, "tool returned a text content block").toBeDefined();
  return JSON.parse(textBlock!.text!) as ValidationResult;
}

describe("validate_artifact tool — MCP surface", () => {
  it("is listed in tools/list", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("validate_artifact");
    const tool = tools.find((t) => t.name === "validate_artifact")!;
    expect(tool.description ?? "").toMatch(/valid.*missing.*warnings/s);
  });

  it("validates a good standup as callable and valid", async () => {
    const content = [
      "## WHAT SHIPPED",
      "- **CM-002** (Agent) — the validate_artifact tool and pure validators.",
      "## WHAT THE GATE PRODUCED",
      "The server now advertises a tools capability and validates four artifact types.",
      "## METHODOLOGY OBSERVATIONS",
      "Strict placeholder detection needed a bracket-slot rule to be reliable.",
      "## DEPENDENCY INTERSECTIONS",
      "CM-002 consumed CM-001's createServer cleanly.",
      "## WHAT CHANGES FOR THE NEXT CYCLE",
      "CM-003 (kickoff) opens next.",
    ].join("\n");

    const callResult = await client.callTool({
      name: "validate_artifact",
      arguments: { artifact_type: "standup", content },
    });

    const result = resultOf(callResult as { content?: unknown });
    expect(result).toEqual({ valid: true, missing: [], warnings: [] });
    // structuredContent mirrors the text payload.
    expect((callResult as { structuredContent?: ValidationResult }).structuredContent).toEqual(
      result,
    );
  });

  it("reports missing sections for an empty artifact", async () => {
    const callResult = await client.callTool({
      name: "validate_artifact",
      arguments: { artifact_type: "intent_doc", content: "# Intent\n\n(nothing yet)" },
    });
    const result = resultOf(callResult as { content?: unknown });
    expect(result.valid).toBe(false);
    expect(result.missing.length).toBeGreaterThan(0);
  });

  it("rejects an unknown artifact_type via schema validation", async () => {
    const callResult = (await client.callTool({
      name: "validate_artifact",
      arguments: { artifact_type: "decision_log", content: "x" },
    })) as { isError?: boolean; content?: Array<{ type: string; text?: string }> };
    expect(callResult.isError).toBe(true);
    const text = (callResult.content ?? []).map((c) => c.text ?? "").join("\n");
    expect(text).toMatch(/artifact_type/i);
  });
});

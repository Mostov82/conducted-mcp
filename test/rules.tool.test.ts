import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import type {
  StandupDueResult,
  EvaluateGateResult,
  DecisionLogGuidanceResult,
} from "../src/rules/index.js";

let client: Client;

beforeAll(async () => {
  const server = createServer();
  client = new Client({ name: "rules-smoke-client", version: "0.0.0" });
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

describe("rule tools — MCP surface", () => {
  it("lists all three rule tools additively alongside the existing tools", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "validate_artifact",
        "kickoff_questions",
        "kickoff_plan",
        "next_procedure",
        "standup_due",
        "evaluate_gate",
        "decision_log_guidance",
      ]),
    );
  });

  it("standup_due returns the gate reason and mirrors structuredContent", async () => {
    const callResult = await client.callTool({
      name: "standup_due",
      arguments: { gate_reached: true },
    });
    const result = jsonOf<StandupDueResult>(callResult as { content?: unknown });
    expect(result).toMatchObject({ due: true, reason: "gate" });
    expect((callResult as { structuredContent?: StandupDueResult }).structuredContent).toEqual(
      result,
    );
  });

  it("evaluate_gate flags an open gate from a parsed goal-brief string", async () => {
    const content = [
      "# GOAL BRIEF — GB-09",
      "## GATE LIST",
      "- [x] **Gate 1:** Runtime — Human gate.",
      "- [ ] **Gate 2:** Auth — Human gate.",
    ].join("\n");
    const callResult = await client.callTool({ name: "evaluate_gate", arguments: { content } });
    const result = jsonOf<EvaluateGateResult>(callResult as { content?: unknown });
    expect(result.may_begin).toBe(false);
    expect(result.unresolved).toEqual(["Gate 2: Auth — Human gate."]);
  });

  it("decision_log_guidance returns should_log + template for a cross-cutting escalation", async () => {
    const callResult = await client.callTool({
      name: "decision_log_guidance",
      arguments: { escalation_fired: true },
    });
    const result = jsonOf<DecisionLogGuidanceResult>(callResult as { content?: unknown });
    expect(result.should_log).toBe(true);
    expect(result.entry_template).toMatch(/\*\*Context:\*\*/);
  });

  it("decision_log_guidance returns false (no template) for an in-session-only decision", async () => {
    const callResult = await client.callTool({
      name: "decision_log_guidance",
      arguments: { confined_to_one_session: true },
    });
    const result = jsonOf<DecisionLogGuidanceResult>(callResult as { content?: unknown });
    expect(result.should_log).toBe(false);
    expect(result.entry_template).toBeUndefined();
  });
});

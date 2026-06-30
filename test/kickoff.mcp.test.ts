import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import type { KickoffPlanResult, KickoffQuestionsResult } from "../src/kickoff/index.js";

let client: Client;

beforeAll(async () => {
  const server = createServer();
  client = new Client({ name: "kickoff-smoke-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterAll(async () => {
  await client.close();
});

/** Parse the JSON text content block of a tools/call result. */
function jsonOf<T>(callResult: { content?: unknown }): T {
  const content = callResult.content as Array<{ type: string; text?: string }>;
  const textBlock = content.find((c) => c.type === "text");
  expect(textBlock?.text, "tool returned a text content block").toBeDefined();
  return JSON.parse(textBlock!.text!) as T;
}

describe("kickoff tools — MCP surface", () => {
  it("lists kickoff_questions and kickoff_plan", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain("kickoff_questions");
    expect(names).toContain("kickoff_plan");
  });

  it("kickoff_questions returns the full greenfield set", async () => {
    const callResult = await client.callTool({
      name: "kickoff_questions",
      arguments: { project_type: "greenfield" },
    });
    const result = jsonOf<KickoffQuestionsResult>(callResult as { content?: unknown });
    expect(result.project_type).toBe("greenfield");
    expect(result.questions.length).toBeGreaterThan(0);
    expect(result.inferred).toHaveLength(0);
    expect((callResult as { structuredContent?: unknown }).structuredContent).toEqual(result);
  });

  it("kickoff_questions reduces and pre-fills for brownfield", async () => {
    const callResult = await client.callTool({
      name: "kickoff_questions",
      arguments: {
        project_type: "brownfield",
        detected: {
          project_name: "Acme",
          language: "TypeScript",
          test_framework: "Vitest",
          existing_docs: ["README.md", "DECISIONS.md"],
        },
      },
    });
    const result = jsonOf<KickoffQuestionsResult>(callResult as { content?: unknown });
    expect(result.inferred.some((i) => i.id === "PROJECT_NAME")).toBe(true);
    const locked = result.questions.find((q) => q.id === "LOCKED_DOCS");
    expect(locked?.prefilled).toMatch(/DECISIONS\.md/);
  });

  it("kickoff_plan returns a ready, token-free plan for complete answers", async () => {
    const callResult = await client.callTool({
      name: "kickoff_plan",
      arguments: {
        project_type: "greenfield",
        answers: {
          PROJECT_NAME: "Acme",
          WORK_DIR: "work/",
          TICKET_PREFIX: "AC",
          PREREQS: "Node.js (LTS) + npm",
          LOCKED_DOCS: ["DECISIONS.md"],
          BRANCH_PATTERN: "ticket-AC-XXX-[short-slug]",
        },
      },
    });
    const result = jsonOf<KickoffPlanResult>(callResult as { content?: unknown });
    expect(result.missing).toEqual([]);
    expect(result.files).toHaveLength(6);
    for (const file of result.files) {
      expect(file.content, `${file.path} has a stray token`).not.toMatch(/\{\{/);
    }
  });

  it("kickoff_plan flags a missing required answer", async () => {
    const callResult = await client.callTool({
      name: "kickoff_plan",
      arguments: { project_type: "greenfield", answers: { PROJECT_NAME: "Acme" } },
    });
    const result = jsonOf<KickoffPlanResult>(callResult as { content?: unknown });
    expect(result.missing.length).toBeGreaterThan(0);
    expect(result.missing).toContain("LOCKED_DOCS");
  });
});

describe("kickoff prompt — MCP surface", () => {
  it("appears in prompts/list", async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toContain("kickoff");
  });

  it("walks the agent through the six steps and the two tool calls", async () => {
    const result = await client.getPrompt({ name: "kickoff", arguments: {} });
    expect(result.messages.length).toBeGreaterThan(0);
    const text = result.messages
      .map((m) => (m.content.type === "text" ? m.content.text : ""))
      .join("\n");
    expect(text).toMatch(/Step 1/);
    expect(text).toMatch(/Step 6/);
    expect(text).toMatch(/kickoff_questions/);
    expect(text).toMatch(/kickoff_plan/);
    expect(text).toMatch(/\{\{/); // instructs grepping for remaining {{ tokens
    expect(text).toMatch(/zero questions/i);
  });

  it("accepts an optional project_path argument", async () => {
    const result = await client.getPrompt({
      name: "kickoff",
      arguments: { project_path: "/repos/acme" },
    });
    const text = result.messages
      .map((m) => (m.content.type === "text" ? m.content.text : ""))
      .join("\n");
    expect(text).toContain("/repos/acme");
  });
});

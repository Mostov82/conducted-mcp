import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { BUNDLED_RESOURCES } from "../src/generated/guides.js";

const EXPECTED_URIS = [
  "conducted://guide/kickoff",
  "conducted://guide/goal-brief",
  "conducted://guide/intent-doc",
  "conducted://guide/session",
  "conducted://guide/standup",
  "conducted://template/goal-brief",
  "conducted://template/intent-doc",
  "conducted://template/session-log",
  "conducted://template/standup",
  "conducted://template/decision-log",
  "conducted://template/agent-conventions",
  "conducted://conventions",
];

let client: Client;

beforeAll(async () => {
  const server = createServer();
  client = new Client({ name: "smoke-test-client", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterAll(async () => {
  await client.close();
});

describe("Conducted MCP server — resource surface", () => {
  it("starts and enumerates exactly the expected resources", async () => {
    const { resources } = await client.listResources();
    const uris = resources.map((r) => r.uri).sort();
    expect(uris).toEqual([...EXPECTED_URIS].sort());
  });

  it("advertises both resources and tools capabilities", () => {
    const caps = client.getServerCapabilities();
    expect(caps?.resources).toBeDefined();
    expect(caps?.tools).toBeDefined();
  });

  it.each(EXPECTED_URIS)("reads back non-empty, correct content for %s", async (uri) => {
    const result = await client.readResource({ uri });
    expect(result.contents).toHaveLength(1);
    const content = result.contents[0]!;
    expect(content.uri).toBe(uri);
    expect(content.mimeType).toBe("text/markdown");
    expect(typeof content.text).toBe("string");

    const expected = BUNDLED_RESOURCES.find((r) => r.uri === uri);
    expect(expected, `bundled resource for ${uri}`).toBeDefined();
    expect((content.text as string).length).toBeGreaterThan(0);
    expect(content.text).toBe(expected!.text);
  });
});

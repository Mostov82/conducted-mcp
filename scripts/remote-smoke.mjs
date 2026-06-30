#!/usr/bin/env node
/**
 * remote-smoke.mjs — verify a deployed (or locally-served) Conducted MCP
 * Streamable HTTP endpoint over the network (CM-009).
 *
 *   node scripts/remote-smoke.mjs <url>
 *   MCP_REMOTE_URL=https://conducted-mcp.<acct>.workers.dev/mcp node scripts/remote-smoke.mjs
 *
 * A real MCP `Client` connects over the Streamable HTTP client transport and
 * asserts the full surface enumerates (12 resources + the kickoff prompt + 7
 * tools) and a sample tool call succeeds. Exits non-zero on any failure.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = process.argv[2] ?? process.env.MCP_REMOTE_URL;
if (!url) {
  console.error("Usage: node scripts/remote-smoke.mjs <mcp-endpoint-url>");
  console.error("   or: set MCP_REMOTE_URL");
  process.exit(2);
}

const EXPECTED_RESOURCE_COUNT = 12;
const EXPECTED_TOOLS = [
  "validate_artifact",
  "kickoff_questions",
  "kickoff_plan",
  "next_procedure",
  "standup_due",
  "evaluate_gate",
  "decision_log_guidance",
].sort();

const failures = [];
const check = (label, cond) => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${label}`);
  if (!cond) failures.push(label);
};

console.log(`Remote smoke test → ${url}\n`);
const client = new Client({ name: "remote-smoke", version: "0.0.0" });

try {
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));

  const { resources } = await client.listResources();
  check(`12 resources (got ${resources.length})`, resources.length === EXPECTED_RESOURCE_COUNT);

  const { tools } = await client.listTools();
  const toolNames = tools.map((t) => t.name).sort();
  check(
    `7 tools: ${EXPECTED_TOOLS.join(", ")}`,
    JSON.stringify(toolNames) === JSON.stringify(EXPECTED_TOOLS),
  );

  const { prompts } = await client.listPrompts();
  check("kickoff prompt listed", prompts.map((p) => p.name).includes("kickoff"));

  const callResult = await client.callTool({
    name: "next_procedure",
    arguments: { phase: "session_open" },
  });
  const text = (callResult.content ?? []).find((c) => c.type === "text")?.text;
  const parsed = text ? JSON.parse(text) : null;
  check("sample tool call (next_procedure session_open)", parsed?.phase === "session_open");
} catch (error) {
  console.error("\nConnection/error:", error?.message ?? error);
  failures.push("connect");
} finally {
  await client.close().catch(() => {});
}

console.log(failures.length === 0 ? "\nALL PASS\n" : `\n${failures.length} FAILED\n`);
// Set the exit code and let the event loop drain naturally rather than forcing
// process.exit() (which can race async-handle teardown on some platforms).
process.exitCode = failures.length === 0 ? 0 : 1;

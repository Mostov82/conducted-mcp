#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

/**
 * stdio entry point. stdout is reserved for the MCP transport — all diagnostics
 * go to stderr so they never corrupt the protocol stream.
 */
async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[conducted-mcp] server started on stdio");
}

main().catch((error: unknown) => {
  console.error("[conducted-mcp] fatal:", error);
  process.exit(1);
});

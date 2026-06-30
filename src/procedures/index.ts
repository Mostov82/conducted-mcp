/**
 * Procedure advisor (CM-004) — the pure layer behind the `next_procedure` tool.
 *
 * Model C (locked): pure functions. The agent passes its current phase (+ optional
 * facts); the server returns the ordered procedure, what to read first, and the
 * escalation points to watch — encoded from the bundled guides and conventions,
 * never read from disk.
 */
export { PHASES } from "./types.js";
export type { Phase, Procedure, ProcedureFacts } from "./types.js";
export { nextProcedure } from "./procedures.js";

/**
 * Shared types for the procedure advisor (CM-004).
 *
 * Model C (locked): `nextProcedure` is a pure function. The agent passes the
 * phase it is in (+ optional facts); the server returns the ordered procedure,
 * what to read first, and the escalation points to watch — derived only from the
 * encoded procedures, never read from disk.
 */

/**
 * The phases of the methodology loop a connecting agent can be in. A const tuple
 * so it drives both the `Phase` union and the Zod enum at the tool boundary.
 */
export const PHASES = [
  "kickoff",
  "goal_brief",
  "intent_doc",
  "session_open",
  "session_active",
  "session_close",
  "standup",
] as const;

/** One phase of the methodology loop. */
export type Phase = (typeof PHASES)[number];

/**
 * Optional facts the agent supplies to tailor a phase's output — e.g. a ticket id
 * woven into the reads-first paths. All optional; the server invents nothing.
 */
export interface ProcedureFacts {
  /** The ticket id in play, e.g. "CM-004". */
  ticket?: string;
  /** The planning work directory, e.g. "work". Defaults to "work" when absent. */
  work_dir?: string;
  /** The parent Goal Brief id, e.g. "GB-01". */
  goal_brief?: string;
}

/**
 * The stable result shape returned by `nextProcedure` and the `next_procedure`
 * tool.
 *
 * - `steps`             — the ordered procedure for this phase.
 * - `reads_first`       — what to read/open before acting.
 * - `escalation_points` — conditions that should stop the agent for human judgment.
 * - `notes`             — optional phase-specific emphasis.
 */
export interface Procedure {
  phase: Phase;
  steps: string[];
  reads_first: string[];
  escalation_points: string[];
  notes?: string;
}

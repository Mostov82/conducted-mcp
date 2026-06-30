/**
 * Shared types for the artifact validators.
 *
 * Model C (locked): validators are pure functions. Input is the caller-supplied
 * artifact text; output is this plain result object. The server never reads the
 * artifact from disk — the agent that wrote it passes the `content` string in.
 */

/**
 * The set of valid artifact-type discriminators (a const tuple so it can drive
 * both the `ArtifactType` union and a Zod enum at the tool boundary).
 */
export const ARTIFACT_TYPES = ["goal_brief", "intent_doc", "session_log", "standup"] as const;

/** The four core methodology artifacts this server can validate. */
export type ArtifactType = (typeof ARTIFACT_TYPES)[number];

/**
 * The stable result shape returned by every validator and by the
 * `validate_artifact` tool.
 *
 * - `valid`   — true iff `missing` is empty.
 * - `missing` — required sections that are absent, empty, or contain only
 *               unmodified template placeholder text (blocking).
 * - `warnings`— sections that are present but thin / likely under-filled
 *               (non-blocking; advisory only).
 */
export interface ValidationResult {
  valid: boolean;
  missing: string[];
  warnings: string[];
}

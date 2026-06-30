/**
 * Artifact validators — the pure judgment layer behind the `validate_artifact`
 * tool. Strict, side-effect-free completeness checks for the four core
 * methodology artifacts (DECISIONS.md D5, Model C).
 *
 * The required-section rules encoded here mirror the bundled templates
 * (`conducted://template/*`). If a template ever changes its required sections,
 * this rule set must be re-aligned — surface that drift rather than silently
 * reconciling (CM-002 intent doc, CONTEXT NOTES).
 */
import type { ArtifactType, ValidationResult } from "./types.js";
import { validateGoalBrief } from "./goalBrief.js";
import { validateIntentDoc } from "./intentDoc.js";
import { validateSessionLog } from "./sessionLog.js";
import { validateStandup } from "./standup.js";

export type { ArtifactType, ValidationResult } from "./types.js";
export { ARTIFACT_TYPES } from "./types.js";
export { validateGoalBrief } from "./goalBrief.js";
export { validateIntentDoc } from "./intentDoc.js";
export { validateSessionLog } from "./sessionLog.js";
export { validateStandup } from "./standup.js";

const VALIDATORS: Record<ArtifactType, (content: string) => ValidationResult> = {
  goal_brief: validateGoalBrief,
  intent_doc: validateIntentDoc,
  session_log: validateSessionLog,
  standup: validateStandup,
};

/**
 * Validate an artifact's text against the methodology's required structure for
 * its type. Returns `{ valid, missing, warnings }`:
 *   - `missing`  — required sections absent, empty, or placeholder-only (blocking)
 *   - `warnings` — sections present but thin / likely under-filled (advisory)
 */
export function validateArtifact(artifactType: ArtifactType, content: string): ValidationResult {
  return VALIDATORS[artifactType](content);
}

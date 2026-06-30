/**
 * Session Log validator.
 *
 * Required sections (mirroring `conducted://template/session-log`):
 *   WHAT HAPPENED, DECISIONS MADE, ESCALATIONS FIRED (present; literal "None"
 *   is valid), ACCEPTANCE CRITERIA STATUS, GROWTH OBSERVATION (non-empty).
 *
 * GROWTH OBSERVATION is one of the two "learning" fields the methodology
 * requires (DECISIONS.md D5) — an empty one fails validation.
 */
import type { ValidationResult } from "./types.js";
import { runRules, type SectionRule } from "./core.js";

const RULES: readonly SectionRule[] = [
  { heading: "WHAT HAPPENED", thinUnder: 25 },
  { heading: "DECISIONS MADE" },
  // ESCALATIONS FIRED: present with any substantive content. A literal "None"
  // is substantive (no unfilled "[...]" slot), so the common case passes.
  { heading: "ESCALATIONS FIRED" },
  { heading: "ACCEPTANCE CRITERIA STATUS" },
  { heading: "GROWTH OBSERVATION", thinUnder: 25 },
];

/** Validate a Session Log's text against the methodology's required structure. */
export function validateSessionLog(content: string): ValidationResult {
  return runRules(content, RULES);
}

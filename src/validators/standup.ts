/**
 * Standup validator.
 *
 * Required sections (mirroring `conducted://template/standup`):
 *   WHAT SHIPPED, WHAT THE GATE PRODUCED, METHODOLOGY OBSERVATIONS (non-empty),
 *   DEPENDENCY INTERSECTIONS, WHAT CHANGES FOR THE NEXT CYCLE.
 *
 * METHODOLOGY OBSERVATIONS is one of the two "learning" fields the methodology
 * requires (DECISIONS.md D5) — an empty one fails validation.
 */
import type { ValidationResult } from "./types.js";
import { runRules, type SectionRule } from "./core.js";

const RULES: readonly SectionRule[] = [
  { heading: "WHAT SHIPPED" },
  { heading: "WHAT THE GATE PRODUCED", thinUnder: 25 },
  { heading: "METHODOLOGY OBSERVATIONS", thinUnder: 25 },
  { heading: "DEPENDENCY INTERSECTIONS" },
  { heading: "WHAT CHANGES FOR THE NEXT CYCLE" },
];

/** Validate a Standup's text against the methodology's required structure. */
export function validateStandup(content: string): ValidationResult {
  return runRules(content, RULES);
}

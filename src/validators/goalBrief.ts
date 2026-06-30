/**
 * Goal Brief validator.
 *
 * Required sections (mirroring `conducted://template/goal-brief`):
 *   BUSINESS GOAL, INTERPRETED INTENT, DEFINITION OF DONE,
 *   GATE LIST (≥1 gate), DECOMPOSITION (≥1 ticket row).
 */
import type { ValidationResult } from "./types.js";
import { runRules, type SectionRule } from "./core.js";
import { countSubstantiveTopLevelBullets, countFilledTicketRows } from "./sections.js";

const RULES: readonly SectionRule[] = [
  { heading: "BUSINESS GOAL", thinUnder: 25 },
  { heading: "INTERPRETED INTENT", thinUnder: 25 },
  { heading: "DEFINITION OF DONE" },
  {
    // GATE LIST: ≥1 filled gate. A gate is a top-level list item; the unmodified
    // template gate keeps an unfilled "[Decision …]" slot and so is not counted,
    // and an indented "  - *Resolution:*" sub-line is not a gate.
    heading: "GATE LIST",
    evaluate: (section) => {
      if (!section || countSubstantiveTopLevelBullets(section.body) < 1) {
        return { missing: ["GATE LIST (≥1 gate)"], warnings: [] };
      }
      return { missing: [], warnings: [] };
    },
  },
  {
    // DECOMPOSITION: ≥1 ticket row with a real id in the Ticket column.
    heading: "DECOMPOSITION",
    evaluate: (section) => {
      if (!section) return { missing: ["DECOMPOSITION"], warnings: [] };
      if (countFilledTicketRows(section.body) < 1) {
        return { missing: ["DECOMPOSITION (≥1 ticket row)"], warnings: [] };
      }
      return { missing: [], warnings: [] };
    },
  },
];

/** Validate a Goal Brief's text against the methodology's required structure. */
export function validateGoalBrief(content: string): ValidationResult {
  return runRules(content, RULES);
}

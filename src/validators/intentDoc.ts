/**
 * Intent Document validator.
 *
 * Required sections (mirroring `conducted://template/intent-doc`):
 *   GOAL, SCOPE BOUNDARY (both IN and OUT non-empty),
 *   ACCEPTANCE CRITERIA (≥1), ESCALATION TRIGGERS (≥1).
 */
import type { ValidationResult } from "./types.js";
import { runRules, type SectionRule } from "./core.js";
import { hasMeaningfulContent, type Section } from "./sections.js";

/** SCOPE BOUNDARY needs substantive content under BOTH the `IN:` and `OUT:` sub-labels. */
function evaluateScopeBoundary(section: Section | undefined): {
  missing: string[];
  warnings: string[];
} {
  if (!section) return { missing: ["SCOPE BOUNDARY"], warnings: [] };

  const lines = section.body.split(/\r?\n/);
  const inIdx = lines.findIndex((l) => /^\*\*in:?\*\*/i.test(l.trim()));
  const outIdx = lines.findIndex((l) => /^\*\*out:?\*\*/i.test(l.trim()));
  const missing: string[] = [];

  if (inIdx === -1) {
    missing.push("SCOPE BOUNDARY (IN)");
  } else {
    const end = outIdx > inIdx ? outIdx : lines.length;
    if (!hasMeaningfulContent(lines.slice(inIdx, end).join("\n"))) {
      missing.push("SCOPE BOUNDARY (IN)");
    }
  }

  if (outIdx === -1) {
    missing.push("SCOPE BOUNDARY (OUT)");
  } else {
    if (!hasMeaningfulContent(lines.slice(outIdx).join("\n"))) {
      missing.push("SCOPE BOUNDARY (OUT)");
    }
  }

  return { missing, warnings: [] };
}

const RULES: readonly SectionRule[] = [
  { heading: "GOAL", thinUnder: 25 },
  { heading: "SCOPE BOUNDARY", evaluate: evaluateScopeBoundary },
  { heading: "ACCEPTANCE CRITERIA", label: "ACCEPTANCE CRITERIA (≥1)" },
  { heading: "ESCALATION TRIGGERS", label: "ESCALATION TRIGGERS (≥1)" },
];

/** Validate an Intent Document's text against the methodology's required structure. */
export function validateIntentDoc(content: string): ValidationResult {
  return runRules(content, RULES);
}

/**
 * Shared rule-runner for the artifact validators.
 *
 * Each validator declares a list of required-section rules; this runner applies
 * them against the parsed sections and assembles the `{ valid, missing, warnings }`
 * result. Pure — no I/O.
 */
import type { ValidationResult } from "./types.js";
import { parseSections, hasMeaningfulContent, meaningfulLength, type Section } from "./sections.js";

/**
 * A required-section rule. By default a section passes when it is present and
 * holds substantive (non-placeholder) content. Provide `evaluate` for sections
 * with structure beyond "has content" (e.g. SCOPE BOUNDARY, DECOMPOSITION).
 */
export interface SectionRule {
  /** Normalized (UPPERCASE) heading to look up — see `normalizeHeading`. */
  heading: string;
  /** Label reported in `missing` when the default check fails (defaults to `heading`). */
  label?: string;
  /** If set, a present section with substantive length below this emits a thin-ness warning. */
  thinUnder?: number;
  /** Custom evaluation for structured sections. Receives the section or `undefined` if absent. */
  evaluate?: (section: Section | undefined) => { missing: string[]; warnings: string[] };
}

/** Run a rule set against artifact `content` and produce the validation result. */
export function runRules(content: string, rules: readonly SectionRule[]): ValidationResult {
  const sections = parseSections(content);
  const missing: string[] = [];
  const warnings: string[] = [];

  for (const rule of rules) {
    const section = sections.get(rule.heading);
    if (rule.evaluate) {
      const result = rule.evaluate(section);
      missing.push(...result.missing);
      warnings.push(...result.warnings);
      continue;
    }
    const label = rule.label ?? rule.heading;
    if (!section || !hasMeaningfulContent(section.body)) {
      missing.push(label);
    } else if (rule.thinUnder !== undefined && meaningfulLength(section.body) < rule.thinUnder) {
      warnings.push(`${label} is present but looks thin`);
    }
  }

  return { valid: missing.length === 0, missing, warnings };
}

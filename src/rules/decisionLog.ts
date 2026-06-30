/**
 * `decision_log_guidance` — does a situation belong in the Decision Log?
 *
 * Encodes the standup guide's Decision-Log "when to use it" rules: log when an
 * escalation trigger fired (and cannot wait for a standup), a gate resolved with
 * cross-cutting effect, a scope question affects more than one ticket, or an
 * agent decision was overridden with architectural significance. A decision that
 * lives only within one session needs no Decision-Log entry — the session notes
 * suffice. Pure — no I/O.
 */
import type { DecisionLogGuidanceResult, DecisionSituation } from "./types.js";

/** The Context / Trigger / Decision / Rationale / Affects skeleton (decision-log template). */
export const DECISION_ENTRY_TEMPLATE = [
  "### DECISION — YYYY-MM-DD",
  "",
  "**Context:** [What happened that required a decision]",
  "**Trigger:** [Escalation trigger that fired, or what prompted this]",
  "**Decision:** [What was decided, specifically]",
  "**Rationale:** [Why this and not the alternatives]",
  "**Affects:** [Tickets, components, or future work affected]",
].join("\n");

export function decisionLogGuidance(situation: DecisionSituation = {}): DecisionLogGuidanceResult {
  const reasons: string[] = [];
  if (situation.escalation_fired) {
    reasons.push("an escalation trigger fired and the decision cannot wait for a standup");
  }
  if (situation.gate_resolved_cross_cutting) {
    reasons.push("a gate was resolved with cross-cutting effect");
  }
  if (situation.affects_multiple_tickets) {
    reasons.push("a scope question affects more than one ticket");
  }
  if (situation.override_architectural) {
    reasons.push("an agent decision was overridden with architectural significance");
  }

  // Cross-session significance (any reason above) wins over a confined flag — the
  // guide logs such decisions "unless [they have] significance beyond that session."
  if (reasons.length === 0) {
    const reason = situation.confined_to_one_session
      ? "The decision is confined to a single session — the session notes suffice; the " +
        "Decision Log is for decisions with significance beyond one session."
      : "No cross-session significance — record it in the session notes. The Decision Log is " +
        "reserved for decisions that cross session boundaries or cannot wait for a standup.";
    return { should_log: false, reason };
  }

  return {
    should_log: true,
    reason: `Log it: ${reasons.join("; ")}.`,
    entry_template: DECISION_ENTRY_TEMPLATE,
  };
}

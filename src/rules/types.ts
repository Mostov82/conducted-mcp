/**
 * Shared types for the rule engines (CM-005).
 *
 * Model C (locked): each rule is a pure function — a stateless judgment over the
 * facts the agent supplies. The server holds nothing and reads nothing from disk
 * (`evaluate_gate` parses a goal-brief string the *agent* passes in).
 */

// --- standup_due ------------------------------------------------------------

/**
 * Facts for the standup-due judgment. All optional and agent-supplied. Working
 * days are an *input*, never computed from a hardcoded calendar — the working
 * week varies by team (CM-005 escalation trigger #4).
 */
export interface StandupFacts {
  /** A deliverable gate was reached this cycle. */
  gate_reached?: boolean;
  /** A dependency intersection (a handoff between tickets) occurred. */
  dependency_intersection?: boolean;
  /** Working days elapsed since the last standup (the solo weekly trigger uses > 5). */
  working_days_since_last_standup?: number;
  /** Last standup date — informational only; not used to compute working days. */
  last_standup_date?: string;
  /** Today's date — informational only; not used to compute working days. */
  today?: string;
}

/** Why a standup is (or is not) due, in trigger-priority order. */
export type StandupReason = "gate" | "intersection" | "weekly" | "none";

/** Result of the standup-due judgment. */
export interface StandupDueResult {
  due: boolean;
  reason: StandupReason;
  detail: string;
}

// --- evaluate_gate ----------------------------------------------------------

/** A single gate's resolution state (the structured input path). */
export interface GateRef {
  id: string;
  resolved: boolean;
}

/**
 * Input for the gate evaluation: either a structured gate list, or a goal-brief
 * `content` string whose GATE LIST checkboxes are parsed (reusing the CM-002
 * section parser). If both are present, the structured list wins.
 */
export interface GateInput {
  gates?: GateRef[];
  content?: string;
}

/** Result of the gate evaluation. `may_begin === all_resolved` (the goal-brief rule). */
export interface EvaluateGateResult {
  all_resolved: boolean;
  unresolved: string[];
  may_begin: boolean;
}

// --- decision_log_guidance --------------------------------------------------

/**
 * The situation to judge against the Decision-Log "when to use it" rules. All
 * optional booleans; the agent sets whichever apply.
 */
export interface DecisionSituation {
  /** An escalation trigger fired and the decision cannot wait for a standup. */
  escalation_fired?: boolean;
  /** A gate was resolved with cross-cutting effect. */
  gate_resolved_cross_cutting?: boolean;
  /** A scope question affects more than one ticket. */
  affects_multiple_tickets?: boolean;
  /** An agent decision was overridden, and the override has architectural significance. */
  override_architectural?: boolean;
  /** The decision lives entirely within one session (session notes suffice). */
  confined_to_one_session?: boolean;
}

/** Result of the decision-log guidance. `entry_template` is present iff `should_log`. */
export interface DecisionLogGuidanceResult {
  should_log: boolean;
  reason: string;
  entry_template?: string;
}

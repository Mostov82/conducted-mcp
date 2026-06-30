/**
 * Rule engines (CM-005) — the pure layer behind the `standup_due`, `evaluate_gate`,
 * and `decision_log_guidance` tools.
 *
 * Model C (locked): stateless judgments over agent-supplied facts. The server
 * holds nothing and reads nothing from disk — `evaluate_gate` parses a goal-brief
 * string the agent passes in (reusing the CM-002 section parser).
 */
export type {
  StandupFacts,
  StandupReason,
  StandupDueResult,
  GateRef,
  GateInput,
  EvaluateGateResult,
  DecisionSituation,
  DecisionLogGuidanceResult,
} from "./types.js";
export { standupDue, WEEKLY_THRESHOLD } from "./standupDue.js";
export { evaluateGate, parseGateList } from "./evaluateGate.js";
export { decisionLogGuidance, DECISION_ENTRY_TEMPLATE } from "./decisionLog.js";

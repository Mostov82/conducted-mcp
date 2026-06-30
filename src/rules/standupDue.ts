/**
 * `standup_due` — is a standup due given the agent-supplied facts?
 *
 * Encodes the standup guide's triggers, in priority order:
 *   1. a deliverable gate reached       → due ("gate")        — mandatory in solo work
 *   2. else a dependency intersection   → due ("intersection")
 *   3. else > 5 working days elapsed    → due ("weekly")
 *   4. else                             → not due ("none")
 *
 * Working days are an input, never computed from a calendar (the working week
 * varies by team — CM-005 escalation trigger #4). Pure — no I/O.
 */
import type { StandupDueResult, StandupFacts } from "./types.js";

/** The solo weekly trigger fires after strictly more than this many working days. */
export const WEEKLY_THRESHOLD = 5;

export function standupDue(facts: StandupFacts = {}): StandupDueResult {
  if (facts.gate_reached === true) {
    return {
      due: true,
      reason: "gate",
      detail:
        "A deliverable gate was reached — write the standup before opening the next session " +
        "(a deliverable gate is a mandatory standup trigger in the solo variant).",
    };
  }

  if (facts.dependency_intersection === true) {
    return {
      due: true,
      reason: "intersection",
      detail:
        "A dependency intersection occurred — one ticket's output became another's input. " +
        "The handoff is the trigger; synchronize at the standup.",
    };
  }

  const workingDays = facts.working_days_since_last_standup;
  if (typeof workingDays === "number" && workingDays > WEEKLY_THRESHOLD) {
    return {
      due: true,
      reason: "weekly",
      detail:
        `${workingDays} working days since the last standup (> ${WEEKLY_THRESHOLD}) — write a ` +
        "weekly standup so the team does not drift too long without synchronization.",
    };
  }

  let detail =
    "No deliverable gate, no dependency intersection, and not more than " +
    `${WEEKLY_THRESHOLD} working days since the last standup — no standup due.`;
  if (
    workingDays === undefined &&
    (facts.last_standup_date !== undefined || facts.today !== undefined)
  ) {
    detail +=
      " (Working-day count was not supplied; the weekly trigger is measured in working days, " +
      "which vary by team — pass working_days_since_last_standup to evaluate it.)";
  }
  return { due: false, reason: "none", detail };
}

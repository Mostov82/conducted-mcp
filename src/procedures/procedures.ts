/**
 * The phase → procedure mapping, encoded as typed data drawn from the bundled
 * guides and `AGENT_CONVENTIONS` (CM-004).
 *
 * Source coupling (as with CM-002's template coupling): each phase's steps cite
 * the guide/conventions section they come from. If a guide's procedure changes,
 * this encoded data must be re-aligned — surface the drift, do not silently
 * reconcile. Pure data + pure string tailoring; no I/O.
 *
 * Token convention: `{ticket}`, `{work_dir}`, and `{goal_brief}` in any string
 * are replaced from the caller's `facts` (with readable defaults when absent), so
 * a phase can weave concrete paths into its reads-first list.
 */
import type { Phase, Procedure, ProcedureFacts } from "./types.js";

/** Base procedures, keyed by phase. Strings may carry `{ticket}`/`{work_dir}`/`{goal_brief}` tokens. */
const PROCEDURES: Record<Phase, Omit<Procedure, "phase">> = {
  kickoff: {
    steps: [
      "Step 1 — Read the project before scaffolding it: existing planning/architecture docs, naming decisions, the repo structure. Decide greenfield vs brownfield.",
      "Step 2 — Call kickoff_questions(project_type, detected?) to get the branched interview.",
      "Step 3 — Conduct the interview with the human; confirm or correct every pre-filled/inferred value. LOCKED_DOCS is human judgment, never inferred.",
      "Step 4 — Call kickoff_plan(project_type, answers, detected?, existing?); if `missing` is non-empty the plan is not ready — go back to the human.",
      "Step 5 — Write each planned file verbatim, honouring its action (create / review / skip); never overwrite an existing AGENT_CONVENTIONS.md.",
      "Step 6 — Verify (directory tree present; grep for any remaining `{{` tokens), then surface the work-dir name, the locked-decision docs, and every open question.",
    ],
    reads_first: [
      "conducted://guide/kickoff (the 6-step protocol — the authority)",
      "conducted://template/agent-conventions (the skeleton kickoff_plan fills)",
    ],
    escalation_points: [
      "If you cannot find enough to answer the conventions questions, STOP and ask the human — a conventions doc written from guesses is worse than none.",
      "Do not invent conventions the project has not decided; mark adopted defaults as defaults awaiting ratification, or leave them open.",
      "Finishing with zero questions for the human means you guessed at something — surface the judgment calls.",
    ],
    notes: "The kickoff is run once per project; it is the front door, not a session.",
  },

  goal_brief: {
    steps: [
      "Write the Business Goal in its original language — do not translate yet.",
      "Write the Interpreted Intent — the translation into development terms; make implicit assumptions explicit.",
      "Write the Definition of Done — write the 'Not in scope' list FIRST, then Functional, Operational, Quality.",
      "List the Constraints — everything fixed and non-negotiable.",
      "Write the Gate List — decisions that must be resolved BEFORE work begins; each named, assigned to a human, resolved inline.",
      "Write the Decomposition (the intent-doc table) BEFORE opening any session.",
    ],
    reads_first: ["conducted://guide/goal-brief", "conducted://template/goal-brief"],
    escalation_points: [
      "Gates are human judgment calls — a gate silently resolved inside a session is an agent decision a human never made. Close gates before dependent sessions start.",
      "If the brief generates only one intent doc it may belong in a session note; if more than ten, the goal may need splitting.",
    ],
    notes:
      "Write the 'not in scope' list before the functional list — it closes the scope boundary first.",
  },

  intent_doc: {
    steps: [
      "Write the Goal — what this ticket accomplishes, in plain language.",
      "Write the Scope Boundary — explicit IN and OUT lists. The OUT list is the most important field; name adjacent things that might seem in scope.",
      "Write the Acceptance Criteria — verifiable conditions for 'done', written before the session.",
      "Write the Escalation Triggers — specific, predictive conditions under which the agent must stop and surface rather than resolve.",
      "Write the Context Notes — what the agent would otherwise derive incorrectly from general knowledge.",
      "Leave the Session Notes section as an append-only scaffold for later sessions.",
    ],
    reads_first: [
      "conducted://guide/intent-doc",
      "conducted://template/intent-doc",
      "{work_dir}/goal-briefs/{goal_brief}.md (the parent Goal Brief)",
    ],
    escalation_points: [
      "If you cannot write the acceptance criteria, you do not know what you are building yet — resolve that before the session.",
      "A vague trigger ('if anything unexpected comes up') is an abdication, not a trigger — name the condition specifically.",
      "Name any architectural decision that affects other tickets as a trigger rather than letting a session resolve it.",
    ],
    notes:
      "An intent doc must define the work precisely enough that an agent need make no architectural decision mid-session.",
  },

  session_open: {
    steps: [
      "Read the intent doc end-to-end — do not skim, do not start from memory.",
      "Re-read the locked decisions it references — they are the contract.",
      "Verify prerequisites are installed and reachable; if anything required is missing, do not start — surface, then stop.",
      "Confirm your understanding of the scope boundary (what is IN and OUT) before producing anything.",
      "Review open escalation triggers from prior sessions and any open Decision Log items that affect this ticket; resolve them first.",
      "Open the session log and update it continuously as you work — not as a retrospective.",
    ],
    reads_first: [
      "{work_dir}/intent-docs/{ticket}.md (the contract for this session)",
      "../../AGENT_CONVENTIONS.md (or the project's conventions doc)",
      "the locked-decision docs the intent doc names",
      "{work_dir}/session-logs/ (prior logs) and the Decision Log",
    ],
    escalation_points: [
      "If you cannot truthfully say you have read and understood the intent doc and the locked decisions it references, do not begin.",
      "If any required file is unreachable, STOP and surface — do not improvise from what you can see.",
    ],
    notes: "Open your session log at {work_dir}/session-logs/{ticket}_YYYY-MM-DD.md.",
  },

  session_active: {
    steps: [
      "Stay within the intent doc's IN/OUT scope boundary; agents extend by default, so treat the OUT list as a hard stop.",
      "Update the session log continuously — decisions made, what was built, escalations as they occur.",
      "When an escalation trigger fires: stop the affected thread, write it in the log, surface it, and do not resolve it unilaterally.",
      "Record any decision not pre-specified in the intent doc (including agent choices you accept and overrides).",
      "Note any 'while I'm here, let me also…' temptation under carry-forward — do not act on it.",
    ],
    reads_first: [
      "{work_dir}/intent-docs/{ticket}.md (scope boundary + escalation triggers)",
      "{work_dir}/session-logs/{ticket}_YYYY-MM-DD.md (your open log)",
    ],
    escalation_points: [
      "Anything touching architecture, shared interfaces, or other tickets is a trigger — stop.",
      "A scope question where 'just add it' crosses the OUT boundary is a trigger.",
      "An in-session change to shared CI/infra outside the ticket's scope is an escalation, not a silent edit.",
      "If it feels like a judgment call the human should make but no listed trigger covers it, treat it as an unlisted trigger and surface anyway.",
    ],
  },

  session_close: {
    steps: [
      "Review the acceptance criteria and mark each met / not met.",
      "Finish the session log (it was written continuously, not reconstructed now); record the end time.",
      "Append a brief entry to the intent doc's SESSION NOTES section — do NOT edit prior entries.",
      "Capture follow-up work as new intent-doc seeds rather than extending this ticket's scope.",
      "Write the growth observation — one observation about the agent, the methodology, or your approach.",
      "If the ticket is complete: confirm criteria and open/finalise the PR. If paused: note explicitly what's next.",
    ],
    reads_first: [
      "{work_dir}/intent-docs/{ticket}.md (acceptance criteria + SESSION NOTES)",
      "{work_dir}/session-logs/{ticket}_YYYY-MM-DD.md (your log)",
    ],
    escalation_points: [
      "Do not edit prior session-log or SESSION NOTES entries — they are append-only.",
      "Work the session revealed that was not in the ticket becomes a new intent-doc seed, not a scope extension.",
    ],
    notes: "A two-hour session with no log has, from the methodology's view, produced nothing.",
  },

  standup: {
    steps: [
      "Confirm the trigger: a deliverable gate, a dependency intersection, or a weekly review (in solo work, trigger it explicitly — it will not happen on its own).",
      "Write WHAT SHIPPED — which tickets completed and what they produced.",
      "Write WHAT THE GATE PRODUCED — the concrete observable state of the system now, not just 'ticket X is done'.",
      "Write METHODOLOGY OBSERVATIONS — what the process got right or wrong this cycle (required).",
      "Write DEPENDENCY INTERSECTIONS — which handoffs happened and whether they were clean.",
      "Write WHAT CHANGES FOR THE NEXT CYCLE — which tickets open next, parallelism, ordering.",
    ],
    reads_first: [
      "conducted://guide/standup",
      "conducted://template/standup",
      "{work_dir}/standups/ (prior standups carry the running observations)",
    ],
    escalation_points: [
      "METHODOLOGY OBSERVATIONS is required — an empty one fails validation; it is the field by which the methodology learns.",
      "In a solo context the standup is the first ceremony to disappear when work goes well — treat deliverable gates as mandatory triggers.",
    ],
    notes: "Standups are written at cycle-gate boundaries, not after every session.",
  },
};

const DEFAULT_WORK_DIR = "work";

/** Replace `{ticket}`/`{work_dir}`/`{goal_brief}` tokens with facts (readable defaults when absent). */
function fill(text: string, facts: ProcedureFacts): string {
  return text
    .replaceAll("{work_dir}", facts.work_dir?.replace(/\/+$/, "") || DEFAULT_WORK_DIR)
    .replaceAll("{ticket}", facts.ticket || "<TICKET>")
    .replaceAll("{goal_brief}", facts.goal_brief || "<GOAL_BRIEF>");
}

/**
 * Return the procedure for a phase, with any caller `facts` woven into the text.
 * Pure — the result is derived only from the encoded procedures above.
 */
export function nextProcedure(phase: Phase, facts: ProcedureFacts = {}): Procedure {
  const base = PROCEDURES[phase];
  const result: Procedure = {
    phase,
    steps: base.steps.map((s) => fill(s, facts)),
    reads_first: base.reads_first.map((s) => fill(s, facts)),
    escalation_points: base.escalation_points.map((s) => fill(s, facts)),
  };
  if (base.notes !== undefined) result.notes = fill(base.notes, facts);
  return result;
}

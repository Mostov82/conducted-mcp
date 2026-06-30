import { describe, it, expect } from "vitest";
import { nextProcedure, PHASES } from "../src/procedures/index.js";
import type { Phase } from "../src/procedures/index.js";

describe("nextProcedure — every phase is complete", () => {
  it.each(PHASES)("returns non-empty steps/reads_first/escalation_points for %s", (phase) => {
    const p = nextProcedure(phase);
    expect(p.phase).toBe(phase);
    expect(p.steps.length).toBeGreaterThan(0);
    expect(p.reads_first.length).toBeGreaterThan(0);
    expect(p.escalation_points.length).toBeGreaterThan(0);
    // No empty/blank entries.
    for (const list of [p.steps, p.reads_first, p.escalation_points]) {
      expect(list.every((s) => s.trim().length > 0)).toBe(true);
    }
  });
});

describe("nextProcedure — load-bearing items per phase", () => {
  const joined = (phase: Phase, facts = {}) => {
    const p = nextProcedure(phase, facts);
    return [...p.steps, ...p.reads_first, ...p.escalation_points, p.notes ?? ""].join("\n");
  };

  it("session_open includes opening the session log and reading the intent doc", () => {
    const text = joined("session_open");
    expect(text).toMatch(/intent doc/i);
    expect(text).toMatch(/session log/i);
    // §1 "do not begin" gate appears as an escalation point.
    expect(nextProcedure("session_open").escalation_points.join("\n")).toMatch(/do not begin/i);
  });

  it("session_close includes the append-only SESSION NOTES rule", () => {
    const p = nextProcedure("session_close");
    expect(p.steps.join("\n")).toMatch(/SESSION NOTES/);
    const all = [...p.steps, ...p.escalation_points].join("\n");
    expect(all).toMatch(/do not edit prior|append-only/i);
  });

  it("standup flags methodology observations as required", () => {
    const p = nextProcedure("standup");
    const all = [...p.steps, ...p.escalation_points, p.notes ?? ""].join("\n");
    expect(all).toMatch(/methodology observations/i);
    expect(all).toMatch(/required/i);
  });

  it("intent_doc stresses the OUT scope list and verifiable acceptance criteria", () => {
    const text = joined("intent_doc");
    expect(text).toMatch(/OUT list/i);
    expect(text).toMatch(/acceptance criteria/i);
  });

  it("goal_brief writes 'not in scope' first and treats gates as human judgment", () => {
    const text = joined("goal_brief");
    expect(text).toMatch(/not in scope/i);
    expect(text).toMatch(/gate/i);
  });

  it("kickoff references the two kickoff tools and the zero-questions rule", () => {
    const text = joined("kickoff");
    expect(text).toMatch(/kickoff_questions/);
    expect(text).toMatch(/kickoff_plan/);
    expect(text).toMatch(/zero questions/i);
  });

  it("session_active treats out-of-scope CI/infra changes as escalations", () => {
    const text = nextProcedure("session_active").escalation_points.join("\n");
    expect(text).toMatch(/escalation, not a silent edit/i);
  });
});

describe("nextProcedure — facts tailoring", () => {
  it("weaves a ticket id and work dir into reads-first paths", () => {
    const p = nextProcedure("session_open", { ticket: "CM-004", work_dir: "work" });
    expect(p.reads_first.join("\n")).toContain("work/intent-docs/CM-004.md");
    expect(p.notes).toContain("work/session-logs/CM-004_");
  });

  it("uses readable placeholders when facts are absent", () => {
    const p = nextProcedure("session_open");
    expect(p.reads_first.join("\n")).toContain("work/intent-docs/<TICKET>.md");
  });

  it("normalizes a trailing slash on work_dir", () => {
    const p = nextProcedure("intent_doc", { work_dir: "planning/", goal_brief: "GB-01" });
    expect(p.reads_first.join("\n")).toContain("planning/goal-briefs/GB-01.md");
    expect(p.reads_first.join("\n")).not.toContain("planning//");
  });

  it("does not mutate the shared base data between calls", () => {
    const withFacts = nextProcedure("session_active", { ticket: "CM-004" });
    const without = nextProcedure("session_active");
    expect(withFacts.reads_first.join("\n")).toContain("CM-004");
    expect(without.reads_first.join("\n")).toContain("<TICKET>");
  });
});

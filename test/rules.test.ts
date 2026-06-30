import { describe, it, expect } from "vitest";
import {
  standupDue,
  evaluateGate,
  parseGateList,
  decisionLogGuidance,
  DECISION_ENTRY_TEMPLATE,
} from "../src/rules/index.js";

describe("standupDue — each trigger", () => {
  it("returns 'gate' when a deliverable gate was reached (highest priority)", () => {
    const r = standupDue({ gate_reached: true, dependency_intersection: true });
    expect(r).toMatchObject({ due: true, reason: "gate" });
    expect(r.detail).toMatch(/gate/i);
  });

  it("returns 'intersection' for a dependency handoff when no gate", () => {
    const r = standupDue({ dependency_intersection: true });
    expect(r).toMatchObject({ due: true, reason: "intersection" });
  });

  it("returns 'weekly' when more than five working days have elapsed", () => {
    expect(standupDue({ working_days_since_last_standup: 6 })).toMatchObject({
      due: true,
      reason: "weekly",
    });
  });

  it("does not fire weekly at exactly five working days", () => {
    expect(standupDue({ working_days_since_last_standup: 5 })).toMatchObject({
      due: false,
      reason: "none",
    });
  });

  it("returns 'none' when nothing triggers", () => {
    expect(standupDue({})).toMatchObject({ due: false, reason: "none" });
  });

  it("notes that working days are an input when only dates are supplied (trigger #4)", () => {
    const r = standupDue({ last_standup_date: "2026-06-20", today: "2026-06-30" });
    expect(r.reason).toBe("none");
    expect(r.detail).toMatch(/working_days_since_last_standup/);
  });
});

describe("evaluateGate — structured list path", () => {
  it("flags an open gate: may_begin false and names it in unresolved", () => {
    const r = evaluateGate({
      gates: [
        { id: "Gate 1: Runtime", resolved: true },
        { id: "Gate 2: Auth model", resolved: false },
      ],
    });
    expect(r.all_resolved).toBe(false);
    expect(r.may_begin).toBe(false);
    expect(r.unresolved).toEqual(["Gate 2: Auth model"]);
  });

  it("passes when all gates are resolved", () => {
    const r = evaluateGate({ gates: [{ id: "Gate 1", resolved: true }] });
    expect(r).toEqual({ all_resolved: true, unresolved: [], may_begin: true });
  });
});

describe("evaluateGate — parsed goal-brief path (reuses sections.ts)", () => {
  const briefWith = (g1: string, g2: string): string =>
    [
      "# GOAL BRIEF — GB-09",
      "",
      "## GATE LIST",
      "",
      `- [${g1}] **Gate 1:** Runtime is TypeScript — Human gate.`,
      "  - *Resolution:* Approved.",
      `- [${g2}] **Gate 2:** Auth model — Human gate.`,
      "  - *Resolution:*",
      "",
      "## DECOMPOSITION",
      "| Ticket | Title |",
      "|---|---|",
      "| CM-09 | x |",
    ].join("\n");

  it("parses the GATE LIST checkboxes out of a goal-brief string", () => {
    const gates = parseGateList(briefWith("x", " "));
    expect(gates).toEqual([
      { id: "Gate 1: Runtime is TypeScript — Human gate.", resolved: true },
      { id: "Gate 2: Auth model — Human gate.", resolved: false },
    ]);
  });

  it("flags an open gate from the parsed brief", () => {
    const r = evaluateGate({ content: briefWith("x", " ") });
    expect(r.may_begin).toBe(false);
    expect(r.unresolved).toEqual(["Gate 2: Auth model — Human gate."]);
  });

  it("passes when the brief's gates are all checked", () => {
    const r = evaluateGate({ content: briefWith("x", "x") });
    expect(r).toEqual({ all_resolved: true, unresolved: [], may_begin: true });
  });

  it("treats a brief with no GATE LIST as vacuously resolved", () => {
    expect(evaluateGate({ content: "# GOAL BRIEF\n\n## BUSINESS GOAL\nx" })).toEqual({
      all_resolved: true,
      unresolved: [],
      may_begin: true,
    });
  });

  it("prefers the structured list when both inputs are present", () => {
    const r = evaluateGate({
      gates: [{ id: "only", resolved: false }],
      content: briefWith("x", "x"),
    });
    expect(r.unresolved).toEqual(["only"]);
  });
});

describe("decisionLogGuidance — when to log", () => {
  it("logs a cross-cutting escalation and returns the entry template", () => {
    const r = decisionLogGuidance({ escalation_fired: true });
    expect(r.should_log).toBe(true);
    expect(r.entry_template).toBe(DECISION_ENTRY_TEMPLATE);
    expect(r.reason).toMatch(/escalation trigger fired/i);
  });

  it("logs a scope question affecting multiple tickets", () => {
    expect(decisionLogGuidance({ affects_multiple_tickets: true }).should_log).toBe(true);
  });

  it("does not log an in-session-only decision (session notes suffice)", () => {
    const r = decisionLogGuidance({ confined_to_one_session: true });
    expect(r.should_log).toBe(false);
    expect(r.entry_template).toBeUndefined();
    expect(r.reason).toMatch(/session notes suffice/i);
  });

  it("does not log when nothing significant is set", () => {
    expect(decisionLogGuidance({}).should_log).toBe(false);
  });

  it("cross-session significance overrides a confined flag", () => {
    expect(
      decisionLogGuidance({ override_architectural: true, confined_to_one_session: true })
        .should_log,
    ).toBe(true);
  });
});

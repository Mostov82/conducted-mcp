import { describe, it, expect } from "vitest";
import { buildPlan } from "../src/kickoff/index.js";
import type { DetectedFacts, KickoffAnswers, KickoffPlanResult } from "../src/kickoff/index.js";

const COMPLETE_ANSWERS: KickoffAnswers = {
  PROJECT_NAME: "Acme",
  WORK_DIR: "work/",
  TICKET_PREFIX: "AC",
  GOAL_BRIEF_PREFIX: "GB",
  PREREQS: "Node.js (LTS) + npm",
  LOCKED_DOCS: ["DECISIONS.md", "docs/architecture.md"],
  ENG_CONVENTIONS_LOCATION: "`CONTRIBUTING.md`",
  BRANCH_PATTERN: "ticket-AC-XXX-[short-slug]",
};

const EXPECTED_PATHS = [
  "work/goal-briefs/_template.md",
  "work/intent-docs/_template.md",
  "work/session-logs/_template.md",
  "work/standups/_template.md",
  "work/decision-log.md",
  "work/AGENT_CONVENTIONS.md",
];

function pathsOf(plan: KickoffPlanResult): string[] {
  return plan.files.map((f) => f.path);
}

describe("buildPlan — complete answers (greenfield)", () => {
  const plan = buildPlan("greenfield", COMPLETE_ANSWERS);

  it("is ready: no missing values", () => {
    expect(plan.missing).toEqual([]);
  });

  it("covers the four _template.md files, decision-log, and AGENT_CONVENTIONS", () => {
    expect(pathsOf(plan).sort()).toEqual([...EXPECTED_PATHS].sort());
  });

  it("leaves zero {{…}} tokens in any produced file", () => {
    for (const file of plan.files) {
      expect(file.content, `${file.path} has a stray token`).not.toMatch(/\{\{/);
    }
  });

  it("replaces front-matter tokens with the real values", () => {
    const intent = plan.files.find((f) => f.path.endsWith("intent-docs/_template.md"))!;
    expect(intent.content).toContain("work/AGENT_CONVENTIONS.md");
    expect(intent.content).toContain("Acme");
    expect(intent.content).toContain("AC-XXX");
    const conventions = plan.files.find((f) => f.path.endsWith("AGENT_CONVENTIONS.md"))!;
    expect(conventions.content).toContain("# Agent Conventions — Acme");
    expect(conventions.content).toContain("Node.js (LTS) + npm");
    expect(conventions.content).toContain("DECISIONS.md");
  });

  it("strips the self-deleting Kickoff note blockquote (and its {{TOKEN}} example)", () => {
    const conventions = plan.files.find((f) => f.path.endsWith("AGENT_CONVENTIONS.md"))!;
    expect(conventions.content).not.toMatch(/Kickoff note/i);
    expect(conventions.content).not.toMatch(/\{\{TOKEN\}\}/);
  });

  it("all files are 'create' when nothing exists yet", () => {
    expect(plan.files.every((f) => f.action === "create")).toBe(true);
  });

  it("a decided branch convention raises no open question", () => {
    expect(plan.open_questions).toEqual([]);
  });
});

describe("buildPlan — strict completeness (D5)", () => {
  it("names every absent required value in `missing` and is not ready", () => {
    const plan = buildPlan("greenfield", {});
    // WORK_DIR has a default, so it never goes missing; the other four required do.
    expect(plan.missing).toEqual(
      expect.arrayContaining(["PROJECT_NAME", "TICKET_PREFIX", "PREREQS", "LOCKED_DOCS"]),
    );
    expect(plan.missing).not.toContain("WORK_DIR");
  });

  it("substitutes a visible non-token sentinel for missing values (no stray {{…}})", () => {
    const plan = buildPlan("greenfield", {});
    const conventions = plan.files.find((f) => f.path.endsWith("AGENT_CONVENTIONS.md"))!;
    expect(conventions.content).toContain("[NOT PROVIDED — LOCKED_DOCS]");
    expect(conventions.content).not.toMatch(/\{\{/);
  });
});

describe("buildPlan — LOCKED_DOCS is human judgment, never inferred (trigger #2)", () => {
  const detected: DetectedFacts = { existing_docs: ["DECISIONS.md", "ARCHITECTURE.md"] };

  it("does not satisfy LOCKED_DOCS from detected facts on the plan path", () => {
    const answers: KickoffAnswers = {
      PROJECT_NAME: "Acme",
      TICKET_PREFIX: "AC",
      PREREQS: "Node + npm",
    };
    const plan = buildPlan("brownfield", answers, detected);
    expect(plan.missing).toContain("LOCKED_DOCS");
    expect(plan.open_questions.join(" ")).toMatch(/LOCKED_DOCS/);
  });
});

describe("buildPlan — brownfield detected pre-fill fallback", () => {
  const detected: DetectedFacts = {
    project_name: "Acme",
    language: "TypeScript",
    test_framework: "Vitest",
  };

  it("fills inferable values from detected when the human did not re-answer them", () => {
    const answers: KickoffAnswers = {
      TICKET_PREFIX: "AC",
      LOCKED_DOCS: ["DECISIONS.md"],
    };
    const plan = buildPlan("brownfield", answers, detected);
    expect(plan.missing).toEqual([]); // PROJECT_NAME + PREREQS come from detected
    const conventions = plan.files.find((f) => f.path.endsWith("AGENT_CONVENTIONS.md"))!;
    expect(conventions.content).toContain("# Agent Conventions — Acme");
    expect(conventions.content).toMatch(/TypeScript/);
  });
});

describe("buildPlan — undecided conventions surface as defaults", () => {
  it("adopts the branch default and raises an open question when not decided", () => {
    const answers: KickoffAnswers = { ...COMPLETE_ANSWERS };
    delete answers.BRANCH_PATTERN;
    const plan = buildPlan("greenfield", answers);
    expect(plan.missing).toEqual([]); // BRANCH_PATTERN is not required
    expect(plan.open_questions.join(" ")).toMatch(/Branch\/commit conventions/i);
    // The §6 caveat blockquote remains, marking the section as a proposed default.
    const conventions = plan.files.find((f) => f.path.endsWith("AGENT_CONVENTIONS.md"))!;
    expect(conventions.content).toMatch(/Adopt, edit, or remove/i);
    // The resolved default still carries the real ticket prefix.
    expect(conventions.content).toContain("ticket-AC-XXX-[short-slug]");
  });
});

describe("buildPlan — idempotent review mode", () => {
  const existing = {
    files: ["work/AGENT_CONVENTIONS.md", "work/decision-log.md", "work/goal-briefs/_template.md"],
  };
  const plan = buildPlan("greenfield", COMPLETE_ANSWERS, undefined, existing);

  it("never overwrites an existing conventions doc — marks it 'review'", () => {
    const conventions = plan.files.find((f) => f.path.endsWith("AGENT_CONVENTIONS.md"))!;
    expect(conventions.action).toBe("review");
    expect(plan.warnings.join(" ")).toMatch(/never overwritten/i);
  });

  it("marks other already-present files 'skip' and absent files 'create'", () => {
    const byPath = Object.fromEntries(plan.files.map((f) => [f.path, f.action]));
    expect(byPath["work/decision-log.md"]).toBe("skip");
    expect(byPath["work/goal-briefs/_template.md"]).toBe("skip");
    expect(byPath["work/intent-docs/_template.md"]).toBe("create");
  });

  it("warns when an inventory is supplied but empty (cannot confirm safety — trigger #3)", () => {
    const bare = buildPlan("greenfield", COMPLETE_ANSWERS, undefined, { files: [] });
    expect(bare.warnings.join(" ")).toMatch(/idempotence cannot be confirmed/i);
  });
});

describe("buildPlan — WORK_DIR normalization", () => {
  it("does not double-slash paths when WORK_DIR ends with a slash", () => {
    const plan = buildPlan("greenfield", { ...COMPLETE_ANSWERS, WORK_DIR: "planning/" });
    expect(pathsOf(plan)).toContain("planning/AGENT_CONVENTIONS.md");
    const conventions = plan.files.find((f) => f.path.endsWith("AGENT_CONVENTIONS.md"))!;
    expect(conventions.content).not.toMatch(/planning\/\//);
    expect(conventions.content).toContain("planning/session-logs");
  });
});

import { describe, it, expect } from "vitest";
import { buildQuestions, QUESTIONS } from "../src/kickoff/index.js";
import type { DetectedFacts } from "../src/kickoff/index.js";

const DETECTED: DetectedFacts = {
  project_name: "Acme",
  language: "TypeScript",
  framework: "Node.js",
  package_manager: "npm",
  test_framework: "Vitest",
  ci: "GitHub Actions",
  existing_docs: ["README.md", "DECISIONS.md"],
};

describe("buildQuestions — greenfield", () => {
  const result = buildQuestions("greenfield");

  it("asks the full canonical set with nothing inferred", () => {
    expect(result.project_type).toBe("greenfield");
    expect(result.questions).toHaveLength(QUESTIONS.length);
    expect(result.inferred).toHaveLength(0);
    expect(result.questions.every((q) => q.prefilled === undefined)).toBe(true);
  });

  it("ignores detected facts on the greenfield path", () => {
    const withDetected = buildQuestions("greenfield", DETECTED);
    expect(withDetected.questions).toHaveLength(QUESTIONS.length);
    expect(withDetected.inferred).toHaveLength(0);
  });

  it("always includes the 'zero questions means you guessed' reminder", () => {
    expect(result.notes.join(" ")).toMatch(/zero questions/i);
  });
});

describe("buildQuestions — brownfield", () => {
  const result = buildQuestions("brownfield", DETECTED);

  it("reduces the asked set by dropping fully-inferable questions", () => {
    expect(result.questions.length).toBeLessThan(QUESTIONS.length);
    const inferredIds = result.inferred.map((i) => i.id).sort();
    expect(inferredIds).toEqual(["ENG_CONVENTIONS_LOCATION", "PREREQS", "PROJECT_NAME"]);
    // Dropped questions are no longer asked.
    const askedIds = result.questions.map((q) => q.id);
    expect(askedIds).not.toContain("PROJECT_NAME");
    expect(askedIds).not.toContain("PREREQS");
  });

  it("carries the detected value through as the inferred answer", () => {
    const projectName = result.inferred.find((i) => i.id === "PROJECT_NAME");
    expect(projectName?.value).toBe("Acme");
    expect(projectName?.source).toBe("detected");
  });

  it("keeps LOCKED_DOCS asked (human judgment) but pre-fills a candidate to confirm", () => {
    const locked = result.questions.find((q) => q.id === "LOCKED_DOCS");
    expect(locked, "LOCKED_DOCS is never dropped").toBeDefined();
    expect(locked?.human_judgment).toBe(true);
    expect(locked?.prefilled).toMatch(/DECISIONS\.md/);
    expect(result.inferred.some((i) => i.id === "LOCKED_DOCS")).toBe(false);
  });

  it("with no detected facts, asks everything that has no default-only inference", () => {
    const bare = buildQuestions("brownfield");
    // Nothing to infer from → only questions with a candidate are dropped; none here.
    expect(bare.inferred).toHaveLength(0);
    expect(bare.questions).toHaveLength(QUESTIONS.length);
  });
});

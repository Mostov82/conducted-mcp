import { describe, it, expect } from "vitest";
import {
  validateArtifact,
  validateGoalBrief,
  validateIntentDoc,
  validateSessionLog,
  validateStandup,
} from "../src/validators/index.js";
import type { ArtifactType } from "../src/validators/index.js";

// --- Known-good samples (filled in, no placeholders) ------------------------

const GOOD_GOAL_BRIEF = [
  "# GOAL BRIEF — GB-01",
  "**Date:** 2026-06-29",
  "",
  "## BUSINESS GOAL",
  "Build a model-agnostic MCP server that exposes the Conducted Development methodology.",
  "",
  "## INTERPRETED INTENT",
  "Implement an advisor + validator server so agents can check artifacts on demand.",
  "",
  "## DEFINITION OF DONE",
  "**Functional:**",
  "- The server validates the four core artifacts.",
  "",
  "## CONSTRAINTS",
  "- TypeScript on the official MCP SDK only.",
  "",
  "## GATE LIST",
  "- [x] **Gate 1:** Runtime is TypeScript on the official MCP SDK — Human gate.",
  "  - *Resolution:* Approved 2026-06-28.",
  "",
  "## DECOMPOSITION",
  "| Ticket | Title | Owner | Dependencies | Notes |",
  "|---|---|---|---|---|",
  "| CM-001 | Bootstrap server | Agent | None | done |",
  "| CM-002 | Validators | Agent | CM-001 | this ticket |",
  "",
].join("\n");

const GOOD_INTENT_DOC = [
  "# INTENT DOCUMENT — CM-002",
  "",
  "## GOAL",
  "Give the server its first tools: strict, pure-function validators.",
  "",
  "## SCOPE BOUNDARY",
  "**IN:**",
  "- A pure validators module and the validate_artifact tool.",
  "",
  "**OUT:**",
  "- The kickoff tool and rule engines.",
  "",
  "## ACCEPTANCE CRITERIA",
  "- [x] validate_artifact is listed and callable.",
  "",
  "## ESCALATION TRIGGERS",
  "1. If the placeholder rule proves unreliable — surface before hard-coding.",
  "",
].join("\n");

const GOOD_SESSION_LOG = [
  "# SESSION LOG — CM-002 — 2026-06-29",
  "",
  "## WHAT HAPPENED",
  "Built the validators module and registered the validate_artifact tool.",
  "",
  "## DECISIONS MADE",
  "- Chose a single parameterized validate_artifact tool over four named tools.",
  "",
  "## ESCALATIONS FIRED",
  "None.",
  "",
  "## ACCEPTANCE CRITERIA STATUS",
  "- [x] The tool is listed and callable.",
  "",
  "## GROWTH OBSERVATION",
  "Bracket-slot detection was the key insight for strict placeholder handling.",
  "",
].join("\n");

const GOOD_STANDUP = [
  "# STANDUP — GB-01 Cycle 1",
  "",
  "## WHAT SHIPPED",
  "- **CM-002** (Agent) — the validate_artifact tool and pure validators.",
  "",
  "## WHAT THE GATE PRODUCED",
  "The server now advertises a tools capability and validates four artifact types.",
  "",
  "## METHODOLOGY OBSERVATIONS",
  "Strict placeholder detection needed a bracket-slot rule to be reliable.",
  "",
  "## DEPENDENCY INTERSECTIONS",
  "CM-002 consumed CM-001's createServer cleanly.",
  "",
  "## WHAT CHANGES FOR THE NEXT CYCLE",
  "CM-003 (kickoff) opens next.",
  "",
].join("\n");

interface Case {
  type: ArtifactType;
  good: string;
  /** Required `##` headings that, when dropped, must appear in `missing`. */
  required: string[];
}

const CASES: Case[] = [
  {
    type: "goal_brief",
    good: GOOD_GOAL_BRIEF,
    required: [
      "BUSINESS GOAL",
      "INTERPRETED INTENT",
      "DEFINITION OF DONE",
      "GATE LIST",
      "DECOMPOSITION",
    ],
  },
  {
    type: "intent_doc",
    good: GOOD_INTENT_DOC,
    required: ["GOAL", "SCOPE BOUNDARY", "ACCEPTANCE CRITERIA", "ESCALATION TRIGGERS"],
  },
  {
    type: "session_log",
    good: GOOD_SESSION_LOG,
    required: [
      "WHAT HAPPENED",
      "DECISIONS MADE",
      "ESCALATIONS FIRED",
      "ACCEPTANCE CRITERIA STATUS",
      "GROWTH OBSERVATION",
    ],
  },
  {
    type: "standup",
    good: GOOD_STANDUP,
    required: [
      "WHAT SHIPPED",
      "WHAT THE GATE PRODUCED",
      "METHODOLOGY OBSERVATIONS",
      "DEPENDENCY INTERSECTIONS",
      "WHAT CHANGES FOR THE NEXT CYCLE",
    ],
  },
];

/** Remove a `## HEADING` and its body up to the next `#`/`##` heading. */
function dropSection(content: string, heading: string): string {
  const lines = content.split("\n");
  const out: string[] = [];
  let skipping = false;
  for (const line of lines) {
    if (new RegExp(`^##\\s+${heading}\\s*$`, "i").test(line)) {
      skipping = true;
      continue;
    }
    if (skipping && /^#{1,2}\s+\S/.test(line)) skipping = false;
    if (!skipping) out.push(line);
  }
  return out.join("\n");
}

describe("validateArtifact — known-good samples", () => {
  it.each(CASES)("$type: a filled sample is valid with no missing/warnings", ({ type, good }) => {
    expect(validateArtifact(type, good)).toEqual({ valid: true, missing: [], warnings: [] });
  });
});

describe("validateArtifact — each required section, when dropped, is reported missing", () => {
  for (const { type, good, required } of CASES) {
    for (const heading of required) {
      it(`${type}: dropping "${heading}" fails validation and names it`, () => {
        const result = validateArtifact(type, dropSection(good, heading));
        expect(result.valid).toBe(false);
        expect(result.missing.some((m) => m.toUpperCase().includes(heading))).toBe(true);
      });
    }
  }
});

describe("strict placeholder handling", () => {
  it("treats an unmodified italic-guidance GROWTH OBSERVATION as missing", () => {
    const content = GOOD_SESSION_LOG.replace(
      "Bracket-slot detection was the key insight for strict placeholder handling.",
      "*One observation about the agent, the methodology, or your own approach this session.*",
    );
    const result = validateSessionLog(content);
    expect(result.valid).toBe(false);
    expect(result.missing).toContain("GROWTH OBSERVATION");
  });

  it("treats an empty (italic-only) METHODOLOGY OBSERVATIONS as missing", () => {
    const content = GOOD_STANDUP.replace(
      "Strict placeholder detection needed a bracket-slot rule to be reliable.",
      "*What the process got right or wrong this cycle. One or two specific observations.*",
    );
    const result = validateStandup(content);
    expect(result.valid).toBe(false);
    expect(result.missing).toContain("METHODOLOGY OBSERVATIONS");
  });

  it("treats an unfilled bracket-slot ACCEPTANCE CRITERIA as missing", () => {
    const content = GOOD_INTENT_DOC.replace(
      "- [x] validate_artifact is listed and callable.",
      "- [ ] [criterion from intent doc]",
    );
    const result = validateIntentDoc(content);
    expect(result.valid).toBe(false);
    expect(result.missing.some((m) => m.includes("ACCEPTANCE CRITERIA"))).toBe(true);
  });

  it("treats an unmodified template gate (unfilled [...] slot) as no gate", () => {
    const content = GOOD_GOAL_BRIEF.replace(
      "- [x] **Gate 1:** Runtime is TypeScript on the official MCP SDK — Human gate.",
      "- [ ] **Gate 1:** [Decision that must be resolved before work begins] — [Owner] gate.",
    );
    const result = validateGoalBrief(content);
    expect(result.valid).toBe(false);
    expect(result.missing.some((m) => m.includes("GATE LIST"))).toBe(true);
  });

  it("treats the placeholder DECOMPOSITION row (CD-XXX) as no ticket row", () => {
    const content = GOOD_GOAL_BRIEF.replace(
      /\| CM-001 .*\n\| CM-002 .*\n/,
      "| CD-XXX | | | None | |\n",
    );
    const result = validateGoalBrief(content);
    expect(result.valid).toBe(false);
    expect(result.missing.some((m) => m.includes("DECOMPOSITION"))).toBe(true);
  });

  it("requires content under BOTH IN and OUT of SCOPE BOUNDARY", () => {
    const content = GOOD_INTENT_DOC.replace("- The kickoff tool and rule engines.", "-");
    const result = validateIntentDoc(content);
    expect(result.valid).toBe(false);
    expect(result.missing).toContain("SCOPE BOUNDARY (OUT)");
    // IN was still filled, so only OUT is reported.
    expect(result.missing).not.toContain("SCOPE BOUNDARY (IN)");
  });

  it("accepts a literal 'None' for ESCALATIONS FIRED", () => {
    expect(validateSessionLog(GOOD_SESSION_LOG).missing).not.toContain("ESCALATIONS FIRED");
  });
});

describe("warnings are advisory, not blocking", () => {
  it("flags a thin-but-present narrative section without failing validation", () => {
    const content = GOOD_STANDUP.replace(
      "The server now advertises a tools capability and validates four artifact types.",
      "Done.",
    );
    const result = validateStandup(content);
    expect(result.valid).toBe(true);
    expect(result.missing).toEqual([]);
    expect(result.warnings.some((w) => w.includes("WHAT THE GATE PRODUCED"))).toBe(true);
  });
});

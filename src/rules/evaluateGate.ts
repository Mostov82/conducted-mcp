/**
 * `evaluate_gate` — are a goal brief's gates resolved? (no session may begin while
 * any gate is open — the goal-brief rule).
 *
 * Accepts either a structured gate list, or a goal-brief `content` string whose
 * GATE LIST checkboxes are read by **reusing** the CM-002 section parser
 * (`src/validators/sections.ts`) rather than hand-rolling a second parser
 * (CM-005 CONTEXT NOTES; trigger #3 prefers the structured path if this proves
 * unreliable). Pure — the `content` string is supplied by the agent, never read
 * from disk (Model C).
 */
import { parseSections } from "../validators/sections.js";
import type { EvaluateGateResult, GateInput, GateRef } from "./types.js";

/** Matches a top-level GATE LIST checkbox row: `- [ ] …` / `- [x] …`. */
const GATE_ROW = /^[-*]\s*\[([ xX])\]\s+(.*\S)\s*$/;

/** Strip light markdown decoration from a gate label for a readable id. */
function cleanLabel(text: string): string {
  return text.replace(/\*\*/g, "").replace(/\*/g, "").replace(/`/g, "").replace(/\s+/g, " ").trim();
}

/** Parse the GATE LIST section's checkbox rows out of a goal-brief string. */
export function parseGateList(content: string): GateRef[] {
  const section = parseSections(content).get("GATE LIST");
  if (!section) return [];
  const gates: GateRef[] = [];
  for (const line of section.body.split(/\r?\n/)) {
    const match = GATE_ROW.exec(line);
    if (!match) continue;
    gates.push({
      id: cleanLabel(match[2] ?? ""),
      resolved: (match[1] ?? "").toLowerCase() === "x",
    });
  }
  return gates;
}

/** Resolve the gate list from either input path (structured list wins if present). */
function resolveGates(input: GateInput): GateRef[] {
  if (input.gates && input.gates.length > 0) return input.gates;
  if (input.content !== undefined) return parseGateList(input.content);
  return [];
}

export function evaluateGate(input: GateInput = {}): EvaluateGateResult {
  const gates = resolveGates(input);
  const unresolved = gates.filter((g) => !g.resolved).map((g) => g.id);
  const allResolved = unresolved.length === 0;
  return { all_resolved: allResolved, unresolved, may_begin: allResolved };
}

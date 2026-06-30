/**
 * `kickoff_plan` — assemble the file plan + completeness check from the bundled
 * templates and the interview answers (DECISIONS.md D2/D5/D6, kickoff guide
 * Steps 2–5).
 *
 * The server returns content + paths + judgments only; it writes nothing (Model C).
 * The plan is **ready** iff `missing` is empty. Pure — no I/O.
 */
import { BUNDLED_RESOURCES } from "../generated/guides.js";
import type {
  DetectedFacts,
  ExistingInventory,
  FileAction,
  KickoffAnswers,
  KickoffPlanResult,
  PlannedFile,
  ProjectType,
} from "./types.js";
import { QUESTIONS, questionById } from "./questions.js";
import {
  findStrayTokens,
  stripConventionCaveat,
  stripKickoffNote,
  substituteTokens,
} from "./tokens.js";

/** Sentinel substituted for a required value the human did not provide (not `{{…}}`). */
function sentinel(id: string): string {
  return `[NOT PROVIDED — ${id}]`;
}

/** Fetch a bundled template's text by URI. Throws if the URI is unknown (build-time bug). */
function templateText(uri: string): string {
  const resource = BUNDLED_RESOURCES.find((r) => r.uri === uri);
  if (!resource) throw new Error(`kickoff_plan: bundled template not found: ${uri}`);
  return resource.text;
}

/** Strip trailing slashes so template paths like `{{WORK_DIR}}/session-logs` stay single-slashed. */
function normalizeWorkDir(raw: string): string {
  return raw.replace(/\/+$/, "");
}

/** A non-empty scalar answer, if present. */
function scalarAnswer(answers: KickoffAnswers, id: string): string | undefined {
  const v = answers[id];
  if (typeof v === "string" && v.trim() !== "") return v.trim();
  return undefined;
}

/** Format a LOCKED_DOCS-style list answer (string[] or comma string) into inline markdown. */
function listAnswer(answers: KickoffAnswers, id: string): string | undefined {
  const v = answers[id];
  if (Array.isArray(v)) {
    const items = v.map((s) => s.trim()).filter((s) => s !== "");
    if (items.length === 0) return undefined;
    return items.map((s) => (/[`[]/.test(s) ? s : `\`${s}\``)).join(", ");
  }
  return scalarAnswer(answers, id);
}

/**
 * Resolve a question's value: confirmed answer → brownfield detected pre-fill
 * (never for human-judgment questions) → adopted default. `undefined` means the
 * value is unresolved (a required one becomes `missing`).
 */
function resolve(
  id: string,
  answers: KickoffAnswers,
  projectType: ProjectType,
  detected: DetectedFacts,
): string | undefined {
  const def = questionById(id);
  if (!def) return undefined;

  const answer = def.list ? listAnswer(answers, id) : scalarAnswer(answers, id);
  if (answer !== undefined) return answer;

  if (projectType === "brownfield" && !def.humanJudgment && def.prefillFrom) {
    const candidate = def.prefillFrom(detected);
    if (candidate !== undefined) return candidate;
  }

  return def.default;
}

/** Build the work-dir-relative destination path for each produced file. */
function filePlanPaths(workDir: string, conventionsPath: string): { uri: string; path: string }[] {
  return [
    { uri: "conducted://template/goal-brief", path: `${workDir}/goal-briefs/_template.md` },
    { uri: "conducted://template/intent-doc", path: `${workDir}/intent-docs/_template.md` },
    { uri: "conducted://template/session-log", path: `${workDir}/session-logs/_template.md` },
    { uri: "conducted://template/standup", path: `${workDir}/standups/_template.md` },
    { uri: "conducted://template/decision-log", path: `${workDir}/decision-log.md` },
    { uri: "conducted://template/agent-conventions", path: conventionsPath },
  ];
}

/**
 * Produce the kickoff file plan from the gathered answers. `detected` supplies
 * brownfield pre-fill fallbacks; `existing` (the agent's inventory of what the
 * target already has) drives idempotent `review`/`skip` actions.
 */
export function buildPlan(
  projectType: ProjectType,
  answers: KickoffAnswers,
  detected?: DetectedFacts,
  existing?: ExistingInventory,
): KickoffPlanResult {
  const facts = detected ?? {};
  const missing: string[] = [];
  const openQuestions: string[] = [];
  const warnings: string[] = [];

  const r = (id: string): string | undefined => resolve(id, answers, projectType, facts);

  // --- Resolve the conventions values ---
  const workDir = normalizeWorkDir(r("WORK_DIR") ?? "work");
  const conventionsPath = `${workDir}/AGENT_CONVENTIONS.md`;
  const projectName = r("PROJECT_NAME");
  const ticketPrefix = r("TICKET_PREFIX");
  const prereqs = r("PREREQS");
  const lockedDocs = r("LOCKED_DOCS");
  const engConventions = r("ENG_CONVENTIONS_LOCATION");

  // Branch pattern: an explicit answer means the conventions are decided; otherwise
  // the default is adopted and the §6 caveat + an open question mark it as a default.
  const branchDecided = scalarAnswer(answers, "BRANCH_PATTERN") !== undefined;
  const ticketPrefixValue = ticketPrefix ?? sentinel("TICKET_PREFIX");
  const branchPattern = substituteTokens(r("BRANCH_PATTERN") ?? "", {
    TICKET_PREFIX: ticketPrefixValue,
  });

  // --- Token substitution map (every token the produced files use) ---
  const values: Record<string, string> = {
    PROJECT_NAME: projectName ?? sentinel("PROJECT_NAME"),
    WORK_DIR: workDir,
    CONVENTIONS_PATH: conventionsPath,
    TICKET_PREFIX: ticketPrefixValue,
    GOAL_BRIEF_PREFIX: r("GOAL_BRIEF_PREFIX") ?? "GB",
    LOCKED_DOCS: lockedDocs ?? sentinel("LOCKED_DOCS"),
    PREREQS: prereqs ?? sentinel("PREREQS"),
    BRANCH_PATTERN: branchPattern,
    ENG_CONVENTIONS_LOCATION: engConventions ?? sentinel("ENG_CONVENTIONS_LOCATION"),
  };

  // --- Strict completeness (D5): required values absent → missing ---
  for (const q of QUESTIONS) {
    if (q.required && r(q.id) === undefined) missing.push(q.id);
  }

  // --- Human-judgment + adopted-default surfacing (never assert a guess as settled) ---
  if (lockedDocs === undefined) {
    openQuestions.push(
      "LOCKED_DOCS — the locked-decision documents were not provided. These are a human judgment " +
        "call; name the real docs before any session begins (do not let the server guess).",
    );
  }
  if (!branchDecided) {
    openQuestions.push(
      "Branch/commit conventions (§6) were adopted as defaults, not decided. Confirm the branch " +
        "pattern and the commit/PR rules, or amend them — they are marked as defaults awaiting ratification.",
    );
  }

  // --- Assemble files ---
  const existingFiles = new Set(existing?.files ?? []);
  const files: PlannedFile[] = [];

  for (const { uri, path } of filePlanPaths(workDir, conventionsPath)) {
    let content = templateText(uri);
    if (uri === "conducted://template/agent-conventions") {
      content = stripKickoffNote(content);
      if (branchDecided) content = stripConventionCaveat(content);
    }
    content = substituteTokens(content, values);

    // Step-6 guarantee: no `{{…}}` token may survive in a produced file.
    for (const stray of findStrayTokens(content)) {
      const note = `${path} has an unresolved token {{${stray}}}`;
      if (!missing.includes(note)) missing.push(note);
      warnings.push(note);
    }

    const action: FileAction = existingFiles.has(path)
      ? path === conventionsPath
        ? "review"
        : "skip"
      : "create";
    files.push({ path, content, action });
  }

  // --- Idempotence surfacing (kickoff guide "On idempotence") ---
  const conventionsExists = existingFiles.has(conventionsPath);
  if (conventionsExists) {
    warnings.push(
      `${conventionsPath} already exists — emitted as 'review', never overwritten. Compare and ` +
        "merge by hand; a real conventions document may carry entries this plan does not.",
    );
  }
  const skipped = files.filter((f) => f.action === "skip").map((f) => f.path);
  if (skipped.length > 0) {
    warnings.push(`Already present (emitted as 'skip', left untouched): ${skipped.join(", ")}.`);
  }
  // Escalation trigger #3: an inventory supplied but empty cannot confirm safety.
  if (existing && (existing.files === undefined || existing.files.length === 0)) {
    warnings.push(
      "An existing inventory was supplied but lists no files — idempotence cannot be confirmed. " +
        "Verify nothing will be overwritten before writing (surface if unsure).",
    );
  }

  return { files, missing, open_questions: openQuestions, warnings };
}

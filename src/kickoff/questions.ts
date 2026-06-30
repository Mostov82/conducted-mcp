/**
 * The kickoff interview definition and the branched `kickoff_questions` builder
 * (DECISIONS.md D3/D4).
 *
 * One canonical question list drives both paths and both tools:
 *   - `kickoff_questions` renders/reduces it for the human interview.
 *   - `kickoff_plan` resolves each question's value (answer → detected pre-fill →
 *     default) to fill the conventions tokens.
 *
 * Pure — no I/O.
 */
import type {
  DetectedFacts,
  InferredAnswer,
  KickoffQuestionOut,
  KickoffQuestionsResult,
  ProjectType,
} from "./types.js";

/** Internal question definition (richer than the wire shape in `types.ts`). */
export interface QuestionDef {
  /** Conventions token id this question fills. */
  id: string;
  /** Human-facing prompt. */
  prompt: string;
  /** Required for a ready plan (D5 strict) unless it has a default. */
  required: boolean;
  /** Adopted default offered when the human does not settle the value. */
  default?: string;
  /** Genuine human-judgment item (LOCKED_DOCS): pre-fill candidate only, never decided/dropped. */
  humanJudgment?: boolean;
  /** Adopt-or-leave convention (branch/commit rules). */
  convention?: boolean;
  /** Answer is a list of values. */
  list?: boolean;
  /** Brownfield pre-fill candidate from agent-detected facts. */
  prefillFrom?: (d: DetectedFacts) => string | undefined;
  /**
   * Brownfield: when `prefillFrom` yields a value, drop this question from the
   * asked set (it is fully inferable) and report it under `inferred`. Never set
   * for human-judgment questions.
   */
  inferable?: boolean;
}

/** Build the brownfield PREREQS candidate from detected stack facts. */
function prereqsFromDetected(d: DetectedFacts): string | undefined {
  const parts: string[] = [];
  if (d.language) parts.push(d.language);
  if (d.framework) parts.push(d.framework);
  if (d.package_manager) parts.push(d.package_manager);
  if (d.test_framework) parts.push(`${d.test_framework} (tests)`);
  if (d.ci) parts.push(`${d.ci} (CI)`);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

/** Pick a likely engineering-conventions doc (README/CONTRIBUTING) from detected docs. */
function engConventionsFromDetected(d: DetectedFacts): string | undefined {
  const doc = (d.existing_docs ?? []).find((p) => /readme|contributing/i.test(p));
  return doc ? `\`${doc}\`` : undefined;
}

/** Candidate locked-decision docs — surfaced for confirmation only (human judgment). */
function lockedDocsCandidate(d: DetectedFacts): string | undefined {
  const docs = d.existing_docs ?? [];
  return docs.length > 0 ? docs.map((p) => `\`${p}\``).join(", ") : undefined;
}

/**
 * The canonical interview. Order is the order the human is asked. Tokens that are
 * *derived* (CONVENTIONS_PATH from WORK_DIR) are not questions.
 */
export const QUESTIONS: readonly QuestionDef[] = [
  {
    id: "PROJECT_NAME",
    prompt: "What is the project's name?",
    required: true,
    prefillFrom: (d) => d.project_name,
    inferable: true,
  },
  {
    id: "WORK_DIR",
    prompt:
      "What directory holds the planning structure (goal-briefs, intent-docs, session-logs, standups)?",
    required: true,
    default: "work/",
  },
  {
    id: "TICKET_PREFIX",
    prompt: "What prefix do this project's tickets use (e.g. CD, CM)?",
    required: true,
  },
  {
    id: "GOAL_BRIEF_PREFIX",
    prompt: "What prefix do goal briefs use?",
    required: false,
    default: "GB",
  },
  {
    id: "PREREQS",
    prompt:
      "What must be installed and reachable before a session starts (runtime, SDKs, package manager, test tooling, CI)?",
    required: true,
    prefillFrom: prereqsFromDetected,
    inferable: true,
  },
  {
    id: "LOCKED_DOCS",
    prompt:
      "Which documents are locked decisions that every session must treat as contract and never silently edit? " +
      "This is a human judgment call — do not guess; name the real docs (e.g. a DECISIONS file, a design/architecture doc).",
    required: true,
    humanJudgment: true,
    list: true,
    prefillFrom: lockedDocsCandidate,
  },
  {
    id: "ENG_CONVENTIONS_LOCATION",
    prompt:
      "Where do this project's engineering/code conventions live (a README, CONTRIBUTING, or architecture doc)? " +
      "The conventions document points to them rather than absorbing them.",
    required: false,
    default: "the project's README or CONTRIBUTING (add one if it does not exist yet)",
    prefillFrom: engConventionsFromDetected,
    inferable: true,
  },
  {
    id: "BRANCH_PATTERN",
    prompt:
      "What branch-naming pattern should sessions use, and are the §6 commit/PR rules adopted as written? " +
      "Leave unset to adopt the default pattern as a proposed default awaiting your ratification.",
    required: false,
    convention: true,
    // Default carries the ticket prefix; resolved in `defaultFor` at plan time.
    default: "ticket-{{TICKET_PREFIX}}-XXX-[short-slug]",
  },
] as const;

/** Look up a question definition by token id. */
export function questionById(id: string): QuestionDef | undefined {
  return QUESTIONS.find((q) => q.id === id);
}

/** Convert an internal definition to the wire shape, with an optional pre-fill. */
function toOut(q: QuestionDef, prefilled?: string): KickoffQuestionOut {
  const out: KickoffQuestionOut = {
    id: q.id,
    token: `{{${q.id}}}`,
    prompt: q.prompt,
    required: q.required,
  };
  if (q.default !== undefined) out.default = q.default;
  if (prefilled !== undefined) out.prefilled = prefilled;
  if (q.humanJudgment) out.human_judgment = true;
  if (q.convention) out.convention = true;
  if (q.list) out.list = true;
  return out;
}

const ZERO_QUESTIONS_NOTE =
  "Finishing the interview with zero questions for the human means something was guessed. " +
  "Surface the work-directory name, the locked-decision docs, and any convention left as a default.";

const LOCKED_DOCS_NOTE =
  "LOCKED_DOCS is a human judgment call (kickoff guide, escalation trigger #2). Any pre-filled " +
  "candidate is for confirmation only — never treat it as settled.";

/**
 * Build the interview for a project type (DECISIONS.md D4). Greenfield asks the
 * full set. Brownfield uses agent-supplied `detected` facts to pre-fill candidates
 * and drop fully-inferable questions (D3) — except human-judgment questions, which
 * are always asked even when a candidate exists.
 */
export function buildQuestions(
  projectType: ProjectType,
  detected?: DetectedFacts,
): KickoffQuestionsResult {
  const questions: KickoffQuestionOut[] = [];
  const inferred: InferredAnswer[] = [];
  const facts = detected ?? {};

  for (const q of QUESTIONS) {
    const candidate =
      projectType === "brownfield" && q.prefillFrom ? q.prefillFrom(facts) : undefined;

    if (candidate !== undefined && q.inferable && !q.humanJudgment) {
      // Fully inferable: drop from the asked set, report for confirmation.
      inferred.push({ id: q.id, value: candidate, source: "detected" });
      continue;
    }
    questions.push(toOut(q, candidate));
  }

  const notes = [ZERO_QUESTIONS_NOTE, LOCKED_DOCS_NOTE];
  if (projectType === "brownfield" && inferred.length > 0) {
    notes.push(
      "Inferred values were taken from your detected facts — confirm or correct each before writing.",
    );
  }

  return { project_type: projectType, questions, inferred, notes };
}

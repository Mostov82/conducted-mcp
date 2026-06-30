/**
 * Shared types for the kickoff pure-logic layer (CM-003).
 *
 * Model C (locked, DECISIONS.md D2/D3/D6): these functions are pure. The *agent*
 * inspects the repo and supplies its findings; the server returns the branched
 * interview (`kickoff_questions`) and a file plan + completeness check
 * (`kickoff_plan`). The server reads no git and writes no files — it returns
 * content + paths + judgments for the agent to apply.
 */

/** Greenfield vs brownfield — the two interview paths (DECISIONS.md D4). */
export const PROJECT_TYPES = ["greenfield", "brownfield"] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

/**
 * Facts the *agent* detected by inspecting a brownfield repo (D3). The server
 * never reads these from disk; the agent passes them in. Every field is optional
 * — the server pre-fills only from what is present and never invents a value.
 */
export interface DetectedFacts {
  /** Project name, e.g. from a package manifest. */
  project_name?: string;
  /** Primary language, e.g. "TypeScript". */
  language?: string;
  /** Framework/runtime, e.g. "Next.js", "Node.js". */
  framework?: string;
  /** Test framework in use, e.g. "Vitest". */
  test_framework?: string;
  /** CI system in use, e.g. "GitHub Actions". */
  ci?: string;
  /** Package manager, e.g. "npm", "pnpm". */
  package_manager?: string;
  /**
   * Existing docs the agent found (READMEs, architecture docs, decision records).
   * Candidate locked-decision docs and engineering-convention locations are drawn
   * from here — but locked docs remain human judgment and are never auto-decided.
   */
  existing_docs?: string[];
}

/**
 * One interview question as returned by `kickoff_questions`. A question maps to a
 * single conventions token (its `id`). The agent renders `prompt` to the human;
 * `default`/`prefilled` are candidates the human confirms or corrects (never
 * answers asserted as settled).
 */
export interface KickoffQuestionOut {
  /** The conventions token this question fills, e.g. "PROJECT_NAME". */
  id: string;
  /** The conventions token in its `{{…}}` form, for reference. */
  token: string;
  /** Human-facing question text. */
  prompt: string;
  /** Whether an answer is required for the plan to be ready (D5 strict). */
  required: boolean;
  /** Adopted default offered when the human does not settle the value. */
  default?: string;
  /** Brownfield pre-fill candidate derived from `detected`, for confirmation. */
  prefilled?: string;
  /** True for genuine human-judgment items (LOCKED_DOCS) — never auto-decided. */
  human_judgment?: boolean;
  /** True for adopt-or-leave conventions (branch/commit rules). */
  convention?: boolean;
  /** True when the answer is a list of values rather than a scalar. */
  list?: boolean;
}

/** A value the brownfield path inferred outright and dropped from the asked set. */
export interface InferredAnswer {
  id: string;
  value: string;
  source: "detected";
}

/** The full result of `kickoff_questions`. */
export interface KickoffQuestionsResult {
  project_type: ProjectType;
  /** Questions the human still needs to answer or confirm. */
  questions: KickoffQuestionOut[];
  /** Values inferred from `detected` and dropped from the asked set (D4 reduction). */
  inferred: InferredAnswer[];
  /** Reminders for the agent running the interview (incl. the "zero questions = guessed" rule). */
  notes: string[];
}

/** What the agent reports already exists in the target (for idempotent re-runs). */
export interface ExistingInventory {
  /** Paths (relative to the repo root) that already exist in the target. */
  files?: string[];
}

/** The action the agent should take for a planned file (idempotence). */
export type FileAction = "create" | "review" | "skip";

/** One file in the plan: its destination path, full content, and the action to take. */
export interface PlannedFile {
  path: string;
  content: string;
  action: FileAction;
}

/**
 * The full result of `kickoff_plan`. The plan is **ready** iff `missing` is empty
 * (D5 strict). The server returns content + paths only — it writes nothing.
 */
export interface KickoffPlanResult {
  /** The files to create/review, with content the agent writes verbatim. */
  files: PlannedFile[];
  /** Required values absent (blocking) or files left with an unresolved `{{…}}` token. */
  missing: string[];
  /** Human-judgment items left open or conventions adopted as defaults awaiting ratification. */
  open_questions: string[];
  /** Advisory notes (idempotence reviews, inventory caveats) — non-blocking. */
  warnings: string[];
}

/** Answers gathered in the interview: token id → confirmed value (scalar or list). */
export type KickoffAnswers = Record<string, string | string[] | undefined>;

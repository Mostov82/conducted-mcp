/**
 * Kickoff pure-logic layer (CM-003) — the judgment behind the `kickoff_questions`
 * and `kickoff_plan` tools and the `kickoff` prompt.
 *
 * Model C (locked): these are pure functions. The agent inspects the repo and
 * writes the files; the server only advises (DECISIONS.md D2/D3/D6).
 */
export { PROJECT_TYPES } from "./types.js";
export type {
  ProjectType,
  DetectedFacts,
  ExistingInventory,
  KickoffAnswers,
  KickoffQuestionsResult,
  KickoffQuestionOut,
  KickoffPlanResult,
  PlannedFile,
  FileAction,
  InferredAnswer,
} from "./types.js";
export { buildQuestions, QUESTIONS, questionById } from "./questions.js";
export { buildPlan } from "./plan.js";

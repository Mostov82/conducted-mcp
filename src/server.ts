import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { BUNDLED_RESOURCES } from "./generated/guides.js";
import { ARTIFACT_TYPES, validateArtifact } from "./validators/index.js";
import { PROJECT_TYPES, buildQuestions, buildPlan } from "./kickoff/index.js";
import type { DetectedFacts, ExistingInventory, KickoffAnswers } from "./kickoff/index.js";
import { PHASES, nextProcedure } from "./procedures/index.js";
import type { ProcedureFacts } from "./procedures/index.js";
import { standupDue, evaluateGate, decisionLogGuidance } from "./rules/index.js";
import type { StandupFacts, GateInput, DecisionSituation } from "./rules/index.js";

/** Zod shape for the agent-detected brownfield facts (DECISIONS.md D3). All optional. */
const detectedSchema = z
  .object({
    project_name: z.string().optional(),
    language: z.string().optional(),
    framework: z.string().optional(),
    test_framework: z.string().optional(),
    ci: z.string().optional(),
    package_manager: z.string().optional(),
    existing_docs: z.array(z.string()).optional(),
  })
  .describe("Facts the agent detected by inspecting the repo (brownfield only).");

/** The guided-kickoff prompt body. Drives Steps 1 and 6 of `conducted://guide/kickoff`. */
const KICKOFF_PROMPT = [
  "You are setting up a project's Conducted Development planning structure — the kickoff, run once",
  "per project. The authority is the bundled guide `conducted://guide/kickoff`; read it now, plus",
  "`conducted://template/agent-conventions`. The server advises only — **you** inspect the repo and",
  "**you** write every file (Model C). Work the six steps:",
  "",
  "**Step 1 — Read the project before scaffolding it.** Find and read any existing planning/architecture",
  "docs, brand/naming decisions, and the repository structure. Decide whether this is **greenfield**",
  "(no code yet) or **brownfield** (existing code). For brownfield, inspect the repo and note the facts",
  "the conventions document needs: language, framework, test setup, CI, package manager, and existing",
  "docs that may be locked-decision documents. If you cannot find enough to answer these, STOP and ask",
  "the human — a conventions document written from guesses is worse than none.",
  "",
  "**Step 2 — Get the interview.** Call the `kickoff_questions` tool with `project_type` and, for",
  "brownfield, a `detected` object carrying the facts from Step 1. It returns the branched question set:",
  "greenfield asks everything; brownfield pre-fills candidates and drops fully-inferable questions.",
  "`LOCKED_DOCS` is always asked — it is human judgment, never inferred.",
  "",
  "**Step 3 — Conduct the interview with the human.** Ask the returned questions conversationally.",
  "Confirm or correct every pre-filled candidate and every inferred value — do not accept them silently.",
  "Treat `LOCKED_DOCS`, the work-directory name, and any convention left as a default as decisions the",
  "human must make. Finishing with zero questions for the human means you guessed at something.",
  "",
  "**Step 4 — Get the file plan.** Call `kickoff_plan` with `project_type`, the gathered `answers`,",
  "the same `detected` (brownfield), and — if you are re-running on a project that already has a",
  "structure — an `existing` inventory of the files already present. It returns `{ files, missing,",
  "open_questions, warnings }`. If `missing` is non-empty the plan is **not ready**: take those items",
  "back to the human and call again. Never write a not-ready plan.",
  "",
  "**Step 5 — Write the files.** When the plan is ready, write each `files[]` entry's `content` to its",
  "`path` verbatim. Honour each `action`: `create` writes a new file; `review` means the file already",
  "exists (never overwrite — compare and merge by hand, especially `AGENT_CONVENTIONS.md`); `skip`",
  "means leave the existing file untouched.",
  "",
  "**Step 6 — Verify and hand off.** Confirm the directory tree, the four `_template.md` files,",
  "`decision-log.md`, and `AGENT_CONVENTIONS.md` exist. Grep the project for any remaining `{{` tokens —",
  "if any survive, the wiring is incomplete. Re-read `AGENT_CONVENTIONS.md` as an agent about to start a",
  "session: can you reach everything you would need from it alone? Finally, **surface to the human** the",
  "work-directory name you chose, the locked-decision docs you identified, and every item in the plan's",
  "`open_questions` — the conventions left as defaults awaiting ratification. The project is ready when a",
  "human can write the first Goal Brief and an agent can open the first session from a pointer to the",
  "intent doc and the conventions document.",
].join("\n");

export const SERVER_NAME = "conducted-mcp";
export const SERVER_VERSION = "0.1.0";

/**
 * Build the Conducted MCP server: a stateless advisor that serves the methodology's
 * guides, templates, and this project's conventions as read-only resources.
 *
 * Model C (locked): the server holds no project data and touches no files or git
 * at runtime. Methodology text is bundled at build time (see `npm run sync-guides`)
 * and served from memory as read-only resources; tools are pure functions that
 * judge caller-supplied text and never read it from disk.
 */
export function createServer(): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { capabilities: { resources: {}, tools: {} } },
  );

  for (const resource of BUNDLED_RESOURCES) {
    server.registerResource(
      resource.name,
      resource.uri,
      {
        title: resource.title,
        description: resource.description,
        mimeType: resource.mimeType,
      },
      () => ({
        contents: [
          {
            uri: resource.uri,
            mimeType: resource.mimeType,
            text: resource.text,
          },
        ],
      }),
    );
  }

  // --- Tools (the pure judgment layer; Model C) ---
  server.registerTool(
    "validate_artifact",
    {
      title: "Validate a methodology artifact",
      description:
        "Strictly check whether a Conducted Development artifact's text satisfies the " +
        "methodology's required structure. Supply the artifact's type and its full text " +
        "(the server never reads files). Returns { valid, missing, warnings }: `missing` " +
        "lists required sections that are absent, empty, or contain only unmodified " +
        "template placeholder text (blocking); `warnings` lists sections that are present " +
        "but look thin (advisory, non-blocking). `valid` is true iff `missing` is empty.",
      inputSchema: {
        artifact_type: z.enum(ARTIFACT_TYPES).describe("Which artifact to validate."),
        content: z.string().describe("The full markdown text of the artifact to validate."),
      },
    },
    ({ artifact_type, content }) => {
      const result = validateArtifact(artifact_type, content);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        // Fresh object literal: keeps the stable { valid, missing, warnings }
        // shape while satisfying the SDK's structured-content index signature.
        structuredContent: {
          valid: result.valid,
          missing: result.missing,
          warnings: result.warnings,
        },
      };
    },
  );

  // --- Kickoff tools (CM-003): the branched interview + the file plan (Model C) ---
  server.registerTool(
    "kickoff_questions",
    {
      title: "Get the kickoff interview question set",
      description:
        "Return the branched kickoff interview (DECISIONS.md D3/D4). Supply `project_type`: " +
        "'greenfield' asks the full set; 'brownfield' uses the agent-supplied `detected` facts " +
        "(language, framework, tests, CI, existing docs) to pre-fill candidates and drop " +
        "fully-inferable questions — except LOCKED_DOCS, which is always asked because it is human " +
        "judgment. Returns { project_type, questions, inferred, notes }; the server reads no files.",
      inputSchema: {
        project_type: z.enum(PROJECT_TYPES).describe("'greenfield' or 'brownfield'."),
        detected: detectedSchema.optional(),
      },
    },
    ({ project_type, detected }) => {
      const result = buildQuestions(project_type, detected as DetectedFacts | undefined);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: {
          project_type: result.project_type,
          questions: result.questions,
          inferred: result.inferred,
          notes: result.notes,
        },
      };
    },
  );

  server.registerTool(
    "kickoff_plan",
    {
      title: "Assemble the kickoff file plan",
      description:
        "Assemble, from the bundled templates, the four `_template.md` copies (front-matter tokens " +
        "replaced), `decision-log.md`, and a filled `AGENT_CONVENTIONS.md` (kickoff guide Steps 2–5). " +
        "Supply `project_type`, the interview `answers`, optional `detected` (brownfield pre-fill " +
        "fallback), and optional `existing` (the agent's inventory of files already present). Returns " +
        "{ files: [{ path, content, action }], missing, open_questions, warnings }. The plan is ready " +
        "iff `missing` is empty (D5 strict); a file with any unresolved {{…}} token is reported in " +
        "`missing`. Idempotent: already-present files are 'review'/'skip', never overwritten. The " +
        "server returns content + paths only — it writes nothing (Model C, D2/D6).",
      inputSchema: {
        project_type: z.enum(PROJECT_TYPES).describe("'greenfield' or 'brownfield'."),
        answers: z
          .record(z.string(), z.union([z.string(), z.array(z.string())]))
          .describe(
            "Confirmed interview answers keyed by token id (e.g. PROJECT_NAME, LOCKED_DOCS).",
          ),
        detected: detectedSchema.optional(),
        existing: z
          .object({ files: z.array(z.string()).optional() })
          .optional()
          .describe(
            "Agent inventory of files already present in the target (for idempotent re-runs).",
          ),
      },
    },
    ({ project_type, answers, detected, existing }) => {
      const result = buildPlan(
        project_type,
        answers as KickoffAnswers,
        detected as DetectedFacts | undefined,
        existing as ExistingInventory | undefined,
      );
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: {
          files: result.files,
          missing: result.missing,
          open_questions: result.open_questions,
          warnings: result.warnings,
        },
      };
    },
  );

  // --- Procedure tool (CM-004): the "what do I do now" advisor (Model C) ---
  server.registerTool(
    "next_procedure",
    {
      title: "Get the procedure for a methodology phase",
      description:
        "Return the ordered procedure for where the agent is in the methodology loop. Supply " +
        "`phase` (one of: kickoff, goal_brief, intent_doc, session_open, session_active, " +
        "session_close, standup) and optional `facts` (e.g. a ticket id) to tailor the output. " +
        "Returns { steps, reads_first, escalation_points, notes? } sourced from the bundled guides " +
        "and conventions — the procedure half of advisor + validator. The server reads no files.",
      inputSchema: {
        phase: z.enum(PHASES).describe("Which phase of the methodology loop the agent is in."),
        facts: z
          .object({
            ticket: z.string().optional(),
            work_dir: z.string().optional(),
            goal_brief: z.string().optional(),
          })
          .optional()
          .describe("Optional facts to weave into the procedure (e.g. ticket id, work dir)."),
      },
    },
    ({ phase, facts }) => {
      const result = nextProcedure(phase, facts as ProcedureFacts | undefined);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: {
          phase: result.phase,
          steps: result.steps,
          reads_first: result.reads_first,
          escalation_points: result.escalation_points,
          ...(result.notes !== undefined ? { notes: result.notes } : {}),
        },
      };
    },
  );

  // --- Rule engines (CM-005): stateless judgments over agent-supplied facts (Model C) ---
  server.registerTool(
    "standup_due",
    {
      title: "Judge whether a standup is due",
      description:
        "Given agent-supplied facts, decide whether a standup is due. Triggers in priority order: " +
        "a deliverable gate reached → 'gate'; else a dependency intersection → 'intersection'; else " +
        "more than five working days since the last standup → 'weekly'; else 'none'. Working days are " +
        "an input (the working week varies by team), never computed from a calendar. Returns " +
        "{ due, reason, detail }.",
      inputSchema: {
        gate_reached: z.boolean().optional(),
        dependency_intersection: z.boolean().optional(),
        working_days_since_last_standup: z.number().optional(),
        last_standup_date: z.string().optional(),
        today: z.string().optional(),
      },
    },
    (args) => {
      const result = standupDue(args as StandupFacts);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: { due: result.due, reason: result.reason, detail: result.detail },
      };
    },
  );

  server.registerTool(
    "evaluate_gate",
    {
      title: "Evaluate whether a goal brief's gates are resolved",
      description:
        "Encode the goal-brief rule that no session may begin while any gate is open. Supply either a " +
        "structured `gates` list ([{ id, resolved }]) or a goal-brief `content` string, in which case " +
        "the GATE LIST checkboxes (- [ ] / - [x]) are parsed. Returns { all_resolved, unresolved, " +
        "may_begin } where may_begin === all_resolved. The server reads no files — the content is " +
        "agent-supplied.",
      inputSchema: {
        gates: z
          .array(z.object({ id: z.string(), resolved: z.boolean() }))
          .optional()
          .describe("Structured gate list."),
        content: z
          .string()
          .optional()
          .describe("A goal-brief markdown string whose GATE LIST is parsed."),
      },
    },
    (args) => {
      const result = evaluateGate(args as GateInput);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: {
          all_resolved: result.all_resolved,
          unresolved: result.unresolved,
          may_begin: result.may_begin,
        },
      };
    },
  );

  server.registerTool(
    "decision_log_guidance",
    {
      title: "Judge whether a situation belongs in the Decision Log",
      description:
        "Encode the Decision-Log 'when to use it' rules. Set whichever apply: `escalation_fired`, " +
        "`gate_resolved_cross_cutting`, `affects_multiple_tickets`, `override_architectural`, " +
        "`confined_to_one_session`. Returns { should_log, reason, entry_template? }; when should_log " +
        "is true the Context/Trigger/Decision/Rationale/Affects skeleton is returned. A decision " +
        "confined to one session does not need an entry — the session notes suffice.",
      inputSchema: {
        escalation_fired: z.boolean().optional(),
        gate_resolved_cross_cutting: z.boolean().optional(),
        affects_multiple_tickets: z.boolean().optional(),
        override_architectural: z.boolean().optional(),
        confined_to_one_session: z.boolean().optional(),
      },
    },
    (args) => {
      const result = decisionLogGuidance(args as DecisionSituation);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: {
          should_log: result.should_log,
          reason: result.reason,
          ...(result.entry_template !== undefined ? { entry_template: result.entry_template } : {}),
        },
      };
    },
  );

  // --- Kickoff prompt (CM-003): orchestrates the guide's 6 steps (D2 prompt-driven) ---
  server.registerPrompt(
    "kickoff",
    {
      title: "Guided project kickoff",
      description:
        "Walk the connecting agent through bootstrapping a project's Conducted planning structure: " +
        "read/inspect the project (greenfield vs brownfield), call kickoff_questions, interview the " +
        "human, call kickoff_plan, write the files, then verify (no stray {{ tokens) and surface the " +
        "human-judgment items. The server advises; the agent does all I/O (Model C).",
      argsSchema: {
        project_path: z
          .string()
          .optional()
          .describe("Optional path to the project being set up, for the agent's reference."),
      },
    },
    ({ project_path }) => {
      const intro =
        project_path && project_path.trim() !== ""
          ? `Kickoff target: \`${project_path}\`.\n\n`
          : "";
      return {
        messages: [
          {
            role: "user",
            content: { type: "text", text: `${intro}${KICKOFF_PROMPT}` },
          },
        ],
      };
    },
  );

  return server;
}

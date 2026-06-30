# Conducted MCP — Resolved Design Decisions

*Captured 2026-06-28, before implementation. These are locked decisions for Phase 1; revisit only via escalation.*

These resolve the open questions from `docs/DESIGN_SKETCH.md`.

## Foundational stance — Model C: advisor + stateless validator

- **The server holds no project data and touches no files or git.** The agent is the hands; the server is the methodology's brain. Project artifacts stay in the agent's own repo, written by the agent.
- **Tools are pure functions.** They take the facts the agent supplies and return judgments + procedures: validate this artifact, is a standup due given these dates, what are the steps and escalation points for this state. No side effects.
- **Resources are the single source of methodology truth.** Guides, templates, and conventions are served read-only and always current.
- **Advisory, not preventive.** The server cannot stop a violation — the agent always has direct file access. Its value is on-demand validation, procedure, and escalation determination.
- **Surface, never resolve.** The server returns escalation points; it never makes a locked decision.
- **stdio-first, but local/remote barely differ.** With no data to host and no auth-to-data, a Phase-2 remote deployment is nearly as cheap and safe as the local stdio one.

## Resolved questions

### D1 — Marquee feature: guided Q&A kickoff
The primary value is reducing the cognitive friction of project setup (greenfield or existing code) via a guided question-and-answer round. The kickoff is the **front door**, not a late build-order step.

### D2 — Q&A mechanism: **prompt-driven interview**
An MCP *prompt* instructs the connecting agent to run the interview conversationally, then call a kickoff tool with the gathered answers; the tool returns a **file plan + completeness check** for the agent to apply (the server writes nothing). Works on every MCP client today; fully model-agnostic. (MCP elicitation may be added later as an enhancement where supported — not a Phase-1 dependency.)

### D3 — Brownfield handling: **detect & pre-fill (agent detects, server supplies the rules)**
For existing code, the *agent* inspects the repo (language, framework, test setup, CI, existing conventions) and passes findings to the server; the server returns pre-fill candidates and the reduced question set, so the human confirms/corrects rather than answers from scratch. The server itself never reads the repo.

### D4 — Questionnaire shape: **branch greenfield vs brownfield**
Two paths. Greenfield asks about intended stack/structure. Brownfield confirms detected facts and asks only what is not inferable.

### D5 — Validation strictness: **strict**
Hard-refuse artifacts missing required fields (scope boundary, ≥1 acceptance criterion, ≥1 escalation trigger, growth/methodology observations). The Q&A front-loads inputs, so strict validation rarely bites — the questions guarantee completeness by construction.

### D6 — Git & files: **the server never touches them**
Repo inspection (language, framework, tests, CI, dirty tree) is done by the *agent*, which passes findings into the kickoff tools. The server reads no git and writes no files; it returns file plans and validations for the agent to apply. (Supersedes the earlier git-aware/no-auto-commit call — Model C removes the need entirely.)

### D7 — Scope: **inherently multi-project (stateless)**
Because the server holds no project data, it is project-agnostic by construction — every call is self-contained. There is no "uninitialized state" to manage and no per-project instance. (Supersedes the earlier one-project-per-server call.)

### D8 — Concurrency: **not applicable**
The server shares no mutable state across calls, so there is nothing to lock. Concurrent callers never contend.

## Carried to Phase 2 (not decided now)
Remote Streamable HTTP transport (now nearly free — no data or auth burden); MCP elicitation as an enhancement to the prompt-driven interview. **Dissolved by Model C** (no longer needed): GitHub-backed store, per-user auth-to-data, server-owned commits, multi-project handling, concurrency locking.

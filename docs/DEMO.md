# Demo — the kickoff flow

A real transcript of what a connecting agent sees. Every block below is captured
verbatim from the running server (nothing fabricated). For the full interactive
experience, connect the server to Claude Desktop / Cursor (see the
[README](../README.md)) and ask it to "run the Conducted kickoff for this project."

> A short screen recording of the kickoff running **inside an MCP client** is
> linked from the README. The transcript here shows the same flow at the protocol
> level.

---

## 1. The `kickoff` prompt — the front door

`prompts/get kickoff` returns the six-step protocol that drives the agent
(opening lines):

```
You are setting up a project's Conducted Development planning structure — the kickoff, run once
per project. The authority is the bundled guide `conducted://guide/kickoff`; read it now, plus
`conducted://template/agent-conventions`. The server advises only — **you** inspect the repo and
**you** write every file (Model C). Work the six steps:
```

## 2. `kickoff_questions` — the branched interview

`tools/call kickoff_questions { "project_type": "greenfield" }` returns the
questions the agent asks the human (brownfield pre-fills these from a repo scan):

```
- [PROJECT_NAME] What is the project's name?
- [WORK_DIR] What directory holds the planning structure (goal-briefs, intent-docs, session-logs, standups)?
- [TICKET_PREFIX] What prefix do this project's tickets use (e.g. CD, CM)?
- [GOAL_BRIEF_PREFIX] What prefix do goal briefs use? (optional)
- [PREREQS] What must be installed and reachable before a session starts (runtime, SDKs, package manager, test tooling, CI)?
- [LOCKED_DOCS] Which documents are locked decisions that every session must treat as contract and never silently edit? This is a human judgment call — do not guess; name the real docs.
- [ENG_CONVENTIONS_LOCATION] Where do this project's engineering/code conventions live? (optional)
- [BRANCH_PATTERN] What branch-naming pattern should sessions use? Leave unset to adopt the default. (optional)
```

The agent gathers answers, then calls `kickoff_plan`, which returns the file plan
(the four `_template.md` files, `decision-log.md`, and a filled
`AGENT_CONVENTIONS.md`) for the agent to write — strict completeness, idempotent
re-runs, zero stray `{{…}}` tokens.

## 3. `next_procedure` — "what do I do now?"

`tools/call next_procedure { "phase": "session_open" }` returns the ordered
procedure for that phase of the loop:

```
1. Read the intent doc end-to-end — do not skim, do not start from memory.
2. Re-read the locked decisions it references — they are the contract.
3. Verify prerequisites are installed and reachable; if anything required is missing, do not start — surface, then stop.
4. Confirm your understanding of the scope boundary (what is IN and OUT) before producing anything.
5. Review open escalation triggers from prior sessions and any open Decision Log items that affect this ticket; resolve them first.
6. Open the session log and update it continuously as you work — not as a retrospective.
```

It also returns `reads_first` and `escalation_points` for the phase. The other
rule tools — `validate_artifact`, `standup_due`, `evaluate_gate`,
`decision_log_guidance` — check the methodology's mechanics on demand.

---

## It runs live, too

The same surface is served from a stateless Cloudflare Worker. A real client
connecting over the network to
`https://conducted-mcp.jonathanmostov.workers.dev/mcp` enumerates **12 resources +
7 tools + the `kickoff` prompt** and calls a sample tool — verified by the remote
smoke test (`npm run smoke:remote -- <url>`).

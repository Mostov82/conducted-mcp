# Conducted MCP — Starting Design Sketch

*A model-agnostic MCP server that lets any connecting agent plan and track a project under the Conducted Development methodology.*

**Status:** Design sketch — not yet a Goal Brief. Pre-cycle exploration.
**Date:** 2026-06-28
**Companion to:** the efficacy/cost assessment that preceded it.

---

## 1. Design principles (the constraints the design must not violate)

These come straight from the methodology and are non-negotiable. They are why this is *not* a generic project-tracker.

1. **Files are canonical. The server is an enforcement layer, not a database.** The source of truth stays a repo of markdown artifacts (`goal-briefs/`, `intent-docs/`, `session-logs/`, `standups/`, `decision-log.md`). The server reads and writes those same files. If the server disappears, the project is still fully legible in git. This is the methodology's own rule: *"the methodology is the practice, not the tooling,"* and *"if you cannot reach a file, STOP."* A server that hid state behind an opaque API would break the methodology it claims to serve.

2. **The server adds only what files alone cannot do.** Three things: *enforce invariants* (append-only, no session without an intent doc), *enforce rituals* (the solo standup that "is the first ceremony to disappear"), and *answer queries* across artifacts. Everything else is just file I/O the agent could already do.

3. **Legibility over convenience.** Every write the server makes must produce a diff a human can read in git. No binary state, no hidden index that is the real truth.

4. **Model- and tool-agnostic.** The conventions insist any agent (Claude, Cursor, a local model) can operate the methodology. The MCP surface must therefore be self-describing — the rituals and rules travel *in* the resources and prompts, so a connecting agent needs no out-of-band knowledge.

5. **Surface, don't resolve.** The server must never make a locked decision (scope, architecture, naming, pricing). When an escalation fires, the server's job is to *record and surface*, never to decide.

6. **stdio-first.** Build and learn on a local stdio server (zero hosting, no auth). Promote to remote Streamable HTTP only when multi-user is real.

---

## 2. Architecture

```
   MCP client (Claude Desktop / Code / Cursor)
                  │  stdio (phase 1)  ·  Streamable HTTP (phase 2)
                  ▼
        ┌───────────────────────┐
        │   Conducted MCP server │
        │  ─ resources (read)    │
        │  ─ tools (act/write)   │
        │  ─ prompts (rituals)   │
        │  ─ validators          │
        └──────────┬────────────┘
                   │ reads/writes plain markdown
                   ▼
        work/   (the canonical repo — source of truth)
          ├─ AGENT_CONVENTIONS.md
          ├─ goal-briefs/        GB-XX.md
          ├─ intent-docs/        CD-XXX.md
          ├─ session-logs/       CD-XXX_YYYY-MM-DD.md
          ├─ standups/           GB-XX-cycle-N.md
          ├─ decision-log.md
          └─ .conducted/index.json   (derived cache — rebuildable, never authoritative)
```

The server owns one config value: the **work directory root**. Everything else it derives by reading the tree. The `.conducted/index.json` is a *rebuildable cache* (open tickets, gate state, last-standup timestamp) — if deleted, the server reconstructs it by re-parsing the markdown. It is never the source of truth.

The ticket/brief prefixes (`CD-`, `GB-`, or the solo case study's `DD-`) are read from `AGENT_CONVENTIONS.md`, not hardcoded.

---

## 3. The domain as a state machine

The methodology's core loop *is* the state machine the server enforces. Each work item moves through layers and "nothing skips a layer."

```
Goal Brief        state: gates_open → gates_resolved
   │  (a brief cannot spawn sessions while any gate is open)
   ▼
Intent Doc        state: draft → ready → in_session → complete | cancelled
   │  (a session cannot open against a draft or incomplete intent doc)
   ▼
Session           state: open → paused(escalation) → closed
   │  (only one open session per ticket; log written continuously)
   ▼
Standup           triggered at: gate boundary | dependency intersection | weekly
        (the next cycle's sessions are blocked until the gate's standup exists)
```

The server's enforcement value lives in the parenthetical guards. Those are the rules a human silently breaks when "work is going well."

---

## 4. Resources (the read surface)

Resources are how a connecting agent *orients* without the human pasting files. They map to the methodology's "everything must be reachable before you start" requirement.

| URI | Returns |
|---|---|
| `conducted://guide/{kickoff,goal-brief,intent-doc,session,standup}` | The methodology guide text — so any agent learns the rules in-band |
| `conducted://conventions` | The project's filled-in `AGENT_CONVENTIONS.md` |
| `conducted://state` | Project snapshot: open tickets, each brief's gate state, current open sessions, last standup date, whether a standup is overdue |
| `conducted://goal-brief/{GB-XX}` | A brief with its decomposition table and live gate status |
| `conducted://intent-doc/{CD-XXX}` | An intent doc plus its session history |
| `conducted://decision-log` | The append-only decision log |
| `conducted://standup/latest` | Most recent standup, for carry-forward context |

`conducted://state` is the one a well-behaved agent should read first every session — it is the machine-readable version of the conventions' §12 "what must be reachable" checklist.

---

## 5. Tools (the act / write surface)

Grouped by layer. Every write tool (a) validates against the invariant for that artifact, (b) refuses with a clear escalation message if the move is illegal, and (c) produces a human-legible markdown diff.

### Layer 0–1 — planning

```
create_goal_brief(title, business_goal, interpreted_intent,
                  definition_of_done, constraints, gates[], decomposition[])
    → writes goal-briefs/GB-XX.md from template; state = gates_open

resolve_gate(brief_id, gate_n, resolution)
    → records a gate resolution inline; when all gates closed, state = gates_resolved
    → GUARD: does not itself decide the gate — resolution text is supplied by the human

create_intent_doc(brief_id, ticket_id, goal, scope_in[], scope_out[],
                  acceptance_criteria[], escalation_triggers[], context_notes)
    → writes intent-docs/CD-XXX.md; state = draft
    → GUARD: rejects if parent brief still gates_open
    → VALIDATE: scope boundary present, ≥1 acceptance criterion, ≥1 escalation trigger

mark_intent_ready(ticket_id)
    → draft → ready (the explicit "this is now a contract" transition)
```

### Layer 2 — execution

```
open_session(ticket_id, agent_label)
    → creates session-logs/CD-XXX_YYYY-MM-DD.md; intent state → in_session
    → GUARD (the headline feature): refuses if
        · no ready intent doc exists for the ticket, OR
        · an open session already exists for it, OR
        · the parent gate's standup is overdue
    → returns the conventions + locked-decision list the agent MUST read first

append_session_log(ticket_id, what_happened, decisions[], escalations[],
                   acceptance_status[], files_touched[])
    → appends to the open log (continuous-writing, not retrospective)
    → GUARD: append-only — never rewrites earlier entries

fire_escalation(ticket_id, trigger, observed, options_considered)
    → records escalation in the session log AND surfaces it (returns needs_human=true)
    → session state → paused; does NOT resolve

close_session(ticket_id, acceptance_final[], whats_next, growth_observation)
    → writes end time, appends to intent doc SESSION NOTES, sets intent
      complete or back to ready (needs another session)
    → VALIDATE: growth_observation required (the methodology's learning hook)
```

### Layer 3 — continuity

```
log_decision(context, trigger, decision, rationale, affects[])
    → appends one entry to decision-log.md (append-only)

check_standup_due()
    → returns {due: bool, reason: gate|intersection|weekly|none, since: date}
    → the antidote to the solo-standup-gap; safe to call on every session open

create_standup(brief_id, cycle_n, trigger, shipped[], gate_produced,
               methodology_observations, dependency_intersections, next_cycle)
    → writes standups/GB-XX-cycle-N.md; clears the "standup overdue" flag
    → VALIDATE: methodology_observations non-empty (the field that lets the
      methodology learn — explicitly called out as the one that goes unfilled)
```

### Read/query helpers (thin)

```
list_open_tickets(brief_id?)        validate_artifact(path)   // dry-run the invariants
whats_blocking(ticket_id)           // dependency-graph lookup from the decomposition table
```

---

## 6. Prompts (the rituals, as first-class MCP prompts)

MCP *prompts* are the right home for the methodology's ceremonies — they let the human invoke a ritual by name and have the agent run it correctly.

| Prompt | What it drives |
|---|---|
| `kickoff` | Walks an agent through building the `work/` structure, templates, and a project `AGENT_CONVENTIONS.md` (the once-per-project bootstrap) |
| `translate_goal` | Goal Brief authoring: business goal → interpreted intent → DoD → gates → decomposition |
| `start_session` | The pre-session checklist: read conventions, read locked decisions, open log, confirm scope — *then* call `open_session` |
| `run_standup` | Conducts the standup, ensuring all five fields (incl. methodology observations) are filled before `create_standup` |
| `close_session` | The closing discipline: acceptance status, intent-doc session note, growth observation |

This is the cleanest expression of "model-agnostic": the ritual lives in the prompt, so any client that speaks MCP runs the methodology the same way.

---

## 7. Invariants the server enforces (the actual product value)

These are the rules files alone cannot guard. Each maps to a line in the conventions.

1. **No session without a ready intent doc** — `open_session` guard. (Conventions §1, README step 6.)
2. **Append-only logs and decision log** — `append_session_log`, `log_decision` never rewrite. (§2, §9.)
3. **Scope boundary must exist before work** — `create_intent_doc` validation. (§3.)
4. **Escalations surface, never auto-resolve** — `fire_escalation` returns `needs_human`. (§4.)
5. **Locked decisions are read-only to the server** — no tool edits a locked-decision doc. (§9.)
6. **Standup gate-blocking** — next cycle's `open_session` blocked until the gate standup exists. (§8, standup.md "solo gap.")
7. **Learning fields are mandatory** — `growth_observation` and `methodology_observations` required on close/standup. (session.md, standup.md.)
8. **Cancel, don't delete** — cancellation is a state transition (intent → `cancelled`, per §3's machine); no delete tool exists. (§9.)

If the server enforces these eight and nothing else, it has earned its place.

---

## 8. Storage & the scale-to-zero shape

- **Phase 1 (self-study):** local stdio server, work dir on disk or a local git clone. Zero hosting, zero auth. Full protocol surface exercised.
- **Phase 2 (remote, multi-user):** Streamable HTTP on Cloudflare Workers (true scale-to-zero), with the work dir backed by a **GitHub repo** accessed through the Git API — so the canonical artifacts stay diffable and the store costs $0. The `.conducted/index.json` cache lives in Workers KV or is rebuilt on cold start.
- **The one real cost is auth, not compute.** Remote + multi-user means per-user GitHub-scoped tokens or OAuth. That is engineering effort, and it is where "scale to zero" stops being free in *time* even while staying free in *dollars*.

---

## 9. Suggested build order (each a candidate intent doc)

1. **Server skeleton + `conducted://state` + `list_open_tickets`** — read-only over an existing `work/` tree. Proves parsing and orientation. No risk.
2. **`open_session` / `append_session_log` / `close_session`** with their guards — the execution core and the append-only invariant.
3. **`create_intent_doc` + validation** — the contract-authoring path.
4. **`check_standup_due` + `create_standup`** — the ritual-enforcement feature (the actual differentiator).
5. **Prompts** (`start_session`, `run_standup`) — wrap the rituals.
6. **`create_goal_brief` + `resolve_gate`** — the planning front-end.
7. **Phase 2**: Streamable HTTP, GitHub backing, auth.

Build 1–4 as the self-study MVP; that alone is a complete, useful loop and a full tour of MCP resources + tools.

---

## 10. Open design questions (escalations for the human)

These are genuine forks the design should *not* decide unilaterally — surface them per the methodology's own rule.

- **Does the server own git, or only the files?** Committing on each write makes diffs first-class but couples the server to a VCS. Recommendation: phase 1 writes files only; phase 2 commits.
- **One project per server, or multi-project?** stdio-first implies one work dir per server instance. Multi-tenant is a phase-2 concern that drags auth in with it.
- **Concurrency:** if two agents connect, the "one open session per ticket" guard needs a lock. Trivial single-user; real once remote.
- **How strict is validation?** Hard-refuse on a missing acceptance criterion, or warn-and-allow? Strict teaches the methodology; lenient avoids friction. Probably strict — the friction *is* the methodology.

---

*Conducted MCP — design sketch. The server is the discipline made executable; the files remain the truth.*

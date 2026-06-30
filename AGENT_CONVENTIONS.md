# Agent Conventions — Conducted MCP

These conventions apply to **every session** in this project, regardless of which agent, model, or tool executes them. They are model- and provider-agnostic.

This project is itself a Conducted Development case study: we build the Conducted MCP *using* the methodology it implements. The locked decisions are in [`DECISIONS.md`](DECISIONS.md) (D1–D8, Model C) and the design sketch [`docs/DESIGN_SKETCH.md`](docs/DESIGN_SKETCH.md).

---

## 1. Before any session begins

- Read the relevant **intent document** in `work/intent-docs/` end-to-end. Do not skim.
- Re-read the locked decisions it references: **`DECISIONS.md`** and the **design sketch**. These are the contract.
- Verify prerequisites are installed and reachable: **Node.js (LTS) + npm**, and the official **`@modelcontextprotocol/sdk`** (TypeScript). If anything required is missing, **do not start work** — surface, then stop.
- Open a session log (see §2).

If you cannot truthfully say "I have read and understood the intent doc and the locked decisions it references," do not begin.

---

## 2. The session log

Every session produces a log, written **continuously as it happens**, not as a retrospective.

Location: `work/session-logs/CM-XXX_YYYY-MM-DD.md`. If a session spans multiple calendar days, open a second file with the next date — do not edit prior dated logs.

Use the methodology session-log format: pre-session checklist, running timeline, decisions made, escalations fired, acceptance-criteria status, files touched, carry-forward for the next standup.

---

## 3. Scope discipline

- The intent doc defines an IN/OUT scope boundary. **Do not exceed it.**
- "While I'm here, let me also…" → note it under carry-forward; do not act on it.
- If the work cannot be completed within scope, that is an **escalation**, not a reason to widen scope.
- Any change to shared infra/CI outside the ticket's scope is an **escalation, not a silent edit** — surface it, apply the minimal unblock, spin the root fix into its own ticket.

---

## 4. Escalation triggers

The intent doc lists numbered escalation triggers. When one fires: stop the affected thread, write the escalation into the session log, surface it to the human, and **do not resolve unilaterally**. Record the resolution before continuing. If something feels like a judgment call the human should make but no listed trigger covers it, **treat it as an unlisted trigger and surface anyway**.

---

## 5. Locked decisions (Model C is locked)

The Model C architecture is locked: **the server holds no project data and touches no files or git; tools are pure functions returning judgments + procedures; the agent does all I/O.** During a session:

- **Do not revisit locked decisions.** If one seems wrong, surface as an escalation — do not silently deviate.
- **Do not introduce libraries, tools, or patterns not named in the locked docs.** Surface alternatives as escalations.
- Runtime is **TypeScript + the official MCP SDK** (Gate 1). Do not substitute a different runtime or a non-official SDK without surfacing.

---

## 6. Commits, branches, PRs *(ratified 2026-06-29)*

- Branch: `ticket-CM-XXX-[short-slug]`. One ticket per branch.
- Commit messages include the ticket id.
- Open a PR when acceptance criteria are met, or when an escalation needs review. PR description links the intent doc, lists which acceptance criteria are checked, and lists any escalations.
- Never commit secrets.

---

## 7. Ending a session

- Update the session log with the end time.
- Append a brief entry to the intent doc's `## SESSION NOTES` (do not edit prior entries).
- If the ticket is complete: confirm acceptance criteria, open/finalise the PR, prepare for human review.
- If paused: note explicitly what's next.

---

## 8. Standups

Written at cycle-gate boundaries, not after every session. Standups live in `work/standups/`. Methodology observations are required — that field is how the methodology learns.

---

## 9. What the agent does NOT do

- Does **not** edit locked-decision docs (`DECISIONS.md`, the design sketch) to resolve an in-session question — those are sessions of their own, owned by the human.
- Does **not** edit prior session logs or prior decision-log entries (append-only).
- Does **not** delete intent docs (cancel = state transition; preserve).
- Does **not** make decisions on locked questions (architecture, scope, naming, runtime). Surface as escalation.
- Does **not** build the server such that it writes files or touches git — that violates Model C. The server returns plans and judgments; the agent applies them.

---

## 10. Engineering conventions *(ratified 2026-06-29)*

TypeScript `strict` mode; ESLint + Prettier; Vitest for the pure-function validators and rule engines. Code-level conventions live in the repo (a `CONTRIBUTING.md` or equivalent), not here — this document is methodology-level only. If you discover a methodology-level convention that should exist but doesn't, surface it as carry-forward; new conventions are added through human review, not unilaterally.

---

*Conducted MCP — model- and provider-agnostic by design.*

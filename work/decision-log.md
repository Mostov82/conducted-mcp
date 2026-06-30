# DECISION LOG — Conducted MCP

*Append-only. One entry per decision. Do not edit prior entries.*

---

### DECISION — 2026-06-28

**Context:** Opening the Conducted MCP subproject. Four kickoff-shaped design questions and three foundational calls were open after the design sketch.
**Trigger:** Pre-implementation design review with the human.
**Decision:** Locked D1–D8 as recorded in `../DECISIONS.md` — marquee Q&A kickoff (D1); prompt-driven interview (D2); brownfield detect-and-pre-fill (D3); greenfield/brownfield branching (D4); strict validation (D5); git-aware no-auto-commit (D6); one-project-per-server with uninitialized state (D7); concurrency deferred (D8).
**Rationale:** The four answered design questions all reinforce friction-free strictness: a branching, pre-filling, prompt-driven interview makes complete artifacts cheap to produce, so strict validation never has to reject. stdio-first keeps Phase 1 zero-cost and auth-free.
**Affects:** GB-01 and all Phase-1 intent docs. Phase-2 items (remote transport, auth, GitHub store, elicitation, concurrency) explicitly out of scope until a later Goal Brief.

---

### DECISION — 2026-06-28 (b)

**Context:** While clarifying how the server would "hold" data and access git, we recognized that the calling agent always has its own file/git access, so a server that sits in the I/O path cannot truly *enforce* anything — it can only be the path that happens to be used. The "enforcement layer" framing (model A) was overstated.
**Trigger:** Architecture review prompted by the human's question + their proposal that the MCP "return procedures and escalation points to the calling agent, which then proceeds accordingly."
**Decision:** Adopt **Model C — stateless advisor + validator.** The server holds no project data and touches no files or git. Tools are pure functions that take facts the agent supplies and return judgments + procedures (validate artifact, standup-due, gate eval, next-procedure, escalation points). The agent does all I/O. Supersedes the actor framing and the D6/D7/D8 calls from entry (a); validation strictness (D5) and the prompt-driven branching kickoff (D2–D4) carry over and become the core mechanism.
**Rationale:** Enforcement-by-I/O-path was illusory given the agent's direct file access. Model C keeps the real value (on-demand validation, current procedures, escalation determination), is more faithful to "the discipline is the methodology," and dissolves the entire Phase-2 burden — no store, no auth-to-data, no concurrency — making local and remote nearly identical and nearly free.
**Affects:** Supersedes D6/D7/D8; reshapes GB-01 (interpreted intent, DoD, gates, decomposition CM-001–005); updates README and DECISIONS.md. No code written yet, so no rework cost.

---

### DECISION — 2026-06-28 (c)

**Context:** The server must serve the methodology guides/templates as resources. To stay self-contained and distributable it bundles (vendors) that text, creating a second copy that can drift from the canonical `methodology-guides` folder — which is still evolving (case-study-in-progress sections).
**Trigger:** CM-001 escalation trigger #2 (source-of-truth question), surfaced for human decision.
**Decision:** Vendor via a **build-time sync script** (`npm run sync-guides`) that regenerates the bundled copy from the canonical folder. The canonical folder remains the single source of truth; the bundled copy is a never-hand-edited build artifact. Heavier mechanisms (git submodule / published package) deferred until/unless the server is distributed independently of that folder.
**Rationale:** Keeps a single master and removes the "forgot to re-copy" drift failure for ~20 min of extra work, without the version-bump overhead of a submodule that the current solo, co-developed setup doesn't yet need.
**Affects:** CM-001 scope (+1 acceptance criterion), escalation trigger #2 (resolved). Gate 1 (TypeScript) already ratified.

---

### DECISION — 2026-06-29

**Context:** CM-001 ran on a non-git-initialised working tree, so conventions §6 (branch/PR per ticket) could not be honored, and §6/§10 engineering defaults were still marked "proposed — awaiting ratification." CM-001 had in practice already adopted the §10 tooling (strict TS, ESLint, Prettier, Vitest).
**Trigger:** Human review at the start of the CM-002 drafting session.
**Decision:** (1) **Ratify** AGENT_CONVENTIONS §6 (commits/branches/PRs) and §10 (engineering conventions) as binding, effective 2026-06-29. (2) Add **git initialisation + ticket branch as "Step 0" of CM-002**: `git init`, initial commit of the current tree, then work on `ticket-CM-002-validators`; PR per ticket from here on.
**Rationale:** The tooling was already in use, so ratifying only formalises reality. Initialising git at the start of CM-002 (rather than retroactively) gives every ticket from CM-002 on a clean per-ticket branch and reviewable diff, with the initial commit preserving CM-001's output as the baseline.
**Affects:** AGENT_CONVENTIONS §6/§10 (caveats removed); CM-002 (Step 0 + 1 acceptance criterion + context note); all future tickets' branch/PR workflow. CONTRIBUTING.md deferred as a future-ticket candidate.

---

### DECISION — 2026-06-30

**Context:** GB-01 Cycle 1 (CM-001→003) closed at its deliverable gate; the standup surfaced three carry-forwards — a recurring CRLF/Prettier `endOfLine` mismatch (carried three sessions), two too-shallow design-sketch links (GB-01, CM-001), and a missing `CONTRIBUTING.md` (§10).
**Trigger:** Standup "What changes for the next cycle" + human sequencing decision for Cycle 2.
**Decision:** Open **CM-006 (infra & docs housekeeping)** and run it **first in Cycle 2, before CM-004/CM-005**, to clear the debt rather than roll it forward (closeout principle). CM-006 added to GB-01's decomposition (linked tickets now CM-001–006). After CM-006, CM-004 and CM-005 proceed and may run in parallel (no ordering constraint).
**Rationale:** The CRLF noise risks a spurious "reformat-the-world" diff and has recurred every session; fixing it before two more feature tickets stack on the repo is cheaper than after. Infra-first matches the "don't roll debt into the next cycle" practice.
**Affects:** GB-01 (CM-006 row + cycle plan); new CM-006 intent doc; Cycle-2 ordering. No runtime/Model C change from CM-006.

---

### DECISION — 2026-06-30 (b)

**Context:** GB-01 fully delivered (CM-001–006; Cycle-2 standup PR #7). No next ticket under it; a new Goal Brief was needed. Candidate directions: publish-for-discovery, remote hosting, the orchestrating-prompts Phase-1 follow-on, or MCP elicitation.
**Trigger:** Deliverable gate (GB-01 complete) + the standup's "decide the next cycle" hand-off — a human/product call.
**Decision:** Open **GB-02 — "Ship it public: publish + host for discovery,"** combining the publishing push and a stateless remote deployment into one initiative (the user's two stated goals: discoverable + genuinely "real"). Decomposed CM-007–012 across two cycles; OAuth deferred (CM-013, optional). The orchestrating prompts and MCP elicitation remain separate future Goal Briefs.
**Rationale:** The recruitment artifact is strongest when public, installable, listed, *and* live; Model C makes the hosting cheap and auth-free-safe, so combining publish + host costs little extra and reads as the most complete "show & tell." Gates 1–5 capture the human decisions (repo strategy, exposure, platform, auth, naming).
**Affects:** New GB-02 + CM-007–012 intent docs (to be drafted as gates resolve); the private repo stays private; basis is `PUBLISHING_PLAN.md`. No change to the GB-01 deliverable.

---

### DECISION — 2026-06-30 (c)

**Context:** GB-02 opened with five gates (repo strategy, exposure, hosting, auth, naming) awaiting ratification before sessions could begin.
**Trigger:** Gate ratification with the human.
**Decision:** Gates 1–5 resolved: (1) **clean separate public repo**, private repo stays the working space; (2) expose **full `work/` + DECISIONS + design sketch + conventions + CONTRIBUTING**, **keep `PUBLISHING_PLAN.md` private**; (3) **Cloudflare stateless `createMcpHandler`**; (4) **public/unauthenticated first** (Model C safe; Cloudflare rate-limiting guard), OAuth deferred to optional CM-013; (5) npm **`conducted-mcp`** (fall back to scoped `@mostov82/conducted-mcp`), registry namespace **`io.github.Mostov82/conducted-mcp`**. GB-02 status → work may begin.
**Rationale:** All but naming took the recommended path: the clean repo + curated exposure maximizes the recruitment signal while controlling what's shown; Cloudflare stateless is cheapest and most "real"; unauthenticated-first is safe and reversible under Model C. Naming is the human's; availability is checked in CM-010.
**Affects:** GB-02 gates closed; CM-007 may be drafted/run; CM-010 must verify npm name availability (escalation if taken); CM-013 (OAuth) parked as optional.

---

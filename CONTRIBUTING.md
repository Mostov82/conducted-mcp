# Contributing — Conducted MCP

Code-level engineering conventions for this repository. These complement
[`AGENT_CONVENTIONS.md`](AGENT_CONVENTIONS.md), which is **methodology-level** and
explicitly defers code conventions here (§10: "Code-level conventions live in the
repo … not here"). The locked architectural decisions are in
[`DECISIONS.md`](DECISIONS.md) (D1–D8, **Model C**).

## Stack

- **Language:** TypeScript in `strict` mode, ESM (`"type": "module"`). Use
  `.js` extensions in relative imports (NodeNext/`verbatimModuleSyntax`); import
  types with `import type`.
- **Runtime:** Node.js ≥ 20. The shipped server is the official
  `@modelcontextprotocol/sdk` over stdio.
- **Validation at tool boundaries:** zod input schemas.
- **Lint/format:** ESLint (`typescript-eslint`, flat config) + Prettier
  (`.prettierrc.json` — 100 print width, double quotes, trailing commas).
- **Tests:** Vitest. Tool/prompt surfaces are exercised over a real `Client`
  with `InMemoryTransport`; pure logic is tested independently of the MCP layer.

## Repository layout

```
src/
  server.ts          createServer() — registers resources, tools, prompts
  index.ts           stdio entry point (diagnostics to stderr only)
  generated/         AUTO-GENERATED bundled methodology text — do not hand-edit
  validators/        pure artifact validators behind validate_artifact
  kickoff/           pure kickoff logic behind kickoff_questions / kickoff_plan
scripts/sync-guides.ts   build-time bundler (methodology folder -> generated/)
test/                Vitest specs (pure unit + MCP smoke)
```

## Build & checks

```
npm run build     # sync-guides, then strict tsc
npm run lint      # eslint + prettier --check
npm test          # vitest run (pretest re-runs sync-guides)
npm run format    # prettier --write
```

`src/generated/guides.ts` is a **build artifact** produced by `npm run sync-guides`
from the canonical methodology-guides folder (`CONDUCTED_GUIDES_SRC`, default
`../../methodology-guides`). Never hand-edit it; regenerate instead. `build` and
`pretest` regenerate it, so a checkout always has a current copy.

## Model C boundary (non-negotiable)

The shipped server holds no project data and touches **no files or git at
runtime**. Tools are pure functions over caller-supplied facts; the agent does
all I/O. Keep `fs`/`child_process`/git out of `src/` (they belong only in the
build-time `scripts/`). A quick grep over `src/` is the standing check.

## Practices

- **Verify the installed SDK signature before building against it.** Check the
  method's shape in the installed `@modelcontextprotocol/sdk` `.d.ts`
  (`registerResource`/`registerTool`/`registerPrompt`) rather than assuming from
  memory. This one-grep check has paid for itself at every layer (resources,
  tools, prompts) — see the CM-001/002/003 session logs.
- **Tool results** return both a JSON `text` content block and `structuredContent`
  with the same shape, so callers can consume either.
- **Dogfood the validators.** When closing a ticket, validate the project's own
  new artifacts (session logs, standups) with `validate_artifact` — it is the
  cheapest check that the required-section rules still match the templates.
- **Line endings** are normalized to LF via [`.gitattributes`](.gitattributes)
  (`* text=auto eol=lf`) so Prettier and git agree regardless of a contributor's
  `core.autocrlf` setting.

---

*Methodology and process conventions live in [`AGENT_CONVENTIONS.md`](AGENT_CONVENTIONS.md);
this file is code-level only.*

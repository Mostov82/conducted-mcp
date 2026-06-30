/**
 * sync-guides — build-time bundler for the Conducted methodology text.
 *
 * Reads the canonical methodology-guides folder (the single source of truth) plus
 * this project's AGENT_CONVENTIONS.md, and regenerates `src/generated/guides.ts`
 * as a bundled, type-safe build artifact. The server NEVER reads these files at
 * runtime — it imports the generated module. The generated file is not hand-edited;
 * re-running with unchanged sources produces no diff.
 *
 * Source path is configurable via the CONDUCTED_GUIDES_SRC env var; it defaults to
 * `../../methodology-guides` relative to the repo root (the canonical layout).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** A resource to bundle: where its text comes from and how it is presented. */
interface ManifestEntry {
  /** Public resource URI. */
  uri: string;
  /** Stable registration name / slug. */
  name: string;
  /** Where this entry comes from. */
  source: { base: "guides" | "repo"; relPath: string };
  title: string;
  description: string;
}

/**
 * The canonical mapping. This is the single place the URI surface is defined.
 * `guides` base = the canonical methodology-guides folder (CONDUCTED_GUIDES_SRC).
 * `repo` base = this project's own files (e.g. its filled-in conventions).
 */
const MANIFEST: ManifestEntry[] = [
  // --- Methodology guides ---
  {
    uri: "conducted://guide/kickoff",
    name: "guide-kickoff",
    source: { base: "guides", relPath: "kickoff.md" },
    title: "Guide: Kickoff",
    description: "How to bootstrap a project under the Conducted Development methodology.",
  },
  {
    uri: "conducted://guide/goal-brief",
    name: "guide-goal-brief",
    source: { base: "guides", relPath: "goal-brief.md" },
    title: "Guide: Goal Brief",
    description:
      "How to author a Goal Brief (business goal → intent → DoD → gates → decomposition).",
  },
  {
    uri: "conducted://guide/intent-doc",
    name: "guide-intent-doc",
    source: { base: "guides", relPath: "intent-doc.md" },
    title: "Guide: Intent Document",
    description: "How to author an intent document (the per-ticket contract).",
  },
  {
    uri: "conducted://guide/session",
    name: "guide-session",
    source: { base: "guides", relPath: "session.md" },
    title: "Guide: Session",
    description: "How to run and log a working session under the methodology.",
  },
  {
    uri: "conducted://guide/standup",
    name: "guide-standup",
    source: { base: "guides", relPath: "standup.md" },
    title: "Guide: Standup",
    description: "How and when to run a standup (the ritual that lets the methodology learn).",
  },

  // --- Templates ---
  {
    uri: "conducted://template/goal-brief",
    name: "template-goal-brief",
    source: { base: "guides", relPath: "templates/goal-brief.md" },
    title: "Template: Goal Brief",
    description: "Fill-in template for a Goal Brief.",
  },
  {
    uri: "conducted://template/intent-doc",
    name: "template-intent-doc",
    source: { base: "guides", relPath: "templates/intent-doc.md" },
    title: "Template: Intent Document",
    description: "Fill-in template for an intent document.",
  },
  {
    uri: "conducted://template/session-log",
    name: "template-session-log",
    source: { base: "guides", relPath: "templates/session-log.md" },
    title: "Template: Session Log",
    description: "Fill-in template for a session log.",
  },
  {
    uri: "conducted://template/standup",
    name: "template-standup",
    source: { base: "guides", relPath: "templates/standup.md" },
    title: "Template: Standup",
    description: "Fill-in template for a standup.",
  },
  {
    uri: "conducted://template/decision-log",
    name: "template-decision-log",
    source: { base: "guides", relPath: "templates/decision-log.md" },
    title: "Template: Decision Log",
    description: "Fill-in template for the append-only decision log.",
  },
  {
    uri: "conducted://template/agent-conventions",
    name: "template-agent-conventions",
    source: { base: "guides", relPath: "templates/agent-conventions.md" },
    title: "Template: Agent Conventions",
    description: "Fill-in template for a project's AGENT_CONVENTIONS.md.",
  },

  // --- This project's filled-in conventions ---
  {
    uri: "conducted://conventions",
    name: "conventions",
    source: { base: "repo", relPath: "AGENT_CONVENTIONS.md" },
    title: "Conducted MCP — Agent Conventions",
    description: "This project's filled-in AGENT_CONVENTIONS.md.",
  },
];

function fail(message: string): never {
  console.error(`\n[sync-guides] ERROR: ${message}\n`);
  process.exit(1);
}

function resolveGuidesRoot(): string {
  const fromEnv = process.env.CONDUCTED_GUIDES_SRC;
  const guidesRoot = fromEnv
    ? resolve(fromEnv)
    : resolve(REPO_ROOT, "..", "..", "methodology-guides");
  if (!existsSync(guidesRoot)) {
    fail(
      `canonical guides folder not found at "${guidesRoot}".\n` +
        `Set CONDUCTED_GUIDES_SRC to the methodology-guides folder, e.g.\n` +
        `  CONDUCTED_GUIDES_SRC="/path/to/methodology-guides" npm run sync-guides`,
    );
  }
  return guidesRoot;
}

function main(): void {
  const guidesRoot = resolveGuidesRoot();

  const bundled = MANIFEST.map((entry) => {
    const baseDir = entry.source.base === "guides" ? guidesRoot : REPO_ROOT;
    const absPath = join(baseDir, entry.source.relPath);
    if (!existsSync(absPath)) {
      fail(
        `source file for ${entry.uri} not found at "${absPath}".\n` +
          `The canonical methodology folder may be incomplete or out of date.`,
      );
    }
    const text = readFileSync(absPath, "utf8");
    if (text.trim().length === 0) {
      fail(`source file for ${entry.uri} at "${absPath}" is empty.`);
    }
    return {
      uri: entry.uri,
      name: entry.name,
      title: entry.title,
      description: entry.description,
      mimeType: "text/markdown",
      text,
    };
  });

  const header =
    "// AUTO-GENERATED by `npm run sync-guides`. DO NOT EDIT.\n" +
    "// Regenerate from the canonical methodology-guides folder; never hand-edit.\n" +
    "// This is the bundled methodology text the server serves at runtime.\n\n";

  const body =
    "export interface BundledResource {\n" +
    "  readonly uri: string;\n" +
    "  readonly name: string;\n" +
    "  readonly title: string;\n" +
    "  readonly description: string;\n" +
    "  readonly mimeType: string;\n" +
    "  readonly text: string;\n" +
    "}\n\n" +
    `export const BUNDLED_RESOURCES: readonly BundledResource[] = ${JSON.stringify(
      bundled,
      null,
      2,
    )} as const;\n`;

  const outPath = join(REPO_ROOT, "src", "generated", "guides.ts");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, header + body, "utf8");

  console.error(
    `[sync-guides] wrote ${bundled.length} resources -> ${outPath} (source: ${guidesRoot})`,
  );
}

main();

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
 *
 * Standalone build (CM-010): the generated module is committed, so when the
 * canonical source folder is absent — a clean `npm install` of the published
 * package, or a clone of the public repo, neither of which has the private
 * methodology-guides folder — this step keeps the committed `src/generated/guides.ts`
 * instead of failing. Regeneration only happens where the source is present.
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

/**
 * Genericize private case-study references in the canonical methodology text so the
 * bundled module — which ships publicly via the npm package and the public repo
 * (CM-010) — carries no private context. The canonical source may use the broader
 * private project as an example; the *bundled* copy must not (CM-007 privacy
 * discipline applied to the guides themselves).
 */
const SCRUBS: ReadonlyArray<readonly [RegExp, string]> = [
  // The private case study's parallel track, used as an example in the kickoff guide.
  [/work-secondary/g, "work-secondary"],
];

/**
 * Terms that must NEVER appear in the bundled public text. If the canonical source
 * introduces one, the build fails loudly rather than silently shipping it — clean
 * the source or add a scrub above.
 */
const FORBIDDEN: ReadonlyArray<readonly [RegExp, string]> = [
  [/the private parent project/, "parent project name"],
  [/a-private-sibling/i, "sibling project a-private-sibling"],
  [/\bwork-secondary\b/i, "private 'work-secondary' track"],
  [/D:[\\/]/, "absolute Windows path"],
];

/** Apply the public-safety scrubs, then assert no forbidden private term survives. */
function sanitize(text: string, uri: string): string {
  let out = text;
  for (const [from, to] of SCRUBS) out = out.replace(from, to);
  for (const [re, label] of FORBIDDEN) {
    if (re.test(out)) {
      fail(
        `bundled text for ${uri} contains a private reference (${label}). ` +
          `Clean the canonical source or add a scrub in sync-guides before publishing.`,
      );
    }
  }
  return out;
}

const GENERATED_PATH = join(REPO_ROOT, "src", "generated", "guides.ts");

/** The canonical guides folder, or `null` if it is not present in this environment. */
function guidesRootOrNull(): string | null {
  const fromEnv = process.env.CONDUCTED_GUIDES_SRC;
  const guidesRoot = fromEnv
    ? resolve(fromEnv)
    : resolve(REPO_ROOT, "..", "..", "methodology-guides");
  return existsSync(guidesRoot) ? guidesRoot : null;
}

function main(): void {
  const guidesRoot = guidesRootOrNull();

  // Standalone build: no source folder, but the generated module is committed —
  // keep it (clean install of the package / clone of the public repo).
  if (guidesRoot === null) {
    if (existsSync(GENERATED_PATH)) {
      console.error(
        "[sync-guides] methodology-guides source not found; keeping the committed " +
          "src/generated/guides.ts. Set CONDUCTED_GUIDES_SRC to regenerate from source.",
      );
      return;
    }
    fail(
      "methodology-guides source not found, and no committed src/generated/guides.ts exists.\n" +
        "Set CONDUCTED_GUIDES_SRC to the methodology-guides folder, e.g.\n" +
        '  CONDUCTED_GUIDES_SRC="/path/to/methodology-guides" npm run sync-guides',
    );
  }

  const bundled = MANIFEST.map((entry) => {
    const baseDir = entry.source.base === "guides" ? guidesRoot : REPO_ROOT;
    const absPath = join(baseDir, entry.source.relPath);
    if (!existsSync(absPath)) {
      fail(
        `source file for ${entry.uri} not found at "${absPath}".\n` +
          `The canonical methodology folder may be incomplete or out of date.`,
      );
    }
    const raw = readFileSync(absPath, "utf8");
    if (raw.trim().length === 0) {
      fail(`source file for ${entry.uri} at "${absPath}" is empty.`);
    }
    return {
      uri: entry.uri,
      name: entry.name,
      title: entry.title,
      description: entry.description,
      mimeType: "text/markdown",
      text: sanitize(raw, entry.uri),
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

/**
 * Shared markdown section parser and "is this filled in?" content helpers.
 *
 * These are the heart of strict validation (DECISIONS.md D5). They distinguish
 * genuinely filled-in content from unmodified template placeholder text, using
 * only the placeholder conventions the bundled templates (`conducted://template/*`)
 * actually use:
 *
 *   1. Whole-line *italic guidance*            — `*One observation about ...*`
 *   2. Square-bracket fill-in slots            — `[Decision that must be resolved]`
 *   3. Empty bullets                           — `-`, `* `, `- [ ]`
 *   4. `XXX`-style tokens / date stubs         — `CD-XXX`, `GB-XX`, `YYYY-MM-DD`
 *   5. Bold-only structural sub-labels         — `**Functional:**`
 *
 * Pure functions only — no I/O of any kind.
 */

/** One parsed `##`-level section: its normalized title and raw body text. */
export interface Section {
  /** Heading text, decoration-stripped, collapsed-whitespace, UPPERCASED. */
  title: string;
  /** Raw lines between this heading and the next `#`/`##` heading. */
  body: string;
}

/**
 * Split artifact text into `##`-level (level-2) sections. Content before the
 * first `##` heading is preamble and is dropped. Deeper headings (`###`+) stay
 * inside their parent section's body; a `#` (level-1) heading also closes a
 * section. The map key is the normalized (uppercased) heading title.
 */
export function parseSections(content: string): Map<string, Section> {
  const sections = new Map<string, Section>();
  const lines = content.split(/\r?\n/);

  let currentTitle: string | null = null;
  let currentBody: string[] = [];

  const flush = (): void => {
    if (currentTitle !== null) {
      sections.set(currentTitle, { title: currentTitle, body: currentBody.join("\n") });
    }
  };

  for (const line of lines) {
    const h2 = /^##\s+(.*)$/.exec(line);
    const h1 = /^#\s+(.*)$/.exec(line);
    if (h2) {
      flush();
      currentTitle = normalizeHeading(h2[1] ?? "");
      currentBody = [];
    } else if (h1) {
      // Level-1 heading (the document title) closes any open section.
      flush();
      currentTitle = null;
      currentBody = [];
    } else if (currentTitle !== null) {
      currentBody.push(line);
    }
  }
  flush();

  return sections;
}

/** Normalize a heading for lookup: strip markdown, collapse spaces, uppercase. */
export function normalizeHeading(raw: string): string {
  return raw
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/**
 * Does this body contain at least one substantive (non-placeholder) line?
 * This is the strict "section is filled in" test.
 */
export function hasMeaningfulContent(body: string): boolean {
  return body.split(/\r?\n/).some(isSubstantiveLine);
}

/** Total character count of substantive content in a body (for thin-ness checks). */
export function meaningfulLength(body: string): number {
  return body
    .split(/\r?\n/)
    .filter(isSubstantiveLine)
    .reduce((sum, line) => sum + line.trim().length, 0);
}

/**
 * True iff a single line carries real, filled-in content rather than template
 * scaffolding. See the module header for the placeholder conventions handled.
 */
export function isSubstantiveLine(rawLine: string): boolean {
  const s = rawLine.trim();
  if (s === "") return false;

  // Structural / boilerplate whole-lines.
  if (/^([-*_])\1{2,}$/.test(s)) return false; // horizontal rule (---, ***, ___)
  if (s.startsWith(">")) return false; // blockquote (e.g. the Conventions note)
  if (/^<!--.*-->$/.test(s)) return false; // HTML comment
  if (/^\|?[\s:|-]*-[\s:|-]*\|?$/.test(s)) return false; // table separator row
  if (/^\*(?!\*).*[^*]\*$/.test(s)) return false; // whole-line italic guidance *...*
  if (/^_[^_].*_$/.test(s)) return false; // whole-line italic guidance _..._
  if (/^\*\*[^*]+\*\*:?$/.test(s)) return false; // bold-only sub-label **Functional:**

  // Strip leading list marker + optional checkbox, then inline decoration.
  let core = s
    .replace(/^[-*+]\s*\[[ xX]\]\s*/, "") // "- [ ] " / "- [x] "
    .replace(/^[-*+]\s+/, "") // "- "
    .replace(/`+/g, "")
    .replace(/\*\*/g, "")
    .replace(/\*/g, "")
    .replace(/(?<!\w)_(?!_)/g, ""); // stray italic underscores (not in_snake_case)

  // Resolve markdown links to their visible text so a real link counts as content.
  core = core.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");

  // An unfilled `[...]` slot still present means the line is template scaffolding
  // (e.g. "Gate 1: [Decision ...] — [Owner] gate."). This is the decisive test:
  // it separates filled gates/criteria from the verbatim template, which share
  // scaffolding words ("Gate", "gate") that survive plain text-stripping.
  if (/\[[^\]]*\]/.test(core)) return false;

  // No slot left — strip placeholder tokens and empty parens, then look for real
  // alphanumeric content.
  core = core
    .replace(/\(\s*\)/g, "") // emptied "([Owner])" -> "()" -> ""
    .replace(/\b[A-Za-z]*-?X{2,}[A-Za-z0-9-]*\b/g, "") // CD-XXX, GB-XX, XXX
    .replace(/\bYYYY-MM-DD\b/g, "")
    .replace(/\bHH:MM\b/g, "");

  return /[A-Za-z0-9]/.test(core);
}

/**
 * Count substantive top-level list items in a body. "Top-level" means no leading
 * indentation, so indented sub-bullets (e.g. a gate's `  - *Resolution:*` line)
 * are excluded. Used for GATE LIST's "≥1 gate" rule.
 */
export function countSubstantiveTopLevelBullets(body: string): number {
  let count = 0;
  for (const line of body.split(/\r?\n/)) {
    if (/^[-*+]\s/.test(line) && isSubstantiveLine(line)) count += 1;
  }
  return count;
}

/**
 * Count ticket rows in a markdown table that have a non-placeholder id in the
 * first (Ticket) column. Used for DECOMPOSITION's "≥1 ticket row" rule: the
 * unmodified template row (`| CD-XXX | | | None | |`) must not count.
 */
export function countFilledTicketRows(body: string): number {
  let count = 0;
  for (const line of body.split(/\r?\n/)) {
    const s = line.trim();
    if (!s.startsWith("|")) continue;
    if (/^\|?[\s:|-]*-[\s:|-]*\|?$/.test(s)) continue; // separator row
    const cells = s
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length === 0) continue;
    const ticket = cells[0] ?? "";
    const isHeader = /^ticket$/i.test(ticket);
    if (isHeader) continue;
    // First cell must hold a real, non-placeholder id.
    if (isSubstantiveLine(ticket)) count += 1;
  }
  return count;
}

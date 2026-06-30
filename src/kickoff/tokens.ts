/**
 * Token substitution + stray-token detection for the kickoff file plan.
 *
 * The bundled templates carry `{{TOKEN}}` placeholders (see the kickoff guide's
 * Step 5). The plan replaces every token it knows from the answers, then verifies
 * no `{{…}}` survives — the same check the guide's Step 6 performs with a grep.
 * Pure string functions; no I/O.
 */

/** Matches any `{{TOKEN}}` placeholder. */
const TOKEN_RE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/**
 * Replace every `{{TOKEN}}` in `text` using `values`. A token with no entry in
 * `values` is left in place (so {@link findStrayTokens} can flag it).
 */
export function substituteTokens(text: string, values: Record<string, string>): string {
  return text.replace(TOKEN_RE, (whole, id: string) =>
    Object.prototype.hasOwnProperty.call(values, id) ? values[id]! : whole,
  );
}

/** Return the distinct `{{TOKEN}}` names still present in `text` (order-preserving). */
export function findStrayTokens(text: string): string[] {
  const seen = new Set<string>();
  for (const match of text.matchAll(TOKEN_RE)) {
    const id = match[1];
    if (id !== undefined) seen.add(id);
  }
  return [...seen];
}

/**
 * Remove the self-deleting "Kickoff note" blockquote from the agent-conventions
 * skeleton. The blockquote (which itself says "Delete this blockquote once the
 * document is real") carries a literal `{{TOKEN}}` example that must not survive
 * as a stray token. Removes the contiguous run of `>` lines starting at the note,
 * plus one trailing blank line.
 */
export function stripKickoffNote(text: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^>\s*\*\*Kickoff note:?\*\*/i.test(l));
  if (start === -1) return text;
  let end = start;
  while (end < lines.length && /^>/.test(lines[end] ?? "")) end += 1;
  // Swallow one trailing blank line so the heading spacing stays clean.
  if (end < lines.length && (lines[end] ?? "").trim() === "") end += 1;
  lines.splice(start, end - start);
  return lines.join("\n");
}

/**
 * Remove the §6 "adopt, edit, or remove this section" caveat blockquote from the
 * agent-conventions skeleton. Used only when the commit/branch conventions were
 * actually decided by the human (so the caveat would be untrue). When they are
 * left as adopted defaults the caveat is kept — it correctly marks them as such.
 */
export function stripConventionCaveat(text: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^>\s*\*Adopt, edit, or remove/i.test(l));
  if (start === -1) return text;
  let end = start;
  while (end < lines.length && /^>/.test(lines[end] ?? "")) end += 1;
  if (end < lines.length && (lines[end] ?? "").trim() === "") end += 1;
  lines.splice(start, end - start);
  return lines.join("\n");
}

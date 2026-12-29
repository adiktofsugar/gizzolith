/** Cleans up typed tags, so that one tag can't end up with several spellings. */
export function normalizeTags(typed: string[]): string[] {
  const names = typed.map((name) => name.trim().replace(/^#+/, "").trim().replace(/\s+/g, " ").toLowerCase());
  const filled = names.filter(Boolean);
  return [...new Set(filled)];
}

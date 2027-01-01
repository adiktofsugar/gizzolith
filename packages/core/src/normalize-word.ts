/** For matching words whatever their case or accents. */
export function normalizeWord(word: string): string {
  const withoutAccents = word.normalize("NFD").replace(/\p{Diacritic}/gu, "");
  return withoutAccents.toLowerCase();
}

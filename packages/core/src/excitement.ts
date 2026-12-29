/** From most to least exciting. */
export const EXCITEMENTS = ["high", "mediocre", "low"] as const;

export type Excitement = (typeof EXCITEMENTS)[number];

/** Null when it can't go higher. A post without a label starts from the middle. */
export function raiseExcitement(current: Excitement | null): Excitement | null {
  const position = EXCITEMENTS.indexOf(current ?? "mediocre");
  return EXCITEMENTS[position - 1] ?? null;
}

/** Null when it can't go lower. A post without a label starts from the middle. */
export function lowerExcitement(current: Excitement | null): Excitement | null {
  const position = EXCITEMENTS.indexOf(current ?? "mediocre");
  return EXCITEMENTS[position + 1] ?? null;
}

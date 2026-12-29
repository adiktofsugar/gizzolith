/** From highest to lowest. */
export const PRIORITIES = ["high", "mediocre", "low"] as const;

export type Priority = (typeof PRIORITIES)[number];

/** Null when it can't go higher. A post without a priority starts from the middle. */
export function raisePriority(current: Priority | null): Priority | null {
  const position = PRIORITIES.indexOf(current ?? "mediocre");
  return PRIORITIES[position - 1] ?? null;
}

/** Null when it can't go lower. A post without a priority starts from the middle. */
export function lowerPriority(current: Priority | null): Priority | null {
  const position = PRIORITIES.indexOf(current ?? "mediocre");
  return PRIORITIES[position + 1] ?? null;
}

/** From most to least exciting. */
export const EXCITEMENTS = ["high", "mediocre", "low"] as const;

export type Excitement = (typeof EXCITEMENTS)[number];

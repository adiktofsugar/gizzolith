const DAY_MS = 24 * 60 * 60 * 1000;

export type DateRange =
  | { kind: "last"; days: number }
  /** Dates such as "2026-12-31", in local time. Both days are included. */
  | { kind: "dates"; from: string; to: string }
  | { kind: "all" };

/** In milliseconds. A missing end is open. */
export interface TimeSpan {
  since?: number;
  /** Not included. */
  before?: number;
}

export const LAST_WEEK: DateRange = { kind: "last", days: 7 };

function startOfDay(date: string): Date {
  // Without a time, it would be read as UTC.
  return new Date(`${date}T00:00`);
}

export function findTimeSpan(range: DateRange, now: number): TimeSpan {
  if (range.kind === "all") return {};
  if (range.kind === "last") return { since: now - range.days * DAY_MS };
  const since = startOfDay(range.from).getTime();
  const dayAfter = startOfDay(range.to);
  // Adding 24 hours instead would be wrong when the clocks change.
  dayAfter.setDate(dayAfter.getDate() + 1);
  return { since, before: dayAfter.getTime() };
}

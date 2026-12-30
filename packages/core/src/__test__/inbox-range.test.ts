import { expect, it } from "vitest";
import { rangeToFilter } from "../inbox-range.ts";

it("covers whole local days, from the start of the first to the end of the last", () => {
  const filter = rangeToFilter({ kind: "dates", from: "2026-11-30", to: "2026-12-31" }, 0);
  expect(filter).toEqual({ since: new Date(2026, 10, 30).getTime(), before: new Date(2027, 0, 1).getTime() });
});

import { expect, it } from "vitest";
import { lowerPriority, raisePriority } from "../priority.ts";

it("moves one step at a time, stopping at either end", () => {
  expect(raisePriority("low")).toBe("mediocre");
  expect(raisePriority("mediocre")).toBe("high");
  expect(raisePriority("high")).toBeNull();
  expect(lowerPriority("high")).toBe("mediocre");
  expect(lowerPriority("mediocre")).toBe("low");
  expect(lowerPriority("low")).toBeNull();
});

it("moves a post without a priority from the middle", () => {
  expect(raisePriority(null)).toBe("high");
  expect(lowerPriority(null)).toBe("low");
});

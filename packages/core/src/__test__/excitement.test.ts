import { expect, it } from "vitest";
import { lowerExcitement, raiseExcitement } from "../excitement.ts";

it("moves one step at a time, stopping at either end", () => {
  expect(raiseExcitement("low")).toBe("mediocre");
  expect(raiseExcitement("mediocre")).toBe("high");
  expect(raiseExcitement("high")).toBeNull();
  expect(lowerExcitement("high")).toBe("mediocre");
  expect(lowerExcitement("mediocre")).toBe("low");
  expect(lowerExcitement("low")).toBeNull();
});

it("moves a post without a label from the middle", () => {
  expect(raiseExcitement(null)).toBe("high");
  expect(lowerExcitement(null)).toBe("low");
});

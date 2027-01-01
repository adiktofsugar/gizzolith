import { expect, it } from "vitest";
import { trimPostOpening } from "../post-opening.ts";

it("leaves out a title that the text repeats", () => {
  expect(trimPostOpening("Leaf  Season\n\nIt begins.", "Leaf season", 100)).toBe("It begins.");
  expect(trimPostOpening("Rainy days are here.", "Rain", 100)).toBe("Rainy days are here.");
});

it("ends with a whole word when it's too long", () => {
  expect(trimPostOpening("Leaves gather in the yard", "Title", 15)).toBe("Leaves gather...");
});

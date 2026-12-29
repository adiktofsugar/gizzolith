import { expect, it } from "vitest";
import { normalizeTags } from "../tags.ts";

it("gives each tag one spelling, dropping repeats and blanks", () => {
  expect(normalizeTags([" #Rust ", "rust", "Type   Theory", "#", " "])).toEqual(["rust", "type theory"]);
});

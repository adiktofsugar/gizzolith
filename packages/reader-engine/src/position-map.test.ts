import { expect, test } from "vitest";
import { PositionMap } from "./position-map.ts";

// A block 200 by 100 pixels on the reflowed page, taken from 100 by 50 points at (50, 300) on the original.
const BLOCK = [10, 20, 200, 100, 50, 300, 100, 50];
const WORD = [10, 200, 40, 20, 50, 400, 20, 10];
const positions = new PositionMap(new Float32Array([...BLOCK, ...WORD]));

test("keeps the place within a block that moved as one piece", () => {
  expect(positions.toOriginal({ x: 60, y: 95 })).toEqual({ x: 75, y: 337.5 });
  expect(positions.toReflowed({ x: 75, y: 337.5 })).toEqual({ x: 60, y: 95 });
});

test("uses the nearest piece for a point outside all of them", () => {
  expect(positions.toOriginal({ x: 60, y: 190 })).toEqual({ x: 70, y: 400 });
});

test("finds nothing on a page with no pieces", () => {
  const empty = new PositionMap(new Float32Array());
  expect(empty.toOriginal({ x: 1, y: 1 })).toBeUndefined();
  expect(empty.toReflowed({ x: 1, y: 1 })).toBeUndefined();
});

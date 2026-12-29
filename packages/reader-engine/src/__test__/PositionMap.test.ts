import { expect, test } from "vitest";
import { PositionMap } from "../PositionMap.ts";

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

test("splits a box between the lines its words moved to", () => {
  // Two words side by side on the original. The second moved to the start of the next line.
  const words = [[300, 0, 40, 20, 100, 50, 20, 10], [0, 30, 20, 20, 125, 50, 10, 10]];
  const lineBelow = [0, 60, 40, 20, 100, 59, 20, 10];
  const moved = new PositionMap(new Float32Array([...words.flat(), ...lineBelow]));
  expect(moved.boxToReflowed({ x: 100, y: 50, width: 35, height: 10 })).toEqual([
    { x: 300, y: 0, width: 40, height: 20 },
    { x: 0, y: 30, width: 20, height: 20 },
  ]);
});

test("keeps a box whole when its words stay on one line", () => {
  const words = [[0, 0, 40, 20, 100, 50, 20, 10], [50, 0, 20, 20, 125, 50, 10, 10]];
  const together = new PositionMap(new Float32Array(words.flat()));
  expect(together.boxToReflowed({ x: 100, y: 50, width: 35, height: 10 })).toEqual([
    { x: 0, y: 0, width: 70, height: 20 },
  ]);
});

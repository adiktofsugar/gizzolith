import { expect, it } from "vitest";
import { type ColumnCount, layOutFrontPage, type StoryArea } from "../front-page-layout.ts";
import { PRIORITIES, type Priority } from "../priority.ts";

const MAX_STORIES = 8;

/** Every list of priorities up to that length. */
function* listMixes(maxLength: number): Generator<Priority[]> {
  let mixes: Priority[][] = [[]];
  for (let length = 1; length <= maxLength; length += 1) {
    mixes = mixes.flatMap((mix) => PRIORITIES.map((priority) => [...mix, priority]));
    yield* mixes;
  }
}

/** How many stories cover each cell. */
function countCovers(areas: StoryArea[], columnCount: number): number[] {
  const rowCount = Math.max(...areas.map(({ row, rows }) => row + rows - 1));
  const covers = Array.from({ length: rowCount * columnCount }, () => 0);
  for (const { column, row, columns, rows } of areas) {
    for (let y = row - 1; y < row - 1 + rows; y += 1) {
      for (let x = column - 1; x < column - 1 + columns; x += 1) covers[y * columnCount + x]! += 1;
    }
  }
  return covers;
}

it.each<ColumnCount>([2, 4])("leaves no gaps or overlaps in %i columns, whatever the priorities", (columnCount) => {
  const broken: string[] = [];
  for (const mix of listMixes(MAX_STORIES)) {
    const covers = countCovers(layOutFrontPage(mix, columnCount), columnCount);
    if (covers.some((count) => count !== 1)) broken.push(mix.join(" "));
  }
  expect(broken).toEqual([]);
});

it("gives a high priority story at the end the whole width", () => {
  const [, , last] = layOutFrontPage(["high", "high", "high"], 4);
  expect(last).toEqual({ column: 1, row: 3, columns: 4, rows: 2 });
});

it("makes a low priority story taller when nothing else fits below it", () => {
  const [first, , beside] = layOutFrontPage(["low", "high", "low", "low", "high"], 4);
  expect(first).toEqual({ column: 1, row: 1, columns: 1, rows: 1 });
  expect(beside).toEqual({ column: 4, row: 1, columns: 1, rows: 2 });
});

it("moves a small story up to fill a gap before growing anything", () => {
  const areas = layOutFrontPage(["low", "high", "low", "mediocre", "mediocre", "low", "low"], 4);
  expect(areas[5]).toEqual({ column: 1, row: 2, columns: 1, rows: 1 });
  expect(areas[6]).toEqual({ column: 4, row: 2, columns: 1, rows: 1 });
});

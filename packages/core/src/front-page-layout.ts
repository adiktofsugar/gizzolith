import { PRIORITIES, type Priority } from "./priority.ts";

interface Span {
  columns: number;
  rows: number;
}

/** Counted from 1, as CSS does. */
export interface StoryArea extends Span {
  column: number;
  row: number;
}

export type ColumnCount = 2 | 4;

/** How much space each priority starts with. */
const SPANS: Record<ColumnCount, Record<Priority, Span>> = {
  2: { high: { columns: 2, rows: 1 }, mediocre: { columns: 2, rows: 1 }, low: { columns: 1, rows: 1 } },
  4: { high: { columns: 2, rows: 2 }, mediocre: { columns: 2, rows: 1 }, low: { columns: 1, rows: 1 } },
};

class StoryGrid {
  private readonly rows: boolean[][] = [];
  private firstOpenRow = 1;

  constructor(private readonly columnCount: number) {}

  /** Takes the first gap that's large enough, so a small story can end up above an earlier one. */
  place(span: Span): StoryArea {
    const lastColumn = this.columnCount - span.columns + 1;
    for (let row = this.firstOpenRow; ; row += 1) {
      for (let column = 1; column <= lastColumn; column += 1) {
        const area = { column, row, ...span };
        if (!this.isFree(area)) continue;
        this.fill(area);
        return area;
      }
    }
  }

  /** Extends a story into the empty cells beside it, as long as they're empty along its whole side. */
  widen(area: StoryArea): StoryArea {
    let { column, columns } = area;
    const { row, rows } = area;
    while (this.take({ column: column + columns, row, columns: 1, rows })) columns += 1;
    while (this.take({ column: column - 1, row, columns: 1, rows })) {
      column -= 1;
      columns += 1;
    }
    return { column, row, columns, rows };
  }

  /** Does the same for the empty cells below and above. */
  heighten(area: StoryArea): StoryArea {
    let { row, rows } = area;
    const { column, columns } = area;
    while (this.take({ column, row: row + rows, columns, rows: 1 })) rows += 1;
    while (this.take({ column, row: row - 1, columns, rows: 1 })) {
      row -= 1;
      rows += 1;
    }
    return { column, row, columns, rows };
  }

  private take(area: StoryArea): boolean {
    const isInColumns = area.column >= 1 && area.column + area.columns - 1 <= this.columnCount;
    const isInRows = area.row >= 1 && area.row + area.rows - 1 <= this.rows.length;
    if (!isInColumns || !isInRows || !this.isFree(area)) return false;
    this.fill(area);
    return true;
  }

  private isFree({ column, row, columns, rows }: StoryArea): boolean {
    const coveredRows = this.rows.slice(row - 1, row - 1 + rows);
    return coveredRows.every((cells) => !cells.slice(column - 1, column - 1 + columns).includes(true));
  }

  private fill({ column, row, columns, rows }: StoryArea): void {
    for (let index = row - 1; index < row - 1 + rows; index += 1) {
      this.rows[index] ??= Array.from({ length: this.columnCount }, () => false);
      this.rows[index]!.fill(true, column - 1, column - 1 + columns);
    }
    while (this.rows[this.firstOpenRow - 1]?.every(Boolean)) this.firstOpenRow += 1;
  }
}

/**
 * Decides where each story goes on the front page. They keep their order as far as possible, and grow to fill the gaps
 * that are left, starting with the highest priority.
 */
export function layOutFrontPage(priorities: Priority[], columnCount: ColumnCount): StoryArea[] {
  const grid = new StoryGrid(columnCount);
  const areas = priorities.map((priority) => grid.place(SPANS[columnCount][priority]));
  const indexes = [...priorities.keys()];
  const highestFirst = indexes.sort((a, b) => PRIORITIES.indexOf(priorities[a]!) - PRIORITIES.indexOf(priorities[b]!));
  // All of them widen first. Otherwise a story could take the space beside the one below it.
  for (const index of highestFirst) areas[index] = grid.widen(areas[index]!);
  for (const index of highestFirst) areas[index] = grid.heighten(areas[index]!);
  return areas;
}

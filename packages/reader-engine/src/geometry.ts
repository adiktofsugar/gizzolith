export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The smallest box that holds all of `boxes`, which can't be empty. */
export function boxAround(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export function squaredDistanceToBox(box: Box, point: Point): number {
  const distanceX = Math.max(box.x - point.x, 0, point.x - (box.x + box.width));
  const distanceY = Math.max(box.y - point.y, 0, point.y - (box.y + box.height));
  return distanceX ** 2 + distanceY ** 2;
}

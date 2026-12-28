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

export function squaredDistanceToBox(box: Box, point: Point): number {
  const distanceX = Math.max(box.x - point.x, 0, point.x - (box.x + box.width));
  const distanceY = Math.max(box.y - point.y, 0, point.y - (box.y + box.height));
  return distanceX ** 2 + distanceY ** 2;
}

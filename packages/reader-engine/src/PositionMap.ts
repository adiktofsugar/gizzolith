import { type Box, boxAround, centerOf, type Point, squaredDistanceToBox } from "./geometry.ts";

/** Something reflow moved as one unit: usually a word, but sometimes a figure or several whole lines. */
export interface Piece {
  /** In pixels of the reflowed image. */
  reflowed: Box;
  /** In PDF points from the page's top left. */
  original: Box;
}

const NUMBERS_PER_PIECE = 8;

function readPieces(numbers: Float32Array): Piece[] {
  const pieces: Piece[] = [];
  for (let start = 0; start < numbers.length; start += NUMBERS_PER_PIECE) {
    const readBox = (offset: number): Box => ({
      x: numbers[start + offset]!,
      y: numbers[start + offset + 1]!,
      width: numbers[start + offset + 2]!,
      height: numbers[start + offset + 3]!,
    });
    pieces.push({ reflowed: readBox(0), original: readBox(4) });
  }
  return pieces;
}

function translate(point: Point, from: Box, to: Box): Point {
  const fractionX = from.width > 0 ? (point.x - from.x) / from.width : 0.5;
  const fractionY = from.height > 0 ? (point.y - from.y) / from.height : 0.5;
  const clampedX = Math.min(Math.max(fractionX, 0), 1);
  const clampedY = Math.min(Math.max(fractionY, 0), 1);
  return { x: to.x + clampedX * to.width, y: to.y + clampedY * to.height };
}

/** Converts between places on a reflowed page and the same places on the original. */
export class PositionMap {
  readonly pieces: readonly Piece[];

  constructor(numbers: Float32Array) {
    this.pieces = readPieces(numbers);
  }

  /** Taps rarely land exactly on ink, so the nearest piece is used. */
  pieceAt(side: keyof Piece, point: Point): Piece | undefined {
    let nearest: Piece | undefined;
    let nearestDistance = Infinity;
    for (const piece of this.pieces) {
      const distance = squaredDistanceToBox(piece[side], point);
      if (distance < nearestDistance) {
        nearest = piece;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  toOriginal(point: Point): Point | undefined {
    const piece = this.pieceAt("reflowed", point);
    return piece && translate(point, piece.reflowed, piece.original);
  }

  boxToReflowed(box: Box): Box | undefined {
    const piece = this.pieceAt("original", centerOf(box));
    if (!piece) return undefined;
    const topLeft = translate({ x: box.x, y: box.y }, piece.original, piece.reflowed);
    const bottomRight = translate({ x: box.x + box.width, y: box.y + box.height }, piece.original, piece.reflowed);
    return boxAround([
      { ...topLeft, width: 0, height: 0 },
      { ...bottomRight, width: 0, height: 0 },
    ]);
  }

  toReflowed(point: Point): Point | undefined {
    const piece = this.pieceAt("original", point);
    return piece && translate(point, piece.original, piece.reflowed);
  }
}

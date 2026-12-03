import type { Bounds, PieceDefinition, Point, GameDefinition } from '@puzzle/puzzle-core';
import { FP_SCALE, reverseSegment } from '@puzzle/puzzle-core';

export const intersects = (a: Bounds, b: Bounds) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
export function polygonContains(vertices: readonly Point[], point: Point): boolean {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[i];
    const b = vertices[j];
    if (!a || !b) return false;
    const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
    if (
      Math.abs(cross) < 1e-7 &&
      point.x >= Math.min(a.x, b.x) &&
      point.x <= Math.max(a.x, b.x) &&
      point.y >= Math.min(a.y, b.y) &&
      point.y <= Math.max(a.y, b.y)
    )
      return true;
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
export class PieceHitGeometry {
  readonly #polygons: Map<number, readonly Point[]>;
  readonly #paths = new Map<number, Path2D>();
  readonly #context: CanvasRenderingContext2D | null;
  constructor(definition: GameDefinition) {
    this.#context =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    const edges = new Map(definition.sharedEdges.map((edge) => [edge.id, edge]));
    this.#polygons = new Map(
      definition.pieces.map((piece) => {
        const vertices: Point[] = [];
        const path = this.#context && typeof Path2D !== 'undefined' ? new Path2D() : undefined;
        for (const [index, reference] of piece.boundary.entries()) {
          const edge = edges.get(reference.edgeId);
          if (!edge) throw new Error('缺少共享边');
          const start = reference.reversed ? edge.end : edge.start;
          const end = reference.reversed ? edge.start : edge.end;
          if (!index) path?.moveTo(start.x, start.y);
          vertices.push(start);
          if (edge.kind === 'line') path?.lineTo(end.x, end.y);
          else
            for (const segment of reference.reversed
              ? [...edge.segments].reverse().map(reverseSegment)
              : edge.segments) {
              path?.bezierCurveTo(
                segment.control1.x,
                segment.control1.y,
                segment.control2.x,
                segment.control2.y,
                segment.end.x,
                segment.end.y,
              );
              // Node-only test fallback. Browsers use the exact Canvas cubic path above.
              for (let i = 1; i <= 32; i++) {
                const t = i / 32,
                  u = 1 - t;
                vertices.push({
                  x:
                    u ** 3 * segment.start.x +
                    3 * u * u * t * segment.control1.x +
                    3 * u * t * t * segment.control2.x +
                    t ** 3 * segment.end.x,
                  y:
                    u ** 3 * segment.start.y +
                    3 * u * u * t * segment.control1.y +
                    3 * u * t * t * segment.control2.y +
                    t ** 3 * segment.end.y,
                });
              }
            }
        }
        path?.closePath();
        if (path) this.#paths.set(piece.id, path);
        return [piece.id, vertices];
      }),
    );
  }
  contains(pieceId: number, point: Point): boolean {
    const path = this.#paths.get(pieceId);
    if (path && this.#context) return this.#context.isPointInPath(path, point.x, point.y);
    return polygonContains(this.#polygons.get(pieceId) ?? [], point);
  }
}
export function pieceBounds(piece: PieceDefinition, offset: Point): Bounds {
  return {
    minX: piece.origin.x + piece.localBounds.minX + offset.x,
    minY: piece.origin.y + piece.localBounds.minY + offset.y,
    maxX: piece.origin.x + piece.localBounds.maxX + offset.x,
    maxY: piece.origin.y + piece.localBounds.maxY + offset.y,
  };
}
export class SpatialIndex {
  readonly #cells = new Map<string, Set<number>>();
  readonly #owned = new Map<number, readonly string[]>();
  constructor(readonly cellSize = 256 * FP_SCALE) {}
  #keys(bounds: Bounds): string[] {
    const keys: string[] = [];
    for (
      let y = Math.floor(bounds.minY / this.cellSize);
      y <= Math.floor(bounds.maxY / this.cellSize);
      y += 1
    )
      for (
        let x = Math.floor(bounds.minX / this.cellSize);
        x <= Math.floor(bounds.maxX / this.cellSize);
        x += 1
      )
        keys.push(`${x}:${y}`);
    return keys;
  }
  set(id: number, bounds: Bounds): void {
    this.remove(id);
    const keys = this.#keys(bounds);
    this.#owned.set(id, keys);
    for (const key of keys) {
      let cell = this.#cells.get(key);
      if (!cell) {
        cell = new Set();
        this.#cells.set(key, cell);
      }
      cell.add(id);
    }
  }
  remove(id: number): void {
    for (const key of this.#owned.get(id) ?? []) {
      const cell = this.#cells.get(key);
      cell?.delete(id);
      if (cell?.size === 0) this.#cells.delete(key);
    }
    this.#owned.delete(id);
  }
  point(point: Point): readonly number[] {
    return [
      ...(this.#cells.get(
        `${Math.floor(point.x / this.cellSize)}:${Math.floor(point.y / this.cellSize)}`,
      ) ?? []),
    ];
  }
  clear(): void {
    this.#cells.clear();
    this.#owned.clear();
  }
}

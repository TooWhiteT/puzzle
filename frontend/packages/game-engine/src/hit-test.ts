import type { Bounds, PieceDefinition, Point, PuzzleDefinition } from '@puzzle/puzzle-core';
import { FP_SCALE } from '@puzzle/puzzle-core';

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
  constructor(definition: PuzzleDefinition) {
    const edges = new Map(definition.sharedEdges.map((edge) => [edge.id, edge]));
    this.#polygons = new Map(
      definition.pieces.map((piece) => [
        piece.id,
        piece.boundary.map((reference) => {
          const edge = edges.get(reference.edgeId);
          if (!edge) throw new Error('缺少共享边');
          return reference.reversed ? edge.end : edge.start;
        }),
      ]),
    );
  }
  contains(pieceId: number, point: Point): boolean {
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

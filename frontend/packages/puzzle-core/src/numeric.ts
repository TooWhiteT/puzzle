import { ensure, integer, LOGICAL_LONG_SIDE } from './model.js';

export function roundRatio(numerator: bigint, denominator: bigint): bigint {
  ensure(denominator > 0n, 'Denominator must be positive');
  const magnitude = numerator < 0n ? -numerator : numerator;
  const rounded = (2n * magnitude + denominator) / (2n * denominator);
  return numerator < 0n ? -rounded : rounded;
}
export function normalizeDimensions(
  width: number,
  height: number,
): { readonly width: number; readonly height: number } {
  integer(width, 1, Number.MAX_SAFE_INTEGER, 'image width');
  integer(height, 1, Number.MAX_SAFE_INTEGER, 'image height');
  const longest = BigInt(Math.max(width, height));
  const w = Number(roundRatio(BigInt(width) * BigInt(LOGICAL_LONG_SIDE), longest));
  const h = Number(roundRatio(BigInt(height) * BigInt(LOGICAL_LONG_SIDE), longest));
  ensure(w > 0 && h > 0, 'Image aspect ratio exceeds coordinate precision');
  return { width: w, height: h };
}
export interface Grid {
  readonly rows: number;
  readonly columns: number;
  readonly actualPieceCount: number;
}
interface Candidate extends Grid {
  readonly delta: number;
  readonly shapeNum: bigint;
  readonly shapeDen: bigint;
  readonly costNum: bigint;
  readonly costDen: bigint;
}
function compare(a: Candidate, b: Candidate): number {
  const cost = a.costNum * b.costDen - b.costNum * a.costDen;
  if (cost !== 0n) return cost < 0n ? -1 : 1;
  if (a.delta !== b.delta) return a.delta - b.delta;
  const shape = a.shapeNum * b.shapeDen - b.shapeNum * a.shapeDen;
  if (shape !== 0n) return shape < 0n ? -1 : 1;
  return a.rows - b.rows || a.columns - b.columns;
}
/** Enumerates all legal grids. Quantity deviation and cell aspect never reject a full tiling. */
export function selectGrid(width: number, height: number, target: number): Grid {
  integer(width, 1, LOGICAL_LONG_SIDE, 'logical width');
  integer(height, 1, LOGICAL_LONG_SIDE, 'logical height');
  integer(target, 4, 1000, 'targetPieceCount');
  let best: Candidate | undefined;
  for (let rows = 1; rows <= Math.min(1000, height); rows += 1) {
    for (let columns = 1; columns <= Math.min(Math.floor(1000 / rows), width); columns += 1) {
      const count = rows * columns;
      if (count < 4) continue;
      const a = BigInt(width) * BigInt(rows);
      const b = BigInt(height) * BigInt(columns);
      const shapeNum = a > b ? a - b : b - a;
      const shapeDen = a + b;
      const delta = Math.abs(count - target);
      const candidate: Candidate = {
        rows,
        columns,
        actualPieceCount: count,
        delta,
        shapeNum,
        shapeDen,
        costNum: BigInt(delta) * shapeDen + BigInt(target) * shapeNum,
        costDen: BigInt(target) * shapeDen,
      };
      if (!best || compare(candidate, best) < 0) best = candidate;
    }
  }
  ensure(best, 'No positive-area grid exists');
  return { rows: best.rows, columns: best.columns, actualPieceCount: best.actualPieceCount };
}
export function gridLines(length: number, count: number): readonly number[] {
  integer(length, 1, LOGICAL_LONG_SIDE, 'length');
  integer(count, 1, Math.min(length, 1000), 'division count');
  return Array.from({ length: count + 1 }, (_, i) =>
    Number(roundRatio(BigInt(i) * BigInt(length), BigInt(count))),
  );
}

import { canonicalize } from '../canonical.js';
import { createConfig } from '../config.js';
import { buildGridGeometry, generateSquare } from '../geometry.js';
import { ensure, integer } from '../model.js';
import type { Point } from '../model.js';
import { gridLines, normalizeDimensions, roundRatio, selectGrid } from '../numeric.js';
import { assertSeed, Xoshiro128 } from '../random.js';
import { addR, cmpR, divR, mulR, rat, roundR, subR } from './rational.js';
import type { Rational } from './rational.js';
import {
  definitionData,
  pieceFromBoundary,
  polygonPieces,
  readGameDefinition,
  sealDefinition,
  validateDefinitionV2,
} from './shape.js';
import type { CubicSegment, Cut, DefinitionV2, GameDefinition, ShapeEdge } from './types.js';

const at = <T>(a: readonly T[], i: number): T => {
  const v = a[i];
  ensure(v !== undefined, 'Missing generator element');
  return v;
};
const round = (n: number, d: number) => Number(roundRatio(BigInt(n), BigInt(d)));
export const CLASSIC_PROFILE = Object.freeze([
  [
    [0, 0],
    [0, 0],
    [300, 0],
    [300, 0],
  ],
  [
    [300, 0],
    [380, 0],
    [420, -40],
    [400, -90],
  ],
  [
    [400, -90],
    [380, -140],
    [420, -240],
    [500, -240],
  ],
  [
    [500, -240],
    [580, -240],
    [620, -140],
    [600, -90],
  ],
  [
    [600, -90],
    [580, -40],
    [620, 0],
    [700, 0],
  ],
  [
    [700, 0],
    [700, 0],
    [1000, 0],
    [1000, 0],
  ],
] as const);
function classic(width: number, height: number, target: number, seed: string): DefinitionV2 {
  const grid = selectGrid(width, height, target),
    base = buildGridGeometry(width, height, grid.rows, grid.columns),
    rng = new Xoshiro128(seed);
  const byId = new Map(base.pieces.map((p) => [p.id, p]));
  const edges: ShapeEdge[] = base.sharedEdges.map((edge) => {
    if (edge.pieceB === null) return edge;
    const a = byId.get(edge.pieceA),
      b = byId.get(edge.pieceB);
    ensure(a && b, 'Missing neighboring cells');
    const depth = round(
      Math.min(a.localBounds.maxX, a.localBounds.maxY, b.localBounds.maxX, b.localBounds.maxY) * 18,
      100,
    );
    ensure(depth > 0, 'Image too thin for classic curves', 'INVALID_DEFINITION');
    const direction = rng.nextInt(2) === 0 ? -1 : 1;
    const dx = edge.end.x - edge.start.x,
      dy = edge.end.y - edge.start.y;
    const point = (p: readonly [number, number]): Point => ({
      x: edge.start.x + round(dx * p[0], 1000) + (dy ? round(-p[1] * depth * direction, 240) : 0),
      y: edge.start.y + round(dy * p[0], 1000) + (dx ? round(p[1] * depth * direction, 240) : 0),
    });
    const segments: CubicSegment[] = CLASSIC_PROFILE.map((p) => ({
      start: point(p[0]),
      control1: point(p[1]),
      control2: point(p[2]),
      end: point(p[3]),
    }));
    return { ...edge, kind: 'cubic', segments };
  });
  const pieces = base.pieces.map((p) => pieceFromBoundary(p.id, p.origin, p.boundary, edges));
  const result = sealDefinition({
    protocolVersion: 2,
    hashVersion: 'jcs-sha256-v2',
    generatorVersion: 'classic-grid-v1',
    logicalWidth: width,
    logicalHeight: height,
    targetPieceCount: target,
    ...grid,
    pieces,
    sharedEdges: edges,
    generation: { cutSeed: seed, perturbationBps: 0, templateIds: [] },
  });
  validateDefinitionV2(result);
  return result;
}
type Tile = readonly (readonly (readonly [number, number])[])[];
export const TEMPLATES: Readonly<Record<number, Tile>> = {
  4: [
    [
      [0, 0],
      [4, 0],
      [2, 2],
    ],
    [
      [4, 0],
      [4, 4],
      [2, 2],
    ],
    [
      [4, 4],
      [0, 4],
      [2, 2],
    ],
    [
      [0, 4],
      [0, 0],
      [2, 2],
    ],
  ],
  6: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 2],
    ],
    [
      [0, 2],
      [1, 1],
      [1, 4],
      [0, 4],
    ],
    [
      [1, 0],
      [3, 0],
      [3, 4],
    ],
    [
      [1, 0],
      [3, 4],
      [1, 4],
    ],
    [
      [3, 0],
      [4, 0],
      [4, 2],
      [3, 2],
    ],
    [
      [3, 2],
      [4, 2],
      [4, 4],
      [3, 4],
    ],
  ],
  7: [
    [
      [0, 0],
      [4, 0],
      [2, 2],
    ],
    [
      [0, 0],
      [2, 2],
      [0, 4],
    ],
    [
      [4, 4],
      [2, 4],
      [4, 2],
    ],
    [
      [4, 0],
      [4, 2],
      [3, 1],
    ],
    [
      [2, 2],
      [3, 1],
      [4, 2],
      [3, 3],
    ],
    [
      [2, 2],
      [3, 3],
      [1, 3],
    ],
    [
      [0, 4],
      [1, 3],
      [3, 3],
      [2, 4],
    ],
  ],
};
export function shuffled<T>(values: readonly T[], rng: Xoshiro128): T[] {
  const a = [...values];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1),
      v = at(a, i);
    a[i] = at(a, j);
    a[j] = v;
  }
  return a;
}
interface TileGrid {
  rows: number;
  columns: number;
  counts: readonly [number, number, number];
  actual: number;
  num: bigint;
  den: bigint;
  shapeNum: bigint;
  shapeDen: bigint;
}
/** Full tilings only. Quantity and aspect use exact rational costs, never a rejection threshold. */
function tileGrid(width: number, height: number, target: number): TileGrid {
  const bestCounts = new Map<
    number,
    {
      counts: readonly [number, number, number];
      actual: number;
      delta: number;
      types: number;
      spread: number;
    }
  >();
  for (let m = 1; m <= 250; m++)
    for (let a = 0; a <= m; a++)
      for (let b = 0; b <= m - a; b++) {
        const c = m - a - b,
          n = 4 * a + 6 * b + 7 * c;
        if (n > 1000) continue;
        const candidate = {
          counts: [a, b, c] as const,
          actual: n,
          delta: Math.abs(n - target),
          types: Number(a > 0) + Number(b > 0) + Number(c > 0),
          spread: Math.max(a, b, c) - Math.min(a, b, c),
        };
        const prior = bestCounts.get(m);
        if (
          !prior ||
          candidate.delta < prior.delta ||
          (candidate.delta === prior.delta &&
            (candidate.types > prior.types ||
              (candidate.types === prior.types &&
                (candidate.spread < prior.spread ||
                  (candidate.spread === prior.spread &&
                    (a < prior.counts[0] || (a === prior.counts[0] && b < prior.counts[1])))))))
        )
          bestCounts.set(m, candidate);
      }
  let best: TileGrid | undefined;
  for (let rows = 1; rows <= 250; rows++)
    for (let columns = 1; columns <= Math.floor(250 / rows); columns++) {
      if (rows > height || columns > width) continue;
      const counts = bestCounts.get(rows * columns);
      if (!counts) continue;
      const a = BigInt(width) * BigInt(rows),
        b = BigInt(height) * BigInt(columns),
        shapeNum = a > b ? a - b : b - a,
        shapeDen = a + b;
      const c: TileGrid = {
        rows,
        columns,
        counts: counts.counts,
        actual: counts.actual,
        num: BigInt(counts.delta) * shapeDen + BigInt(target) * shapeNum,
        den: BigInt(target) * shapeDen,
        shapeNum,
        shapeDen,
      };
      const cost = best ? c.num * best.den - best.num * c.den : 0n;
      if (
        !best ||
        cost < 0n ||
        (cost === 0n &&
          (Math.abs(c.actual - target) < Math.abs(best.actual - target) ||
            (Math.abs(c.actual - target) === Math.abs(best.actual - target) &&
              (c.shapeNum * best.shapeDen < best.shapeNum * c.shapeDen ||
                (c.shapeNum * best.shapeDen === best.shapeNum * c.shapeDen &&
                  (rows < best.rows || (rows === best.rows && columns < best.columns)))))))
      )
        best = c;
    }
  ensure(best, 'No legal template tiling');
  return best;
}
export function previewPieceCountV3(
  cut: Cut,
  width: number,
  height: number,
  target: number,
): number {
  const d = normalizeDimensions(width, height);
  return cut === 'geometric-template'
    ? tileGrid(d.width, d.height, target).actual
    : selectGrid(d.width, d.height, target).actualPieceCount;
}
function template(width: number, height: number, target: number, seed: string): DefinitionV2 {
  const grid = tileGrid(width, height, target),
    rng = new Xoshiro128(seed);
  const ids = shuffled(
    grid.counts.flatMap((count, index) =>
      Array.from({ length: count }, () => at([4, 6, 7], index)),
    ),
    rng,
  );
  const xs = gridLines(width, grid.columns),
    ys = gridLines(height, grid.rows),
    polygons: Point[][] = [];
  for (const [index, id] of ids.entries()) {
    const row = Math.floor(index / grid.columns),
      column = index % grid.columns,
      x = at(xs, column),
      y = at(ys, row),
      w = at(xs, column + 1) - x,
      h = at(ys, row + 1) - y;
    const mx = rng.nextInt(2) === 1,
      my = rng.nextInt(2) === 1,
      tiles = TEMPLATES[id];
    ensure(tiles, 'Unknown template');
    for (const polygon of tiles)
      polygons.push(
        polygon.map(([u, v]) => ({
          x: 4 * x + (mx ? 4 - u : u) * w,
          y: 4 * y + (my ? 4 - v : v) * h,
        })),
      );
  }
  const geometry = polygonPieces(polygons, 4);
  const result = sealDefinition({
    protocolVersion: 2,
    hashVersion: 'jcs-sha256-v2',
    generatorVersion: 'template-tiling-v1',
    logicalWidth: width,
    logicalHeight: height,
    targetPieceCount: target,
    actualPieceCount: geometry.pieces.length,
    rows: grid.rows,
    columns: grid.columns,
    ...geometry,
    generation: { cutSeed: seed, perturbationBps: 0, templateIds: ids },
  });
  validateDefinitionV2(result);
  return result;
}
interface RPoint {
  x: Rational;
  y: Rational;
}
const rp = (x: number, y: number): RPoint => ({ x: rat(BigInt(x)), y: rat(BigInt(y)) });
const equalRPoint = (a: RPoint, b: RPoint) => cmpR(a.x, b.x) === 0n && cmpR(a.y, b.y) === 0n;
function clipped(polygon: readonly RPoint[], a: bigint, b: bigint, c: bigint): readonly RPoint[] {
  // Predicates need only an exact sign, not gcd normalization for every site/vertex.
  const values = polygon.map((p) => ({
    n: a * p.x.n * p.y.d + b * p.y.n * p.x.d - c * p.x.d * p.y.d,
    d: p.x.d * p.y.d,
  }));
  if (values.every((v) => v.n <= 0n)) return polygon;
  const result: RPoint[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const p = at(polygon, i),
      q = at(polygon, (i + 1) % polygon.length),
      dp = at(values, i),
      dq = at(values, (i + 1) % values.length),
      pin = dp.n <= 0n,
      qin = dq.n <= 0n;
    if (pin) result.push(p);
    if (pin !== qin) {
      const t = divR(dp, subR(dp, dq));
      result.push({ x: addR(p.x, mulR(t, subR(q.x, p.x))), y: addR(p.y, mulR(t, subR(q.y, p.y))) });
    }
  }
  return result.filter(
    (p, i) => !equalRPoint(p, at(result, (i + result.length - 1) % result.length)),
  );
}
function voronoi(width: number, height: number, target: number, seed: string): DefinitionV2 {
  const grid = selectGrid(width, height, target),
    xs = gridLines(width, grid.columns),
    ys = gridLines(height, grid.rows),
    rng = new Xoshiro128(seed);
  const jitter = Array.from({ length: grid.actualPieceCount }, () => ({
    x: rng.nextInt(20001) - 10000,
    y: rng.nextInt(20001) - 10000,
  }));
  let lastError: unknown;
  for (const perturbationBps of [2500, 1250, 0]) {
    const sites = jitter.map((j, index) => {
      const r = Math.floor(index / grid.columns),
        c = index % grid.columns,
        x = at(xs, c),
        y = at(ys, r),
        w = at(xs, c + 1) - x,
        h = at(ys, r + 1) - y;
      return {
        x: round(2 * x + w, 2) + round(w * j.x * perturbationBps, 100000000),
        y: round(2 * y + h, 2) + round(h * j.y * perturbationBps, 100000000),
      };
    });
    try {
      ensure(
        new Set(sites.map((p) => `${p.x},${p.y}`)).size === sites.length,
        'Duplicate quantized seed',
      );
      const polygons = sites.map((p, index) => {
        let polygon: readonly RPoint[] = [rp(0, 0), rp(width, 0), rp(width, height), rp(0, height)];
        let box = { minX: 0, minY: 0, maxX: width, maxY: height };
        const constraints = sites
          .map((q, id) => ({ q, id, distance: (q.x - p.x) ** 2 + (q.y - p.y) ** 2 }))
          .filter((q) => q.id !== index)
          .sort((a, b) => a.distance - b.distance || a.id - b.id);
        for (const { q } of constraints) {
          const a = 2 * (q.x - p.x),
            b = 2 * (q.y - p.y),
            c = q.x * q.x + q.y * q.y - p.x * p.x - p.y * p.y;
          // All terms are integers below 2^43. The enclosing integer box can only
          // skip a constraint if EVERY point in the rational polygon satisfies it.
          if (a * (a >= 0 ? box.maxX : box.minX) + b * (b >= 0 ? box.maxY : box.minY) <= c)
            continue;
          const next = clipped(polygon, BigInt(a), BigInt(b), BigInt(c));
          if (next !== polygon) {
            polygon = next;
            const floor = (v: Rational) => Number(v.n / v.d),
              ceil = (v: Rational) => Number((v.n + v.d - 1n) / v.d);
            box = {
              minX: Math.min(...polygon.map((v) => floor(v.x))),
              minY: Math.min(...polygon.map((v) => floor(v.y))),
              maxX: Math.max(...polygon.map((v) => ceil(v.x))),
              maxY: Math.max(...polygon.map((v) => ceil(v.y))),
            };
          }
          ensure(polygon.length >= 3, 'Empty Voronoi cell');
        }
        return polygon.map((p) => ({ x: roundR(p.x), y: roundR(p.y) }));
      });
      const geometry = polygonPieces(polygons);
      const result = sealDefinition({
        protocolVersion: 2,
        hashVersion: 'jcs-sha256-v2',
        generatorVersion: 'voronoi-halfplane-v1',
        logicalWidth: width,
        logicalHeight: height,
        targetPieceCount: target,
        ...grid,
        ...geometry,
        generation: { cutSeed: seed, perturbationBps, templateIds: [] },
      });
      validateDefinitionV2(result);
      return result;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to create a complete convex partition');
}
export function generateDefinitionV3(
  cut: Cut,
  imageWidth: number,
  imageHeight: number,
  target: number,
  cutSeed: string,
): GameDefinition {
  integer(target, 4, 1000, 'target');
  assertSeed(cutSeed);
  const { width, height } = normalizeDimensions(imageWidth, imageHeight);
  if (cut === 'square')
    return generateSquare(
      createConfig({
        imageId: 'geometry',
        imageVersion: '1',
        targetPieceCount: target,
        snapDistanceFp: 0,
        cutSeed,
        scatterSeed: cutSeed,
      }),
      imageWidth,
      imageHeight,
    );
  if (cut === 'classic') return classic(width, height, target, cutSeed);
  if (cut === 'geometric-template') return template(width, height, target, cutSeed);
  ensure(cut === 'voronoi', 'Unknown cut strategy');
  return voronoi(width, height, target, cutSeed);
}
export function readDefinitionV3(input: unknown): GameDefinition {
  const d = readGameDefinition(input);
  if (d.protocolVersion === 2) {
    ensure(
      d.generatorVersion === 'classic-grid-v1' || d.sharedEdges.every((e) => e.kind === 'line'),
      'Curves require the classic profile',
    );
    if (d.generatorVersion === 'classic-grid-v1')
      ensure(
        canonicalize(definitionData(d)) ===
          canonicalize(
            definitionData(
              classic(d.logicalWidth, d.logicalHeight, d.targetPieceCount, d.generation.cutSeed),
            ),
          ),
        'Noncanonical classic curve profile',
        'INVALID_DEFINITION',
      );
  }
  return d;
}

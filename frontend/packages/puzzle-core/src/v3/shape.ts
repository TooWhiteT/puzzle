import { canonicalize, cloneDto, parseCoreJson } from '../canonical.js';
import { assertBounds, assertPoint, deepFreeze, ensure, integer, record } from '../model.js';
import type { Bounds, EdgeRef, PieceDefinition, Point } from '../model.js';
import { readDefinition } from '../geometry.js';
import { assertSeed } from '../random.js';
import { addR, decodeR, encodeR, rat } from './rational.js';
import type { Rational } from './rational.js';
import { versionHash } from './hash.js';
import type { CubicSegment, DefinitionV2, GameDefinition, ShapeEdge } from './types.js';

export const pointOrder = (a: Point, b: Point) => a.x - b.x || a.y - b.y;
export const equalPoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export const onSegment = (a: Point, b: Point, p: Point) =>
  cross(a, b, p) === 0 &&
  p.x >= Math.min(a.x, b.x) &&
  p.x <= Math.max(a.x, b.x) &&
  p.y >= Math.min(a.y, b.y) &&
  p.y <= Math.max(a.y, b.y);
export function reverseSegment(s: CubicSegment): CubicSegment {
  return { start: s.end, control1: s.control2, control2: s.control1, end: s.start };
}
export function edgePoints(edge: ShapeEdge): readonly Point[] {
  return edge.kind === 'line'
    ? [edge.start, edge.end]
    : edge.segments.flatMap((s) => [s.start, s.control1, s.control2, s.end]);
}
export function edgeArea2(edge: ShapeEdge): Rational {
  if (edge.kind === 'line')
    return rat(
      BigInt(edge.start.x) * BigInt(edge.end.y) - BigInt(edge.start.y) * BigInt(edge.end.x),
    );
  let result = rat(0n);
  for (const s of edge.segments) {
    const coefficients = (axis: 'x' | 'y') => {
      const a = BigInt(s.start[axis]),
        b = BigInt(s.control1[axis]),
        c = BigInt(s.control2[axis]),
        d = BigInt(s.end[axis]);
      return [a, 3n * (b - a), 3n * (c - 2n * b + a), d - 3n * c + 3n * b - a];
    };
    const x = coefficients('x'),
      y = coefficients('y');
    let n = 0n;
    for (let i = 0; i <= 3; i++)
      for (let j = 1; j <= 3; j++)
        n +=
          ((x[i] ?? 0n) * BigInt(j) * (y[j] ?? 0n) - (y[i] ?? 0n) * BigInt(j) * (x[j] ?? 0n)) *
          (60n / BigInt(i + j));
    result = addR(result, rat(n, 60n));
  }
  return result;
}
export function pieceFromBoundary(
  id: number,
  origin: Point,
  boundary: readonly EdgeRef[],
  edges: readonly ShapeEdge[],
): PieceDefinition {
  const edgeMap = new Map(edges.map((e) => [e.id, e]));
  let area = rat(0n);
  const points: Point[] = [];
  const neighbors = new Set<number>();
  let border = false;
  for (const ref of boundary) {
    const e = edgeMap.get(ref.edgeId);
    ensure(e, 'Missing shape edge');
    const a = edgeArea2(e);
    area = addR(area, ref.reversed ? rat(-a.n, a.d) : a);
    points.push(...edgePoints(e));
    if (e.pieceB === null) border = true;
    else neighbors.add(e.pieceA === id ? e.pieceB : e.pieceA);
  }
  return {
    id,
    origin,
    localBounds: {
      minX: Math.min(...points.map((p) => p.x)) - origin.x,
      minY: Math.min(...points.map((p) => p.y)) - origin.y,
      maxX: Math.max(...points.map((p) => p.x)) - origin.x,
      maxY: Math.max(...points.map((p) => p.y)) - origin.y,
    },
    area2: encodeR(area),
    boundary,
    neighborIds: [...neighbors].sort((a, b) => a - b),
    isBorderPiece: border,
  };
}
export type DefinitionDataV2 = Omit<DefinitionV2, 'definitionHash'>;
export function definitionData(d: DefinitionV2): DefinitionDataV2 {
  const { definitionHash: _hash, ...data } = d;
  void _hash;
  return {
    ...data,
    pieces: [...data.pieces].sort((a, b) => a.id - b.id),
    sharedEdges: [...data.sharedEdges].sort((a, b) => a.id - b.id),
  };
}
export function sealDefinition(data: DefinitionDataV2): DefinitionV2 {
  return deepFreeze({ ...data, definitionHash: versionHash('definition', data, 2) });
}

/** Polygon boundaries are noded BEFORE common fixed-point quantization (template divisor4). */
export function polygonPieces(
  polygons: readonly (readonly Point[])[],
  divisor = 1,
): { pieces: readonly PieceDefinition[]; sharedEdges: readonly ShapeEdge[] } {
  const unique = new Map<string, Point>();
  for (const polygon of polygons) for (const p of polygon) unique.set(`${p.x},${p.y}`, p);
  const vertices = [...unique.values()].sort(pointOrder);
  const quant = (p: Point): Point => ({ x: roundDiv(p.x, divisor), y: roundDiv(p.y, divisor) });
  const expanded = polygons.map((polygon) => {
    let p = [...polygon];
    const signed = p.reduce((s, a, i) => {
      const b = p[(i + 1) % p.length];
      ensure(b, 'Missing polygon vertex');
      return s + a.x * b.y - a.y * b.x;
    }, 0);
    if (signed < 0) p = p.reverse();
    const path: Point[] = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length];
      ensure(a && b, 'Missing polygon vertex');
      const along = vertices
        .filter((v) => onSegment(a, b, v) && !equalPoint(v, b))
        .sort((x, y) =>
          Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)
            ? (x.x - y.x) * Math.sign(b.x - a.x)
            : (x.y - y.y) * Math.sign(b.y - a.y),
        );
      for (const v of along) {
        const q = quant(v);
        if (!path.length || !equalPoint(path[path.length - 1] ?? q, q)) path.push(q);
      }
    }
    if (
      path.length > 1 &&
      equalPoint(path[0] ?? { x: 0, y: 0 }, path[path.length - 1] ?? { x: 1, y: 1 })
    )
      path.pop();
    ensure(path.length >= 3, 'Quantized polygon collapsed', 'INVALID_DEFINITION');
    let first = 0;
    for (let i = 1; i < path.length; i++)
      if (pointOrder(path[i] ?? { x: 0, y: 0 }, path[first] ?? { x: 0, y: 0 }) < 0) first = i;
    return [...path.slice(first), ...path.slice(0, first)];
  });
  const pending = new Map<string, { start: Point; end: Point; owners: number[] }>();
  for (const [index, path] of expanded.entries())
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[(i + 1) % path.length];
      ensure(a && b && !equalPoint(a, b), 'Collapsed edge');
      const [start, end] = pointOrder(a, b) < 0 ? [a, b] : [b, a];
      ensure(start && end, 'Missing endpoints');
      const key = `${start.x},${start.y}:${end.x},${end.y}`;
      const edge = pending.get(key) ?? { start, end, owners: [] };
      edge.owners.push(index + 1);
      pending.set(key, edge);
    }
  const sorted = [...pending.values()].sort(
    (a, b) => pointOrder(a.start, b.start) || pointOrder(a.end, b.end),
  );
  const byKey = new Map<string, number>();
  const sharedEdges: ShapeEdge[] = sorted.map((e, index) => {
    ensure(e.owners.length <= 2 && new Set(e.owners).size === e.owners.length, 'Nonmanifold edge');
    byKey.set(`${e.start.x},${e.start.y}:${e.end.x},${e.end.y}`, index + 1);
    return {
      id: index + 1,
      kind: 'line',
      start: e.start,
      end: e.end,
      pieceA: e.owners[0] ?? 0,
      pieceB: e.owners[1] ?? null,
    };
  });
  const pieces = expanded.map((path, index) => {
    const boundary = path.map((a, i) => {
      const b = path[(i + 1) % path.length];
      ensure(b, 'Missing endpoint');
      const reversed = pointOrder(a, b) > 0;
      const start = reversed ? b : a,
        end = reversed ? a : b;
      const id = byKey.get(`${start.x},${start.y}:${end.x},${end.y}`);
      ensure(id, 'Missing edge ID');
      return { edgeId: id, reversed };
    });
    return pieceFromBoundary(
      index + 1,
      { x: Math.min(...path.map((p) => p.x)), y: Math.min(...path.map((p) => p.y)) },
      boundary,
      sharedEdges,
    );
  });
  return { pieces, sharedEdges };
}
function roundDiv(n: number, d: number): number {
  const a = BigInt(n),
    b = BigInt(d);
  return Number((a < 0n ? -1n : 1n) * ((2n * (a < 0n ? -a : a) + b) / (2n * b)));
}
function invalidIntersection(a: ShapeEdge, b: ShapeEdge): boolean {
  const p = a.start,
    q = a.end,
    r = b.start,
    s = b.end;
  if (
    Math.max(p.x, q.x) < Math.min(r.x, s.x) ||
    Math.max(r.x, s.x) < Math.min(p.x, q.x) ||
    Math.max(p.y, q.y) < Math.min(r.y, s.y) ||
    Math.max(r.y, s.y) < Math.min(p.y, q.y)
  )
    return false;
  const o1 = cross(p, q, r),
    o2 = cross(p, q, s),
    o3 = cross(r, s, p),
    o4 = cross(r, s, q);
  if (o1 === 0 && o2 === 0) {
    const axis = Math.abs(q.x - p.x) >= Math.abs(q.y - p.y) ? 'x' : 'y';
    return (
      Math.min(Math.max(p[axis], q[axis]), Math.max(r[axis], s[axis])) >
      Math.max(Math.min(p[axis], q[axis]), Math.min(r[axis], s[axis]))
    );
  }
  if ([p, q].some((x) => equalPoint(x, r) || equalPoint(x, s))) return false;
  return (
    (Math.sign(o1) !== Math.sign(o2) && Math.sign(o3) !== Math.sign(o4)) ||
    onSegment(p, q, r) ||
    onSegment(p, q, s) ||
    onSegment(r, s, p) ||
    onSegment(r, s, q)
  );
}
/** Geometry validity is checked independently of the claimed digest. Curve profile is checked separately. */
export function validateDefinitionV2(d: DefinitionV2): void {
  integer(d.actualPieceCount, 4, 1000, 'actual count');
  ensure(d.pieces.length === d.actualPieceCount, 'Piece count mismatch', 'INVALID_DEFINITION');
  const edges = new Map(d.sharedEdges.map((e) => [e.id, e]));
  ensure(edges.size === d.sharedEdges.length, 'Duplicate edges');
  const uses = new Map<number, { piece: number; reversed: boolean }[]>();
  let area = rat(0n);
  const pieces = new Map(d.pieces.map((p) => [p.id, p]));
  ensure(pieces.size === d.pieces.length, 'Duplicate piece IDs');
  for (let id = 1; id <= d.actualPieceCount; id++) {
    const p = pieces.get(id);
    ensure(p, 'Missing piece');
    ensure(p.boundary.length >= 3 && p.boundary.length <= 4096, 'Invalid boundary count');
    let end: Point | undefined, first: Point | undefined;
    for (const ref of p.boundary) {
      const e = edges.get(ref.edgeId);
      ensure(e, 'Unknown edge');
      const start = ref.reversed ? e.end : e.start,
        next = ref.reversed ? e.start : e.end;
      if (!first) first = start;
      if (end) ensure(equalPoint(end, start), 'Open piece boundary', 'INVALID_DEFINITION');
      end = next;
      const list = uses.get(e.id) ?? [];
      list.push({ piece: id, reversed: ref.reversed });
      uses.set(e.id, list);
    }
    ensure(first && end && equalPoint(first, end), 'Unclosed polygon');
    const expected = pieceFromBoundary(id, p.origin, p.boundary, d.sharedEdges);
    ensure(
      canonicalize(expected) === canonicalize(p),
      'Area/bounds/adjacency mismatch',
      'INVALID_DEFINITION',
    );
    const a = decodeR(p.area2);
    ensure(a.n > 0n, 'Nonpositive area');
    area = addR(area, a);
    if (d.generatorVersion === 'voronoi-halfplane-v1') {
      const path = p.boundary.map((r) => {
        const e = edges.get(r.edgeId);
        ensure(e, 'Missing edge');
        return r.reversed ? e.end : e.start;
      });
      for (let i = 0; i < path.length; i++) {
        const a = path[i],
          b = path[(i + 1) % path.length],
          c = path[(i + 2) % path.length];
        ensure(a && b && c && cross(a, b, c) >= 0, 'Nonconvex Voronoi polygon');
      }
    }
  }
  ensure(
    area.n === 2n * BigInt(d.logicalWidth) * BigInt(d.logicalHeight) * area.d,
    'Incomplete image area',
    'INVALID_DEFINITION',
  );
  const sides: number[][][] = [[], [], [], []];
  for (const e of d.sharedEdges) {
    ensure(!equalPoint(e.start, e.end), 'Zero edge');
    for (const p of edgePoints(e))
      ensure(
        p.x >= 0 && p.y >= 0 && p.x <= d.logicalWidth && p.y <= d.logicalHeight,
        'Edge outside original image',
      );
    const refs = uses.get(e.id) ?? [];
    if (e.pieceB !== null) {
      ensure(
        refs.length === 2 &&
          refs[0]?.reversed !== refs[1]?.reversed &&
          refs.some((r) => r.piece === e.pieceA) &&
          refs.some((r) => r.piece === e.pieceB),
        'Shared edge ownership mismatch',
      );
    } else {
      ensure(
        e.kind === 'line' && refs.length === 1 && refs[0]?.piece === e.pieceA,
        'Invalid outer edge',
      );
      const side =
        e.start.y === 0 && e.end.y === 0
          ? 0
          : e.start.x === d.logicalWidth && e.end.x === d.logicalWidth
            ? 1
            : e.start.y === d.logicalHeight && e.end.y === d.logicalHeight
              ? 2
              : e.start.x === 0 && e.end.x === 0
                ? 3
                : -1;
      ensure(side >= 0, 'Nonrectangular outer boundary');
      const axis = side % 2 === 0 ? 'x' : 'y';
      sides[side]?.push([
        Math.min(e.start[axis], e.end[axis]),
        Math.max(e.start[axis], e.end[axis]),
      ]);
    }
  }
  for (let side = 0; side < 4; side++) {
    let end = 0;
    for (const interval of (sides[side] ?? []).sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0))) {
      ensure(interval[0] === end, 'Gap/overlap on outer boundary');
      end = interval[1] ?? 0;
    }
    ensure(end === (side % 2 === 0 ? d.logicalWidth : d.logicalHeight), 'Missing outer boundary');
  }
  const visited = new Set([1]),
    queue = [1];
  for (let i = 0; i < queue.length; i++)
    for (const n of pieces.get(queue[i] ?? 0)?.neighborIds ?? [])
      if (!visited.has(n)) {
        visited.add(n);
        queue.push(n);
      }
  ensure(visited.size === d.actualPieceCount, 'Disconnected partition');
  const lines = d.sharedEdges.filter((e) => e.kind === 'line');
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i],
        b = lines[j];
      ensure(
        a && b && !invalidIntersection(a, b),
        'Intersecting polygon edges',
        'INVALID_DEFINITION',
      );
    }
}
export function readGameDefinition(input: unknown): GameDefinition {
  const v = (typeof input === 'string' ? parseCoreJson(input) : cloneDto(input)) as Record<
    string,
    unknown
  >;
  if (v.protocolVersion === 1) return readDefinition(v);
  record(
    v,
    [
      'protocolVersion',
      'generatorVersion',
      'hashVersion',
      'logicalWidth',
      'logicalHeight',
      'targetPieceCount',
      'actualPieceCount',
      'rows',
      'columns',
      'pieces',
      'sharedEdges',
      'generation',
      'definitionHash',
    ],
    'definition v2',
  );
  ensure(
    v.protocolVersion === 2 &&
      v.hashVersion === 'jcs-sha256-v2' &&
      ['classic-grid-v1', 'template-tiling-v1', 'voronoi-halfplane-v1'].includes(
        String(v.generatorVersion),
      ),
    'Unsupported definition v2',
  );
  integer(v.logicalWidth, 1, 1048576, 'logical width');
  integer(v.logicalHeight, 1, 1048576, 'logical height');
  ensure(
    Math.max(Number(v.logicalWidth), Number(v.logicalHeight)) === 1048576,
    'Unnormalized definition',
  );
  integer(v.targetPieceCount, 4, 1000, 'target');
  integer(v.actualPieceCount, 4, 1000, 'actual');
  integer(v.rows, 1, 1000, 'rows');
  integer(v.columns, 1, 1000, 'columns');
  ensure(Array.isArray(v.pieces) && v.pieces.length === v.actualPieceCount, 'Invalid pieces');
  ensure(Array.isArray(v.sharedEdges) && v.sharedEdges.length <= 8000, 'Invalid edges');
  record(v.generation, ['cutSeed', 'perturbationBps', 'templateIds'], 'generation');
  assertSeed(v.generation.cutSeed);
  ensure([0, 1250, 2500].includes(Number(v.generation.perturbationBps)), 'Invalid perturbation');
  ensure(
    Array.isArray(v.generation.templateIds) &&
      v.generation.templateIds.length <= 250 &&
      v.generation.templateIds.every((x) => x === 4 || x === 6 || x === 7),
    'Invalid template IDs',
  );
  for (const p of v.pieces) {
    record(
      p,
      ['id', 'origin', 'localBounds', 'area2', 'boundary', 'neighborIds', 'isBorderPiece'],
      'piece v2',
    );
    integer(p.id, 1, 1000, 'piece id');
    assertPoint(p.origin);
    assertBounds(p.localBounds);
    ensure(typeof p.area2 === 'string', 'Invalid area');
    decodeR(p.area2);
    ensure(Array.isArray(p.boundary) && Array.isArray(p.neighborIds), 'Invalid piece lists');
    for (const r of p.boundary) {
      record(r, ['edgeId', 'reversed'], 'edge ref');
      integer(r.edgeId, 1, 8000, 'edge ref ID');
      ensure(typeof r.reversed === 'boolean', 'Invalid reversed');
    }
    ensure(
      p.neighborIds.every((n) => Number.isInteger(n) && n >= 1 && n <= 1000) &&
        typeof p.isBorderPiece === 'boolean',
      'Invalid piece metadata',
    );
  }
  for (const e of v.sharedEdges) {
    ensure(typeof e === 'object' && e !== null, 'Invalid edge');
    const edge = e as Record<string, unknown>;
    record(
      edge,
      edge.kind === 'cubic'
        ? ['id', 'pieceA', 'pieceB', 'kind', 'start', 'end', 'segments']
        : ['id', 'pieceA', 'pieceB', 'kind', 'start', 'end'],
      'shape edge',
    );
    integer(edge.id, 1, 8000, 'edge id');
    integer(edge.pieceA, 1, 1000, 'piece A');
    if (edge.pieceB !== null) integer(edge.pieceB, 1, 1000, 'piece B');
    assertPoint(edge.start);
    assertPoint(edge.end);
    ensure(edge.kind === 'line' || edge.kind === 'cubic', 'Unsupported edge kind');
    if (edge.kind === 'cubic') {
      ensure(Array.isArray(edge.segments) && edge.segments.length === 6, 'Invalid cubic profile');
      let last = edge.start;
      for (const s of edge.segments) {
        record(s, ['start', 'control1', 'control2', 'end'], 'cubic segment');
        for (const k of ['start', 'control1', 'control2', 'end'] as const) assertPoint(s[k]);
        assertPoint(s.start);
        assertPoint(s.end);
        ensure(equalPoint(last, s.start), 'Open cubic edge');
        last = s.end;
      }
      ensure(equalPoint(last, edge.end), 'Cubic endpoint mismatch');
    }
  }
  const d = v as unknown as DefinitionV2;
  validateDefinitionV2(d);
  ensure(
    typeof d.definitionHash === 'string' &&
      versionHash('definition', definitionData(d), 2) === d.definitionHash,
    'Definition hash mismatch',
  );
  return deepFreeze({ ...definitionData(d), definitionHash: d.definitionHash });
}
export function shapeBounds(piece: PieceDefinition): Bounds {
  return {
    minX: piece.origin.x + piece.localBounds.minX,
    minY: piece.origin.y + piece.localBounds.minY,
    maxX: piece.origin.x + piece.localBounds.maxX,
    maxY: piece.origin.y + piece.localBounds.maxY,
  };
}

import { assertConfig } from './config.js';
import { canonicalize, cloneDto, domainHash } from './canonical.js';
import {
  assertBounds,
  assertPoint,
  deepFreeze,
  ensure,
  integer,
  LOGICAL_LONG_SIDE,
  record,
  VERSIONS,
} from './model.js';
import type {
  Bounds,
  EdgeRef,
  PieceDefinition,
  Point,
  PuzzleConfig,
  PuzzleDefinition,
  SharedEdge,
} from './model.js';
import { gridLines, normalizeDimensions, selectGrid } from './numeric.js';

export type DefinitionData = Omit<PuzzleDefinition, 'definitionHash'>;
export function definitionPayload(definition: DefinitionData): DefinitionData {
  return {
    protocolVersion: definition.protocolVersion,
    generatorVersion: definition.generatorVersion,
    hashVersion: definition.hashVersion,
    logicalWidth: definition.logicalWidth,
    logicalHeight: definition.logicalHeight,
    targetPieceCount: definition.targetPieceCount,
    actualPieceCount: definition.actualPieceCount,
    rows: definition.rows,
    columns: definition.columns,
    pieces: [...definition.pieces]
      .sort((a, b) => a.id - b.id)
      .map((piece) => ({ ...piece, neighborIds: [...piece.neighborIds].sort((a, b) => a - b) })),
    sharedEdges: [...definition.sharedEdges].sort((a, b) => a.id - b.id),
  };
}
function item<T>(values: readonly T[], index: number): T {
  const value = values[index];
  ensure(value !== undefined, 'Missing geometry item', 'INVALID_DEFINITION');
  return value;
}
/** Constructs a Cartesian partition, sharing each physical edge exactly once. */
export function buildGridGeometry(
  width: number,
  height: number,
  rows: number,
  columns: number,
): {
  readonly pieces: readonly PieceDefinition[];
  readonly sharedEdges: readonly SharedEdge[];
} {
  const xs = gridLines(width, columns);
  const ys = gridLines(height, rows);
  const pieceId = (row: number, column: number) => row * columns + column + 1;
  const horizontal = (row: number, column: number) => row * columns + column + 1;
  const vertical = (row: number, column: number) =>
    (rows + 1) * columns + row * (columns + 1) + column + 1;
  const edges: SharedEdge[] = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      edges.push({
        id: horizontal(row, column),
        kind: 'line',
        pieceA: pieceId(row === 0 ? 0 : row - 1, column),
        pieceB: row > 0 && row < rows ? pieceId(row, column) : null,
        start: { x: item(xs, column), y: item(ys, row) },
        end: { x: item(xs, column + 1), y: item(ys, row) },
      });
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      edges.push({
        id: vertical(row, column),
        kind: 'line',
        pieceA: pieceId(row, column === 0 ? 0 : column - 1),
        pieceB: column > 0 && column < columns ? pieceId(row, column) : null,
        start: { x: item(xs, column), y: item(ys, row) },
        end: { x: item(xs, column), y: item(ys, row + 1) },
      });
    }
  }
  const pieces: PieceDefinition[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = item(xs, column);
      const y = item(ys, row);
      const w = item(xs, column + 1) - x;
      const h = item(ys, row + 1) - y;
      const neighbors: number[] = [];
      if (row > 0) neighbors.push(pieceId(row - 1, column));
      if (column > 0) neighbors.push(pieceId(row, column - 1));
      if (column + 1 < columns) neighbors.push(pieceId(row, column + 1));
      if (row + 1 < rows) neighbors.push(pieceId(row + 1, column));
      pieces.push({
        id: pieceId(row, column),
        origin: { x, y },
        localBounds: { minX: 0, minY: 0, maxX: w, maxY: h },
        area2: (2n * BigInt(w) * BigInt(h)).toString(),
        boundary: [
          { edgeId: horizontal(row, column), reversed: false },
          { edgeId: vertical(row, column + 1), reversed: false },
          { edgeId: horizontal(row + 1, column), reversed: true },
          { edgeId: vertical(row, column), reversed: true },
        ],
        neighborIds: neighbors.sort((a, b) => a - b),
        isBorderPiece: row === 0 || column === 0 || row + 1 === rows || column + 1 === columns,
      });
    }
  }
  return { pieces, sharedEdges: edges };
}
export function generateSquare(
  config: PuzzleConfig,
  imageWidth: number,
  imageHeight: number,
): PuzzleDefinition {
  assertConfig(config);
  const { width, height } = normalizeDimensions(imageWidth, imageHeight);
  const grid = selectGrid(width, height, config.targetPieceCount);
  const data: DefinitionData = {
    protocolVersion: 1,
    generatorVersion: VERSIONS.generatorVersion,
    hashVersion: VERSIONS.hashVersion,
    logicalWidth: width,
    logicalHeight: height,
    targetPieceCount: config.targetPieceCount,
    ...grid,
    ...buildGridGeometry(width, height, grid.rows, grid.columns),
  };
  return deepFreeze({ ...data, definitionHash: domainHash('definition', definitionPayload(data)) });
}
function assertEdgeRef(value: unknown): asserts value is EdgeRef {
  record(value, ['edgeId', 'reversed'], 'edge reference');
  integer(value.edgeId, 1, 4000, 'edge ID');
  ensure(typeof value.reversed === 'boolean', 'Invalid reversed flag');
}
function assertPiece(value: unknown): asserts value is PieceDefinition {
  record(
    value,
    ['id', 'origin', 'localBounds', 'area2', 'boundary', 'neighborIds', 'isBorderPiece'],
    'piece',
  );
  integer(value.id, 1, 1000, 'piece ID');
  assertPoint(value.origin);
  assertBounds(value.localBounds);
  ensure(typeof value.area2 === 'string' && /^[1-9][0-9]*$/.test(value.area2), 'Invalid area');
  ensure(Array.isArray(value.boundary) && value.boundary.length === 4, 'Invalid square boundary');
  value.boundary.forEach(assertEdgeRef);
  ensure(Array.isArray(value.neighborIds) && value.neighborIds.length <= 4, 'Invalid neighbors');
  value.neighborIds.forEach((id) => integer(id, 1, 1000, 'neighbor ID'));
  ensure(typeof value.isBorderPiece === 'boolean', 'Invalid border flag');
}
function assertEdge(value: unknown): asserts value is SharedEdge {
  record(value, ['id', 'pieceA', 'pieceB', 'kind', 'start', 'end'], 'edge');
  integer(value.id, 1, 4000, 'edge ID');
  integer(value.pieceA, 1, 1000, 'piece A');
  if (value.pieceB !== null) integer(value.pieceB, 1, 1000, 'piece B');
  ensure(value.kind === 'line', 'M1 supports line edges only', 'UNSUPPORTED_MODE');
  assertPoint(value.start);
  assertPoint(value.end);
}
export function readDefinition(input: unknown): PuzzleDefinition {
  const value = cloneDto(input);
  record(
    value,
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
      'definitionHash',
    ],
    'definition',
  );
  ensure(
    value.protocolVersion === 1 &&
      value.generatorVersion === VERSIONS.generatorVersion &&
      value.hashVersion === VERSIONS.hashVersion,
    'Unsupported definition version',
    'UNSUPPORTED_VERSION',
  );
  integer(value.logicalWidth, 1, LOGICAL_LONG_SIDE, 'logical width');
  integer(value.logicalHeight, 1, LOGICAL_LONG_SIDE, 'logical height');
  ensure(
    Math.max(value.logicalWidth, value.logicalHeight) === LOGICAL_LONG_SIDE,
    'Definition must use normalized dimensions',
    'INVALID_DEFINITION',
  );
  integer(value.targetPieceCount, 4, 1000, 'target count');
  integer(value.actualPieceCount, 4, 1000, 'actual count');
  integer(value.rows, 1, Math.min(value.logicalHeight, 1000), 'rows');
  integer(value.columns, 1, Math.min(value.logicalWidth, 1000), 'columns');
  ensure(
    value.rows * value.columns === value.actualPieceCount,
    'Grid count mismatch',
    'INVALID_DEFINITION',
  );
  ensure(
    Array.isArray(value.pieces) && value.pieces.length === value.actualPieceCount,
    'Piece count mismatch',
    'INVALID_DEFINITION',
  );
  ensure(
    Array.isArray(value.sharedEdges) && value.sharedEdges.length <= 4000,
    'Invalid shared edges',
    'INVALID_DEFINITION',
  );
  value.pieces.forEach(assertPiece);
  value.sharedEdges.forEach(assertEdge);
  ensure(
    typeof value.definitionHash === 'string' && /^[0-9a-f]{64}$/.test(value.definitionHash),
    'Invalid definition hash',
  );
  const definition = value as unknown as PuzzleDefinition;
  const normalized = definitionPayload(definition);
  const expected = buildGridGeometry(
    definition.logicalWidth,
    definition.logicalHeight,
    definition.rows,
    definition.columns,
  );
  ensure(
    canonicalize({ pieces: normalized.pieces, sharedEdges: normalized.sharedEdges }) ===
      canonicalize(expected),
    'Invalid partition, edge references or adjacency',
    'INVALID_DEFINITION',
  );
  ensure(
    domainHash('definition', normalized) === definition.definitionHash,
    'Definition hash mismatch',
    'HASH_MISMATCH',
  );
  return deepFreeze({ ...normalized, definitionHash: definition.definitionHash });
}
export function originalBounds(piece: PieceDefinition): Bounds {
  return {
    minX: piece.origin.x + piece.localBounds.minX,
    minY: piece.origin.y + piece.localBounds.minY,
    maxX: piece.origin.x + piece.localBounds.maxX,
    maxY: piece.origin.y + piece.localBounds.maxY,
  };
}
export function translate(bounds: Bounds, offset: Point): Bounds {
  return {
    minX: bounds.minX + offset.x,
    minY: bounds.minY + offset.y,
    maxX: bounds.maxX + offset.x,
    maxY: bounds.maxY + offset.y,
  };
}
export function contains(outer: Bounds, inner: Bounds): boolean {
  return (
    outer.minX <= inner.minX &&
    outer.minY <= inner.minY &&
    outer.maxX >= inner.maxX &&
    outer.maxY >= inner.maxY
  );
}
export function union(a: Bounds, b: Bounds): Bounds {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export class AdjacencyGraph {
  readonly #edges = new Map<
    number,
    readonly { readonly edgeId: number; readonly neighborId: number }[]
  >();
  readonly #pieces = new Map<number, PieceDefinition>();
  constructor(definition: PuzzleDefinition) {
    for (const piece of definition.pieces) {
      this.#pieces.set(piece.id, piece);
      this.#edges.set(piece.id, []);
    }
    const pending = new Map<number, { edgeId: number; neighborId: number }[]>();
    for (const piece of definition.pieces) pending.set(piece.id, []);
    for (const edge of definition.sharedEdges) {
      if (edge.pieceB === null) continue;
      pending.get(edge.pieceA)?.push({ edgeId: edge.id, neighborId: edge.pieceB });
      pending.get(edge.pieceB)?.push({ edgeId: edge.id, neighborId: edge.pieceA });
    }
    for (const piece of definition.pieces)
      this.#edges.set(
        piece.id,
        deepFreeze((pending.get(piece.id) ?? []).sort((a, b) => a.edgeId - b.edgeId)),
      );
  }
  piece(id: number): PieceDefinition {
    const piece = this.#pieces.get(id);
    ensure(piece, 'Unknown piece', 'INVALID_STATE');
    return piece;
  }
  edges(id: number): readonly { readonly edgeId: number; readonly neighborId: number }[] {
    return this.#edges.get(id) ?? [];
  }
  connected(ids: readonly number[]): boolean {
    if (ids.length === 0) return false;
    const members = new Set(ids);
    const first = ids[0];
    ensure(first !== undefined, 'Empty group');
    const visited = new Set([first]);
    const queue = [first];
    for (let i = 0; i < queue.length; i += 1) {
      const current = queue[i];
      ensure(current !== undefined, 'Missing traversal node');
      for (const edge of this.edges(current))
        if (members.has(edge.neighborId) && !visited.has(edge.neighborId)) {
          visited.add(edge.neighborId);
          queue.push(edge.neighborId);
        }
    }
    return visited.size === ids.length;
  }
}

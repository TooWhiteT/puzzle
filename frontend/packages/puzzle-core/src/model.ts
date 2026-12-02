export const VERSIONS = Object.freeze({
  protocolVersion: 1,
  snapshotVersion: 1,
  generatorVersion: 'square-grid-v1',
  prngVersion: 'xoshiro128ss-v1',
  hashVersion: 'jcs-sha256-v1',
} as const);
export const FP_SCALE = 256;
export type CoreProtocolVersion = 1 | 2;
export type CoreHashVersion = 'jcs-sha256-v1' | 'jcs-sha256-v2';
export const LOGICAL_LONG_SIDE = 4096 * FP_SCALE;
export const MAX_COORDINATE = 2 ** 24;
export const MAX_SEQUENCE = 2 ** 31 - 1;
export const MAX_REVISION = 9223372036854775807n;
export const MAX_UNDO = 50;
export const PRESET_COUNTS = Object.freeze([16, 36, 64, 100, 256, 500, 1000] as const);

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}
export interface PuzzleConfig {
  readonly protocolVersion: CoreProtocolVersion;
  readonly generatorVersion: 'square-grid-v1';
  readonly prngVersion: 'xoshiro128ss-v1';
  readonly hashVersion: CoreHashVersion;
  readonly imageId: string;
  readonly imageVersion: string;
  readonly cutStrategy: 'square';
  readonly playMode: 'free';
  readonly ruleMode: 'casual';
  readonly targetPieceCount: number;
  readonly rotationEnabled: false;
  readonly maxUndoSteps: 50;
  readonly snapDistanceFp: number;
  readonly cutSeed: string;
  readonly scatterSeed: string;
}
export interface EdgeRef {
  readonly edgeId: number;
  readonly reversed: boolean;
}
export interface SharedEdge {
  readonly id: number;
  readonly pieceA: number;
  readonly pieceB: number | null;
  readonly kind: 'line';
  readonly start: Point;
  readonly end: Point;
}
export interface PieceDefinition {
  readonly id: number;
  readonly origin: Point;
  readonly localBounds: Bounds;
  readonly area2: string;
  readonly boundary: readonly EdgeRef[];
  readonly neighborIds: readonly number[];
  readonly isBorderPiece: boolean;
}
export interface PuzzleDefinition {
  readonly protocolVersion: 1;
  readonly generatorVersion: 'square-grid-v1';
  readonly hashVersion: 'jcs-sha256-v1';
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly targetPieceCount: number;
  readonly actualPieceCount: number;
  readonly rows: number;
  readonly columns: number;
  readonly pieces: readonly PieceDefinition[];
  readonly sharedEdges: readonly SharedEdge[];
  readonly definitionHash: string;
}
export interface PieceGroup {
  readonly id: number;
  readonly pieceIds: readonly number[];
  readonly offset: Point;
  readonly anchored: false;
}
export type CoreStatus = 'ACTIVE' | 'COMPLETED';
export interface PuzzleState {
  readonly revision: string;
  readonly sequence: number;
  readonly status: CoreStatus;
  readonly groups: readonly PieceGroup[];
  readonly tray: readonly number[];
  readonly workspace: Bounds;
  readonly randomState: null;
}
export interface MoveGroupCommand {
  readonly type: 'MOVE_GROUP';
  readonly groupId: number;
  readonly targetOffset: Point;
}
export interface UndoCommand {
  readonly type: 'UNDO';
}
export interface PlaceFromTrayCommand {
  readonly type: 'PLACE_FROM_TRAY';
  readonly pieceId: number;
  readonly targetOffset: Point;
}
export interface ReturnToTrayCommand {
  readonly type: 'RETURN_TO_TRAY';
  readonly pieceId: number;
}
export type UndoableCommand = MoveGroupCommand | PlaceFromTrayCommand | ReturnToTrayCommand;
export type PuzzleCommand = UndoableCommand | UndoCommand;
/** Geometry only: revision, sequence and cumulative statistics never roll back. */
export interface GeometryDelta {
  readonly upsertGroups: readonly PieceGroup[];
  readonly removedGroupIds: readonly number[];
  readonly workspace: Bounds;
  readonly status: CoreStatus;
  /** Required by v2 and forbidden by v1 wire validation. Order is authoritative. */
  readonly tray?: readonly number[];
}
export interface HistoryEntry {
  readonly sequence: number;
  readonly command: UndoableCommand;
  readonly forwardPatch: GeometryDelta;
  readonly inversePatch: GeometryDelta;
}
export interface Statistics {
  readonly moves: number;
  readonly undos: number;
  readonly merges: number;
}
export interface PuzzleSnapshot {
  readonly protocolVersion: CoreProtocolVersion;
  readonly snapshotVersion: CoreProtocolVersion;
  readonly hashVersion: CoreHashVersion;
  readonly definitionHash: string;
  readonly configHash: string;
  readonly state: PuzzleState;
  readonly history: readonly HistoryEntry[];
  readonly statistics: Statistics;
  readonly historyHash: string;
  readonly stateHash: string;
}
export interface Progress {
  readonly numerator: number;
  readonly denominator: number;
  readonly basisPoints: number;
  readonly completed: boolean;
}
export interface GameSummary {
  readonly revision: string;
  readonly sequence: number;
  readonly status: CoreStatus;
  readonly actualPieceCount: number;
  readonly groupCount: number;
  readonly undoDepth: number;
  readonly canUndo: boolean;
  readonly progress: Progress;
  readonly statistics: Statistics;
}
export interface StatePatch {
  readonly fromRevision: string;
  readonly revision: string;
  readonly sequence: number;
  readonly geometry: GeometryDelta;
  readonly undoDepth: number;
  readonly statistics: Statistics;
  readonly progress: Progress;
}
export type GameEvent =
  | { readonly type: 'GROUP_MOVED'; readonly groupId: number; readonly offset: Point }
  | {
      readonly type: 'GROUP_MERGED';
      readonly groupId: number;
      readonly removedGroupIds: readonly number[];
    }
  | { readonly type: 'WORKSPACE_CHANGED'; readonly workspace: Bounds }
  | { readonly type: 'PROGRESS_CHANGED'; readonly progress: Progress }
  | { readonly type: 'UNDO_CHANGED'; readonly depth: number }
  | { readonly type: 'GAME_COMPLETED' }
  | { readonly type: 'STATE_RESTORED' }
  | { readonly type: 'TRAY_CHANGED'; readonly tray: readonly number[] };
export type ErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_VERSION'
  | 'UNSUPPORTED_MODE'
  | 'INVALID_DEFINITION'
  | 'INVALID_STATE'
  | 'INVALID_HISTORY'
  | 'HASH_MISMATCH'
  | 'UNKNOWN_GROUP'
  | 'GROUP_IN_TRAY'
  | 'PIECE_NOT_IN_TRAY'
  | 'ONLY_SINGLE_PIECE'
  | 'NO_UNDO_HISTORY'
  | 'GAME_COMPLETED'
  | 'SEQUENCE_EXHAUSTED'
  | 'REENTRANT_COMMAND'
  | 'DISPOSED';
export type CommandResult =
  | {
      readonly status: 'APPLIED';
      readonly patch: StatePatch;
      readonly events: readonly GameEvent[];
    }
  | { readonly status: 'NO_OP' }
  | { readonly status: 'REJECTED'; readonly code: ErrorCode; readonly message: string };

export class CoreError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CoreError';
  }
}
export function ensure(
  condition: unknown,
  message: string,
  code: ErrorCode = 'INVALID_INPUT',
): asserts condition {
  if (!condition) throw new CoreError(code, message);
}
export function integer(
  value: unknown,
  min: number,
  max: number,
  name: string,
): asserts value is number {
  ensure(
    typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max,
    `Invalid ${name}`,
  );
}
export function record(
  value: unknown,
  keys: readonly string[],
  name: string,
): asserts value is Record<string, unknown> {
  ensure(typeof value === 'object' && value !== null && !Array.isArray(value), `Invalid ${name}`);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  ensure(
    actual.length === expected.length && actual.every((key, i) => key === expected[i]),
    `Unexpected fields in ${name}`,
  );
}
export function assertPoint(value: unknown): asserts value is Point {
  record(value, ['x', 'y'], 'point');
  integer(value.x, -MAX_COORDINATE, MAX_COORDINATE, 'x');
  integer(value.y, -MAX_COORDINATE, MAX_COORDINATE, 'y');
}
export function assertBounds(value: unknown): asserts value is Bounds {
  record(value, ['minX', 'minY', 'maxX', 'maxY'], 'bounds');
  for (const key of ['minX', 'minY', 'maxX', 'maxY'] as const)
    integer(value[key], -MAX_COORDINATE, MAX_COORDINATE, key);
  ensure(
    (value.minX as number) < (value.maxX as number) &&
      (value.minY as number) < (value.maxY as number),
    'Empty bounds',
  );
}
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

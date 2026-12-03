import type {
  Bounds,
  PieceDefinition,
  Point,
  Progress,
  PuzzleDefinition,
  SharedEdge,
} from '../model.js';

export type Cut = 'square' | 'classic' | 'geometric-template' | 'voronoi';
export type Play = 'fixed' | 'free' | 'mixed';
export type Rule = 'casual' | 'classic' | 'challenge' | 'expert';
export type Scatter = 'random' | 'grid' | 'mixed' | 'tray';
export type Assistance = 'preview' | 'ghost' | 'edges' | 'minimap' | 'organize';
export interface CubicSegment {
  readonly start: Point;
  readonly control1: Point;
  readonly control2: Point;
  readonly end: Point;
}
export interface CubicEdge extends Omit<SharedEdge, 'kind'> {
  readonly kind: 'cubic';
  readonly segments: readonly CubicSegment[];
}
export type ShapeEdge = SharedEdge | CubicEdge;
export interface DefinitionV2 {
  readonly protocolVersion: 2;
  readonly generatorVersion: 'classic-grid-v1' | 'template-tiling-v1' | 'voronoi-halfplane-v1';
  readonly hashVersion: 'jcs-sha256-v2';
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly targetPieceCount: number;
  readonly actualPieceCount: number;
  readonly rows: number;
  readonly columns: number;
  readonly pieces: readonly PieceDefinition[];
  readonly sharedEdges: readonly ShapeEdge[];
  readonly generation: {
    readonly cutSeed: string;
    readonly perturbationBps: number;
    readonly templateIds: readonly number[];
  };
  readonly definitionHash: string;
}
export type GameDefinition = PuzzleDefinition | DefinitionV2;
export interface ConfigV3 {
  readonly protocolVersion: 3;
  readonly hashVersion: 'jcs-sha256-v3';
  readonly generatorVersion: GameDefinition['generatorVersion'];
  readonly prngVersion: 'xoshiro128ss-v1';
  readonly ruleVersion: 'rules-v1';
  readonly scatterVersion: 'scatter-v1';
  readonly scoringVersion: 'local-score-v1';
  readonly imageId: string;
  readonly imageVersion: string;
  readonly cutStrategy: Cut;
  readonly playMode: Play;
  readonly ruleMode: Rule;
  readonly scatterMode: Scatter;
  readonly targetPieceCount: number;
  readonly rotationEnabled: false;
  readonly maxUndoSteps: 50;
  readonly cutSeed: string;
  readonly scatterSeed: string;
  readonly snapDistanceFp: number;
  readonly referenceTimeMs: number;
  readonly timeLimitMs: number | null;
}
export interface GroupV3 {
  readonly id: number;
  readonly pieceIds: readonly number[];
  readonly offset: Point;
  readonly anchored: boolean;
}
export type StatusV3 = 'READY' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'TIMED_OUT';
export interface ClockV3 {
  readonly lastAtMs: number;
  readonly elapsedMs: number;
}
export interface StateV3 {
  readonly revision: string;
  readonly sequence: number;
  readonly status: StatusV3;
  readonly groups: readonly GroupV3[];
  readonly tray: readonly number[];
  readonly workspace: Bounds;
  readonly randomState: string;
  readonly clock: ClockV3;
}
export interface StatisticsV3 {
  readonly moves: number;
  readonly undos: number;
  readonly merges: number;
  readonly assistance: Readonly<Record<Assistance, number>>;
}
export type GeometryCommandV3 =
  | {
      readonly type: 'MOVE_GROUP';
      readonly groupId: number;
      readonly targetOffset: Point;
      readonly atMs: number;
    }
  | {
      readonly type: 'PLACE_FROM_TRAY';
      readonly pieceId: number;
      readonly targetOffset: Point;
      readonly atMs: number;
    }
  | { readonly type: 'RETURN_TO_TRAY'; readonly pieceId: number; readonly atMs: number }
  | { readonly type: 'ORGANIZE_PIECES'; readonly atMs: number };
export type CommandV3 =
  | GeometryCommandV3
  | {
      readonly type: 'START' | 'PAUSE' | 'RESUME' | 'EXIT' | 'TICK' | 'UNDO';
      readonly atMs: number;
    }
  | { readonly type: 'USE_ASSISTANCE'; readonly assistance: Assistance; readonly atMs: number };
export interface DeltaV3 {
  readonly upsertGroups: readonly GroupV3[];
  readonly removedGroupIds: readonly number[];
  readonly workspace: Bounds;
  readonly tray: readonly number[];
  readonly randomState: string;
}
export interface HistoryV3 {
  readonly sequence: number;
  readonly command: GeometryCommandV3;
  readonly forwardPatch: DeltaV3;
  readonly inversePatch: DeltaV3;
}
export interface SnapshotV3 {
  readonly protocolVersion: 3;
  readonly snapshotVersion: 3;
  readonly hashVersion: 'jcs-sha256-v3';
  readonly definitionHash: string;
  readonly configHash: string;
  readonly state: StateV3;
  readonly statistics: StatisticsV3;
  readonly history: readonly HistoryV3[];
  readonly historyHash: string;
  readonly stateHash: string;
}
export interface SummaryV3 {
  readonly revision: string;
  readonly sequence: number;
  readonly status: StatusV3;
  readonly actualPieceCount: number;
  readonly groupCount: number;
  readonly undoDepth: number;
  readonly canUndo: boolean;
  readonly progress: Progress;
  readonly statistics: StatisticsV3;
  readonly clock: ClockV3;
  readonly remainingMs: number | null;
  readonly score: number | null;
}
export interface PatchV3 {
  readonly protocolVersion: 3;
  readonly fromRevision: string;
  readonly revision: string;
  readonly sequence: number;
  readonly geometry: DeltaV3 | null;
  readonly status: StatusV3;
  readonly clock: ClockV3;
  readonly statistics: StatisticsV3;
  readonly progress: Progress;
  readonly undoDepth: number;
}
export type ResultV3 =
  | { readonly status: 'APPLIED'; readonly patch: PatchV3; readonly effect: 'COMMAND' | 'TIMEOUT' }
  | { readonly status: 'NO_OP' }
  | { readonly status: 'REJECTED'; readonly code: string; readonly message: string };
export interface InitialV3 {
  readonly offsets: readonly { readonly pieceId: number; readonly offset: Point }[];
  readonly tray: readonly number[];
  readonly workspace: Bounds;
  readonly randomState: string;
}

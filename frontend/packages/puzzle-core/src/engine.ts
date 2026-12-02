import { canonicalize, cloneDto, domainHash } from './canonical.js';
import { assertConfig } from './config.js';
import { AdjacencyGraph, readDefinition } from './geometry.js';
import {
  assertBounds,
  assertPoint,
  CoreError,
  deepFreeze,
  ensure,
  integer,
  MAX_REVISION,
  MAX_SEQUENCE,
} from './model.js';
import type {
  Bounds,
  CommandResult,
  GameEvent,
  GameSummary,
  HistoryEntry,
  PieceGroup,
  Point,
  PuzzleConfig,
  PuzzleDefinition,
  PuzzleSnapshot,
  PuzzleState,
  StatePatch,
  Statistics,
} from './model.js';
import { createSnapshot, readCommand, readSnapshot, serializeSnapshot } from './serialization.js';
import {
  applyGeometry,
  GroupRegistry,
  progress,
  sameBounds,
  validateGeometryState,
} from './state.js';
import { commandTransaction } from './mutation.js';

export interface InitialLayout {
  readonly offsets: readonly { readonly pieceId: number; readonly offset: Point }[];
  readonly workspace: Bounds;
  readonly tray?: readonly number[];
}
export interface EngineOptions {
  readonly onListenerError?: (error: unknown) => void;
}
/** Pure authority: frozen v1 semantics; explicit v2 adds atomic tray transfers. */
export class PuzzleEngine {
  readonly #config: PuzzleConfig;
  readonly #definition: PuzzleDefinition;
  readonly #graph: AdjacencyGraph;
  readonly #configHash: string;
  readonly #listeners = new Set<(event: GameEvent) => void>();
  readonly #onListenerError: ((error: unknown) => void) | undefined;
  #registry: GroupRegistry;
  #workspace: Bounds;
  #tray: readonly number[];
  #revision = 0n;
  #sequence = 0;
  #status: 'ACTIVE' | 'COMPLETED' = 'ACTIVE';
  #history: HistoryEntry[] = [];
  #statistics: Statistics = deepFreeze({ moves: 0, undos: 0, merges: 0 });
  #disposed = false;
  #notifying = false;
  constructor(
    config: PuzzleConfig,
    definition: PuzzleDefinition,
    initial: InitialLayout,
    options: EngineOptions = {},
  ) {
    assertConfig(config);
    this.#config = deepFreeze(cloneDto(config));
    this.#definition = readDefinition(definition);
    ensure(
      this.#config.targetPieceCount === this.#definition.targetPieceCount,
      'Config/definition target mismatch',
      'INVALID_DEFINITION',
    );
    this.#configHash = domainHash('config', this.#config, this.#config.protocolVersion);
    this.#graph = new AdjacencyGraph(this.#definition);
    ensure(
      Array.isArray(initial.offsets) &&
        initial.offsets.length === this.#definition.actualPieceCount,
      'Initial layout must contain every piece',
    );
    const groups: PieceGroup[] = initial.offsets.map(({ pieceId, offset }) => {
      integer(pieceId, 1, this.#definition.actualPieceCount, 'initial piece ID');
      assertPoint(offset);
      return { id: pieceId, pieceIds: [pieceId], offset: { ...offset }, anchored: false };
    });
    this.#registry = new GroupRegistry(this.#graph, groups, this.#definition.actualPieceCount);
    assertBounds(initial.workspace);
    this.#workspace = deepFreeze({ ...initial.workspace });
    this.#tray = deepFreeze([...(initial.tray ?? [])]);
    validateGeometryState(
      this.#registry,
      this.#workspace,
      this.#tray,
      this.#status,
      this.#definition,
    );
    this.#onListenerError = options.onListenerError;
  }
  get definition(): PuzzleDefinition {
    return this.#definition;
  }
  get config(): PuzzleConfig {
    return this.#config;
  }
  getState(): PuzzleState {
    return deepFreeze({
      revision: this.#revision.toString(),
      sequence: this.#sequence,
      status: this.#status,
      groups: this.#registry.groups(),
      tray: this.#tray,
      workspace: this.#workspace,
      randomState: null,
    });
  }
  getSummary(): GameSummary {
    return deepFreeze({
      revision: this.#revision.toString(),
      sequence: this.#sequence,
      status: this.#status,
      actualPieceCount: this.#definition.actualPieceCount,
      groupCount: this.#registry.size,
      undoDepth: this.#history.length,
      canUndo: this.#status === 'ACTIVE' && this.#history.length > 0 && !this.#disposed,
      progress: progress(this.#definition.actualPieceCount, this.#registry.size, this.#tray.length),
      statistics: this.#statistics,
    });
  }
  getSnapshot(): PuzzleSnapshot {
    return createSnapshot(
      this.#definition.definitionHash,
      this.#configHash,
      this.getState(),
      this.#history,
      this.#statistics,
      this.#config.protocolVersion,
    );
  }
  serialize(): string {
    return serializeSnapshot(this.getSnapshot());
  }
  subscribe(listener: (event: GameEvent) => void): () => void {
    ensure(!this.#disposed, 'Engine disposed', 'DISPOSED');
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
  #publish(events: readonly GameEvent[]): void {
    this.#notifying = true;
    try {
      for (const event of events)
        for (const listener of [...this.#listeners]) {
          try {
            listener(event);
          } catch (error) {
            try {
              this.#onListenerError?.(error);
            } catch {
              /* Observer failures cannot invalidate a committed transaction. */
            }
          }
        }
    } finally {
      this.#notifying = false;
    }
  }
  execute(input: unknown): CommandResult {
    try {
      ensure(!this.#disposed, 'Engine disposed', 'DISPOSED');
      ensure(!this.#notifying, 'Reentrant command rejected', 'REENTRANT_COMMAND');
      ensure(this.#status !== 'COMPLETED', 'Completed game is frozen', 'GAME_COMPLETED');
      const command = readCommand(input, this.#config.protocolVersion);
      let geometry;
      let registry;
      let history: HistoryEntry[];
      let statistics: Statistics;
      let events: GameEvent[];
      let nextTray = this.#tray;
      if (command.type !== 'UNDO') {
        const result = commandTransaction(
          this.#registry,
          this.#workspace,
          this.#tray,
          command,
          this.#config,
          this.#definition,
        );
        if (!result) return deepFreeze({ status: 'NO_OP' });
        geometry = result.forward;
        nextTray = result.tray;
        registry = result.registry;
        const entry: HistoryEntry = deepFreeze({
          sequence: this.#sequence + 1,
          command,
          forwardPatch: geometry,
          inversePatch: result.inverse,
        });
        history = [...this.#history, entry].slice(-50);
        statistics = deepFreeze({
          ...this.#statistics,
          moves: this.#statistics.moves + 1,
          merges: this.#statistics.merges + result.mergeCount,
        });
        events = [
          {
            type: 'GROUP_MOVED',
            groupId: result.groupId,
            offset: registry.get(result.groupId).offset,
          },
        ];
        if (result.mergeCount > 0)
          events.push({
            type: 'GROUP_MERGED',
            groupId: result.groupId,
            removedGroupIds: geometry.removedGroupIds,
          });
      } else {
        const last = this.#history.at(-1);
        ensure(last, 'No undo history', 'NO_UNDO_HISTORY');
        geometry = last.inversePatch;
        nextTray = geometry.tray ?? this.#tray;
        registry = new GroupRegistry(
          this.#graph,
          applyGeometry(this.#registry.groups(), geometry),
          this.#definition.actualPieceCount,
        );
        history = this.#history.slice(0, -1);
        statistics = deepFreeze({ ...this.#statistics, undos: this.#statistics.undos + 1 });
        events = [];
      }
      ensure(
        this.#sequence < MAX_SEQUENCE && this.#revision < MAX_REVISION,
        'Sequence exhausted',
        'SEQUENCE_EXHAUSTED',
      );
      const fromRevision = this.#revision.toString();
      if (
        this.#tray.length !== nextTray.length ||
        this.#tray.some((id, index) => id !== nextTray[index])
      )
        events.push({ type: 'TRAY_CHANGED', tray: nextTray });
      if (!sameBounds(this.#workspace, geometry.workspace))
        events.push({ type: 'WORKSPACE_CHANGED', workspace: geometry.workspace });
      this.#registry = registry;
      this.#workspace = geometry.workspace;
      this.#status = geometry.status;
      this.#tray = nextTray;
      this.#history = history;
      this.#statistics = statistics;
      this.#sequence += 1;
      this.#revision += 1n;
      const currentProgress = progress(
        this.#definition.actualPieceCount,
        registry.size,
        this.#tray.length,
      );
      events.push(
        { type: 'PROGRESS_CHANGED', progress: currentProgress },
        { type: 'UNDO_CHANGED', depth: history.length },
      );
      if (this.#status === 'COMPLETED') events.push({ type: 'GAME_COMPLETED' });
      const patch: StatePatch = deepFreeze({
        fromRevision,
        revision: this.#revision.toString(),
        sequence: this.#sequence,
        geometry,
        undoDepth: history.length,
        statistics,
        progress: currentProgress,
      });
      const committedEvents = deepFreeze(events);
      this.#publish(committedEvents);
      return deepFreeze({ status: 'APPLIED', patch, events: committedEvents });
    } catch (error) {
      if (error instanceof CoreError)
        return deepFreeze({ status: 'REJECTED', code: error.code, message: error.message });
      throw error;
    }
  }
  undo(): CommandResult {
    return this.execute({ type: 'UNDO' });
  }
  restore(input: unknown): void {
    ensure(!this.#disposed, 'Engine disposed', 'DISPOSED');
    ensure(!this.#notifying, 'Reentrant restore rejected', 'REENTRANT_COMMAND');
    ensure(this.#status !== 'COMPLETED', 'Completed game is frozen', 'GAME_COMPLETED');
    const snapshot = readSnapshot(input, this.#config, this.#definition);
    const registry = new GroupRegistry(
      this.#graph,
      snapshot.state.groups,
      this.#definition.actualPieceCount,
    );
    this.#registry = registry;
    this.#workspace = snapshot.state.workspace;
    this.#tray = snapshot.state.tray;
    this.#revision = BigInt(snapshot.state.revision);
    this.#sequence = snapshot.state.sequence;
    this.#status = snapshot.state.status;
    this.#history = [...snapshot.history];
    this.#statistics = snapshot.statistics;
    this.#publish(deepFreeze([{ type: 'STATE_RESTORED' }] as const));
  }
  assertInvariants(): void {
    validateGeometryState(
      this.#registry,
      this.#workspace,
      this.#tray,
      this.#status,
      this.#definition,
    );
  }
  dispose(): void {
    this.#disposed = true;
    this.#listeners.clear();
  }
}
export function snapshotEquals(a: PuzzleSnapshot, b: PuzzleSnapshot): boolean {
  return canonicalize(a) === canonicalize(b);
}

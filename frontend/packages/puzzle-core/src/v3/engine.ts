import { canonicalize, cloneDto, parseCoreJson } from '../canonical.js';
import {
  assertBounds,
  assertPoint,
  deepFreeze,
  ensure,
  integer,
  MAX_REVISION,
  MAX_SEQUENCE,
  record,
} from '../model.js';
import { assertSeed } from '../random.js';
import { readDefinitionV3 } from './generators.js';
import {
  applyDeltaV3,
  GeometryIndexV3,
  geometryTransactionV3,
  requireRule,
  RuleError,
  validateGeometryV3,
} from './geometry-state.js';
import type { GeometryV3 } from './geometry-state.js';
import { versionHash } from './hash.js';
import { createInitialV3 } from './layout.js';
import {
  assistanceAllowed,
  gameProgress,
  localScore,
  readConfigV3,
  validateConfigDefinition,
} from './policy.js';
import type {
  Assistance,
  ClockV3,
  CommandV3,
  ConfigV3,
  DeltaV3,
  GameDefinition,
  GeometryCommandV3,
  GroupV3,
  HistoryV3,
  InitialV3,
  PatchV3,
  ResultV3,
  SnapshotV3,
  StateV3,
  StatisticsV3,
  StatusV3,
  SummaryV3,
} from './types.js';

const ASSISTANCE: readonly Assistance[] = ['preview', 'ghost', 'edges', 'minimap', 'organize'];
const LIFE = ['START', 'PAUSE', 'RESUME', 'EXIT', 'TICK', 'UNDO'];
export function readCommandV3(input: unknown): CommandV3 {
  const v = typeof input === 'string' ? parseCoreJson(input) : cloneDto(input);
  ensure(typeof v === 'object' && v !== null, 'Invalid command');
  const value = v as Record<string, unknown>;
  const type = value.type;
  integer(value.atMs, 0, Number.MAX_SAFE_INTEGER, 'logical time');
  if (typeof type === 'string' && LIFE.includes(type)) {
    record(value, ['type', 'atMs'], 'lifecycle command');
    return deepFreeze(value as unknown as CommandV3);
  }
  if (type === 'USE_ASSISTANCE') {
    record(value, ['type', 'atMs', 'assistance'], 'assistance command');
    ensure(
      ASSISTANCE.includes(value.assistance as Assistance) && value.assistance !== 'organize',
      'Use the atomic organize command',
    );
    return deepFreeze(value as unknown as CommandV3);
  }
  if (type === 'ORGANIZE_PIECES') {
    record(value, ['type', 'atMs'], 'organize');
    return deepFreeze(value as unknown as CommandV3);
  }
  if (type === 'MOVE_GROUP' || type === 'PLACE_FROM_TRAY') {
    const id = type === 'MOVE_GROUP' ? 'groupId' : 'pieceId';
    record(value, ['type', 'atMs', id, 'targetOffset'], type);
    integer(value[id], 1, 1000, id);
    assertPoint(value.targetOffset);
    return deepFreeze(value as unknown as CommandV3);
  }
  if (type === 'RETURN_TO_TRAY') {
    record(value, ['type', 'atMs', 'pieceId'], type);
    integer(value.pieceId, 1, 1000, 'pieceId');
    return deepFreeze(value as unknown as CommandV3);
  }
  throw new RuleError('INVALID_COMMAND', '不支持的命令');
}
const emptyStatistics = (): StatisticsV3 =>
  deepFreeze({
    moves: 0,
    undos: 0,
    merges: 0,
    assistance: { preview: 0, ghost: 0, edges: 0, minimap: 0, organize: 0 },
  });
export function snapshotV3(
  configHash: string,
  definitionHash: string,
  state: StateV3,
  history: readonly HistoryV3[],
  statistics: StatisticsV3,
): SnapshotV3 {
  const data = {
    protocolVersion: 3 as const,
    snapshotVersion: 3 as const,
    hashVersion: 'jcs-sha256-v3' as const,
    configHash,
    definitionHash,
    state,
    history,
    statistics,
    historyHash: versionHash('history', history, 3),
  };
  const { history: _history, ...payload } = data;
  void _history;
  return deepFreeze({ ...data, stateHash: versionHash('state', payload, 3) });
}
const geometry = (s: StateV3): GeometryV3 => ({
  groups: s.groups,
  tray: s.tray,
  workspace: s.workspace,
  randomState: s.randomState,
});
function assertGroupV3(v: unknown): asserts v is GroupV3 {
  record(v, ['id', 'pieceIds', 'offset', 'anchored'], 'group v3');
  integer(v.id, 1, 1000, 'group id');
  ensure(
    Array.isArray(v.pieceIds) && v.pieceIds.length > 0 && v.pieceIds.length <= 1000,
    'Invalid member array',
  );
  v.pieceIds.forEach((id) => integer(id, 1, 1000, 'piece id'));
  assertPoint(v.offset);
  ensure(typeof v.anchored === 'boolean', 'Invalid anchor');
}
function assertDeltaV3(v: unknown): asserts v is DeltaV3 {
  record(
    v,
    ['upsertGroups', 'removedGroupIds', 'workspace', 'tray', 'randomState'],
    'geometry delta v3',
  );
  ensure(
    Array.isArray(v.upsertGroups) &&
      v.upsertGroups.length <= 1000 &&
      Array.isArray(v.removedGroupIds) &&
      v.removedGroupIds.length <= 1000 &&
      Array.isArray(v.tray) &&
      v.tray.length <= 1000,
    'Invalid geometry arrays',
  );
  v.upsertGroups.forEach(assertGroupV3);
  for (const values of [v.removedGroupIds, v.tray]) {
    ensure(new Set(values).size === values.length, 'Duplicate geometry IDs');
    values.forEach((id) => integer(id, 1, 1000, 'delta ID'));
  }
  assertBounds(v.workspace);
  assertSeed(v.randomState);
}
export function readSnapshotV3(input: unknown, c: ConfigV3, d: GameDefinition): SnapshotV3 {
  const v = typeof input === 'string' ? parseCoreJson(input) : cloneDto(input);
  record(
    v,
    [
      'protocolVersion',
      'snapshotVersion',
      'hashVersion',
      'configHash',
      'definitionHash',
      'state',
      'history',
      'statistics',
      'historyHash',
      'stateHash',
    ],
    'snapshot v3',
  );
  ensure(
    v.protocolVersion === 3 && v.snapshotVersion === 3 && v.hashVersion === 'jcs-sha256-v3',
    'Unsupported v3 snapshot',
    'UNSUPPORTED_VERSION',
  );
  ensure(
    v.configHash === versionHash('config', c, 3) && v.definitionHash === d.definitionHash,
    'Snapshot reference mismatch',
    'HASH_MISMATCH',
  );
  const s = v.state;
  record(
    s,
    ['revision', 'sequence', 'status', 'groups', 'tray', 'workspace', 'randomState', 'clock'],
    'state v3',
  );
  ensure(
    typeof s.revision === 'string' &&
      /^(0|[1-9][0-9]*)$/.test(s.revision) &&
      BigInt(s.revision) <= MAX_REVISION,
    'Invalid revision',
  );
  integer(s.sequence, 0, MAX_SEQUENCE, 'sequence');
  ensure(
    ['READY', 'RUNNING', 'PAUSED', 'COMPLETED', 'TIMED_OUT'].includes(String(s.status)),
    'Invalid lifecycle',
  );
  ensure(
    Array.isArray(s.groups) && s.groups.length >= 1 && s.groups.length <= 1000,
    'Invalid groups',
  );
  s.groups.forEach(assertGroupV3);
  ensure(Array.isArray(s.tray) && s.tray.length <= 1000, 'Invalid tray');
  s.tray.forEach((id) => integer(id, 1, 1000, 'tray ID'));
  assertBounds(s.workspace);
  assertSeed(s.randomState);
  record(s.clock, ['lastAtMs', 'elapsedMs'], 'clock');
  integer(s.clock.lastAtMs, 0, Number.MAX_SAFE_INTEGER, 'clock cursor');
  integer(s.clock.elapsedMs, 0, s.clock.lastAtMs, 'elapsed');
  const state = s as unknown as StateV3,
    index = new GeometryIndexV3(d, state.groups);
  validateGeometryV3(index, state.tray, state.workspace, c);
  const progress = gameProgress(d, state.groups, state.tray, c.playMode);
  ensure(
    (state.status === 'COMPLETED') === progress.completed,
    'Completion mismatch',
    'INVALID_STATE',
  );
  ensure(c.ruleMode === 'challenge' || state.status !== 'TIMED_OUT', 'Only challenge can time out');
  if (c.timeLimitMs !== null) {
    ensure(
      (state.status === 'TIMED_OUT') === state.clock.elapsedMs >= c.timeLimitMs,
      'Deadline/status mismatch',
      'INVALID_STATE',
    );
  }
  if (state.status === 'READY')
    ensure(
      state.clock.elapsedMs === 0 &&
        state.clock.lastAtMs === 0 &&
        state.sequence === 0 &&
        state.revision === '0' &&
        state.groups.length === d.actualPieceCount &&
        state.groups.every((g) => !g.anchored),
      'Invalid ready state',
    );
  const statistics = v.statistics;
  record(statistics, ['moves', 'undos', 'merges', 'assistance'], 'statistics');
  for (const key of ['moves', 'undos'] as const) integer(statistics[key], 0, MAX_SEQUENCE, key);
  integer(statistics.merges, 0, Number.MAX_SAFE_INTEGER, 'merges');
  record(statistics.assistance, ASSISTANCE, 'assistance statistics');
  for (const key of ASSISTANCE) integer(statistics.assistance[key], 0, state.sequence, key);
  ensure(
    Number(statistics.moves) + Number(statistics.undos) <= state.sequence &&
      Number(statistics.merges) >= d.actualPieceCount - state.groups.length,
    'Inconsistent statistics',
  );
  ensure(
    Number(statistics.undos) <= Number(statistics.moves) &&
      Number(statistics.merges) <= Number(statistics.moves) * (d.actualPieceCount - 1) &&
      Number(statistics.assistance.organize) <= Number(statistics.moves),
    'Impossible cumulative statistics',
  );
  ensure(
    Array.isArray(v.history) && v.history.length <= 50,
    'Invalid undo depth',
    'INVALID_HISTORY',
  );
  ensure(
    v.history.length <= Number(statistics.moves) - Number(statistics.undos),
    'Impossible history depth',
  );
  let previous = 0;
  let atMs = 0;
  for (const entry of v.history) {
    record(entry, ['sequence', 'command', 'forwardPatch', 'inversePatch'], 'history');
    integer(entry.sequence, previous + 1, state.sequence, 'history sequence');
    previous = entry.sequence;
    const cmd = readCommandV3(entry.command);
    ensure(
      ['MOVE_GROUP', 'PLACE_FROM_TRAY', 'RETURN_TO_TRAY', 'ORGANIZE_PIECES'].includes(cmd.type),
      'Nongeometry history command',
    );
    ensure(cmd.atMs >= atMs && cmd.atMs <= state.clock.lastAtMs, 'Invalid history time');
    atMs = cmd.atMs;
    assertDeltaV3(entry.forwardPatch);
    assertDeltaV3(entry.inversePatch);
  }
  const history = v.history as unknown as readonly HistoryV3[];
  let current = geometry(state);
  for (let i = history.length - 1; i >= 0; i--) {
    const entry = history[i];
    ensure(entry, 'Missing history');
    const before = {
      groups: applyDeltaV3(current.groups, entry.inversePatch),
      tray: entry.inversePatch.tray,
      workspace: entry.inversePatch.workspace,
      randomState: entry.inversePatch.randomState,
    };
    const beforeIndex = new GeometryIndexV3(d, before.groups);
    validateGeometryV3(beforeIndex, before.tray, before.workspace, c);
    const tx = geometryTransactionV3(beforeIndex, before, entry.command, c);
    ensure(
      tx &&
        canonicalize(tx.forward) === canonicalize(entry.forwardPatch) &&
        canonicalize(tx.inverse) === canonicalize(entry.inversePatch) &&
        canonicalize({
          groups: tx.groups,
          tray: tx.tray,
          workspace: tx.workspace,
          randomState: tx.randomState,
        }) === canonicalize(current),
      'Invalid retained history chain',
      'INVALID_HISTORY',
    );
    current = before;
  }
  const snapshot = snapshotV3(
    String(v.configHash),
    String(v.definitionHash),
    deepFreeze({ ...state, groups: index.groups }),
    history,
    statistics as unknown as StatisticsV3,
  );
  ensure(
    snapshot.historyHash === v.historyHash && snapshot.stateHash === v.stateHash,
    'Snapshot hash mismatch',
    'HASH_MISMATCH',
  );
  return snapshot;
}
export interface V3Event {
  readonly type: 'PATCH' | 'STATE_RESTORED';
  readonly patch?: PatchV3;
}
export class GameEngineV3 {
  readonly config: ConfigV3;
  readonly definition: GameDefinition;
  readonly #configHash: string;
  #state: StateV3;
  #index: GeometryIndexV3;
  #history: readonly HistoryV3[] = [];
  #statistics: StatisticsV3 = emptyStatistics();
  readonly #listeners = new Set<(event: V3Event) => void>();
  #disposed = false;
  #notifying = false;
  constructor(config: ConfigV3, definition: GameDefinition, initial?: InitialV3) {
    this.config = readConfigV3(config);
    this.definition = readDefinitionV3(definition);
    validateConfigDefinition(this.config, this.definition);
    this.#configHash = versionHash('config', this.config, 3);
    const layout = cloneDto(initial ?? createInitialV3(this.config, this.definition));
    record(layout, ['offsets', 'tray', 'workspace', 'randomState'], 'initial v3');
    ensure(
      Array.isArray(layout.offsets) &&
        layout.offsets.length === definition.actualPieceCount &&
        new Set(layout.offsets.map((p) => p.pieceId)).size === definition.actualPieceCount,
      'Invalid initial positions',
    );
    const positions = new Map<number, { x: number; y: number }>();
    for (const p of layout.offsets) {
      record(p, ['pieceId', 'offset'], 'initial offset');
      integer(p.pieceId, 1, definition.actualPieceCount, 'piece');
      assertPoint(p.offset);
      positions.set(p.pieceId, p.offset);
    }
    assertSeed(layout.randomState);
    ensure(Array.isArray(layout.tray), 'Invalid initial tray');
    const groups = this.definition.pieces.map((p) => {
      const offset = positions.get(p.id);
      ensure(offset, 'Missing initial offset');
      return deepFreeze({ id: p.id, pieceIds: [p.id], offset, anchored: false });
    });
    this.#index = new GeometryIndexV3(this.definition, groups);
    validateGeometryV3(this.#index, layout.tray, layout.workspace, this.config);
    this.#state = deepFreeze({
      revision: '0',
      sequence: 0,
      status: 'READY',
      groups: this.#index.groups,
      tray: layout.tray,
      workspace: layout.workspace,
      randomState: layout.randomState,
      clock: { lastAtMs: 0, elapsedMs: 0 },
    });
  }
  getState(): StateV3 {
    return this.#state;
  }
  getSummary(): SummaryV3 {
    const s = this.#state;
    return deepFreeze({
      revision: s.revision,
      sequence: s.sequence,
      status: s.status,
      actualPieceCount: this.definition.actualPieceCount,
      groupCount: s.groups.length,
      undoDepth: this.#history.length,
      canUndo: s.status === 'RUNNING' && this.#history.length > 0,
      progress: gameProgress(this.definition, s.groups, s.tray, this.config.playMode),
      statistics: this.#statistics,
      clock: s.clock,
      remainingMs:
        this.config.timeLimitMs === null
          ? null
          : Math.max(0, this.config.timeLimitMs - s.clock.elapsedMs),
      score:
        s.status === 'COMPLETED'
          ? localScore(this.config, this.definition.actualPieceCount, s.clock.elapsedMs)
          : null,
    });
  }
  getSnapshot(): SnapshotV3 {
    return snapshotV3(
      this.#configHash,
      this.definition.definitionHash,
      this.#state,
      this.#history,
      this.#statistics,
    );
  }
  serialize(): string {
    return canonicalize(this.getSnapshot());
  }
  subscribe(listener: (event: V3Event) => void): () => void {
    requireRule(!this.#disposed, 'DISPOSED', '游戏已释放');
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  #emit(event: V3Event): void {
    this.#notifying = true;
    try {
      for (const listener of this.#listeners) {
        try {
          listener(event);
        } catch {
          /* Observers cannot roll back an accepted command. */
        }
      }
    } finally {
      this.#notifying = false;
    }
  }
  #commit(
    status: StatusV3,
    clock: ClockV3,
    delta: DeltaV3 | null,
    stats: StatisticsV3,
    history: readonly HistoryV3[],
    effect: 'COMMAND' | 'TIMEOUT' = 'COMMAND',
  ): ResultV3 {
    const old = this.#state;
    requireRule(
      old.sequence < MAX_SEQUENCE && BigInt(old.revision) < MAX_REVISION,
      'SEQUENCE_EXHAUSTED',
      '操作序号已达上限',
    );
    const groups = delta ? applyDeltaV3(old.groups, delta) : old.groups;
    const state: StateV3 = deepFreeze({
      revision: (BigInt(old.revision) + 1n).toString(),
      sequence: old.sequence + 1,
      status,
      clock,
      groups,
      tray: delta?.tray ?? old.tray,
      workspace: delta?.workspace ?? old.workspace,
      randomState: delta?.randomState ?? old.randomState,
    });
    if (delta) this.#index = new GeometryIndexV3(this.definition, groups);
    this.#state = state;
    this.#history = history;
    this.#statistics = stats;
    const patch: PatchV3 = deepFreeze({
      protocolVersion: 3,
      fromRevision: old.revision,
      revision: state.revision,
      sequence: state.sequence,
      geometry: delta,
      status,
      clock,
      statistics: stats,
      progress: this.getSummary().progress,
      undoDepth: history.length,
    });
    this.#emit({ type: 'PATCH', patch });
    return deepFreeze({ status: 'APPLIED', patch, effect });
  }
  execute(input: unknown): ResultV3 {
    try {
      requireRule(!this.#disposed, 'DISPOSED', '游戏已释放');
      requireRule(!this.#notifying, 'REENTRANT_COMMAND', '事件通知期间不能重入命令');
      const s = this.#state;
      requireRule(
        s.status !== 'COMPLETED' && s.status !== 'TIMED_OUT',
        s.status === 'COMPLETED' ? 'GAME_COMPLETED' : 'GAME_TIMED_OUT',
        '本局已结束，结果已冻结',
      );
      const raw = typeof input === 'string' ? parseCoreJson(input) : cloneDto(input);
      ensure(typeof raw === 'object' && raw !== null, 'Invalid command');
      const value = raw as Record<string, unknown>;
      integer(value.atMs, 0, Number.MAX_SAFE_INTEGER, 'logical time');
      requireRule(value.atMs >= s.clock.lastAtMs, 'CLOCK_REWIND', '逻辑时间不能倒退');
      const running =
        s.status === 'RUNNING' || (this.config.ruleMode === 'challenge' && s.status === 'PAUSED');
      const clock: ClockV3 = {
        lastAtMs: value.atMs,
        elapsedMs: s.clock.elapsedMs + (running ? value.atMs - s.clock.lastAtMs : 0),
      };
      if (
        s.status !== 'READY' &&
        this.config.timeLimitMs !== null &&
        clock.elapsedMs >= this.config.timeLimitMs
      )
        return this.#commit('TIMED_OUT', clock, null, this.#statistics, this.#history, 'TIMEOUT');
      const cmd = readCommandV3(raw);
      if (cmd.type === 'START') {
        requireRule(s.status === 'READY', 'INVALID_PHASE', '本局已开始');
        return this.#commit(
          'RUNNING',
          { lastAtMs: cmd.atMs, elapsedMs: 0 },
          null,
          this.#statistics,
          this.#history,
        );
      }
      if (cmd.type === 'TICK') {
        if (s.status === 'READY' || cmd.atMs === s.clock.lastAtMs)
          return deepFreeze({ status: 'NO_OP' });
        return this.#commit(s.status, clock, null, this.#statistics, this.#history);
      }
      if (cmd.type === 'PAUSE' || cmd.type === 'EXIT') {
        if (s.status === 'PAUSED') return deepFreeze({ status: 'NO_OP' });
        requireRule(s.status === 'RUNNING', 'INVALID_PHASE', '请先开始游戏');
        return this.#commit('PAUSED', clock, null, this.#statistics, this.#history);
      }
      if (cmd.type === 'RESUME') {
        if (s.status === 'RUNNING') return deepFreeze({ status: 'NO_OP' });
        requireRule(s.status === 'PAUSED', 'INVALID_PHASE', '当前不在暂停状态');
        return this.#commit('RUNNING', clock, null, this.#statistics, this.#history);
      }
      requireRule(s.status === 'RUNNING', 'INVALID_PHASE', '请先开始或继续游戏');
      if (cmd.type === 'USE_ASSISTANCE') {
        requireRule(
          assistanceAllowed(this.config.ruleMode, cmd.assistance),
          'ASSISTANCE_DISABLED',
          '当前规则不允许此辅助',
        );
        const stats = deepFreeze({
          ...this.#statistics,
          assistance: {
            ...this.#statistics.assistance,
            [cmd.assistance]: this.#statistics.assistance[cmd.assistance] + 1,
          },
        });
        return this.#commit('RUNNING', clock, null, stats, this.#history);
      }
      if (cmd.type === 'UNDO') {
        const last = this.#history.at(-1);
        requireRule(last, 'NO_UNDO_HISTORY', '当前没有可撤销的操作');
        const stats = deepFreeze({ ...this.#statistics, undos: this.#statistics.undos + 1 });
        return this.#commit('RUNNING', clock, last.inversePatch, stats, this.#history.slice(0, -1));
      }
      const tx = geometryTransactionV3(
        this.#index,
        geometry(s),
        cmd as GeometryCommandV3,
        this.config,
      );
      if (!tx) return deepFreeze({ status: 'NO_OP' });
      const stats: StatisticsV3 = deepFreeze({
        ...this.#statistics,
        moves: this.#statistics.moves + 1,
        merges: this.#statistics.merges + tx.mergeCount,
        assistance:
          cmd.type === 'ORGANIZE_PIECES'
            ? { ...this.#statistics.assistance, organize: this.#statistics.assistance.organize + 1 }
            : this.#statistics.assistance,
      });
      const history = deepFreeze(
        [
          ...this.#history,
          {
            sequence: s.sequence + 1,
            command: cmd as GeometryCommandV3,
            forwardPatch: tx.forward,
            inversePatch: tx.inverse,
          },
        ].slice(-50),
      );
      const status = gameProgress(this.definition, tx.groups, tx.tray, this.config.playMode)
        .completed
        ? 'COMPLETED'
        : 'RUNNING';
      return this.#commit(status, clock, tx.forward, stats, history);
    } catch (error) {
      const code =
        error instanceof Error && 'code' in error && typeof error.code === 'string'
          ? error.code
          : 'INVALID_INPUT';
      return deepFreeze({
        status: 'REJECTED',
        code,
        message: error instanceof Error ? error.message : '非法输入',
      });
    }
  }
  restore(input: unknown): void {
    requireRule(!this.#disposed && !this.#notifying, 'DISPOSED', '不可恢复当前实例');
    requireRule(
      this.#state.status !== 'COMPLETED' && this.#state.status !== 'TIMED_OUT',
      'GAME_COMPLETED',
      '终态不可回滚',
    );
    const snapshot = readSnapshotV3(input, this.config, this.definition);
    this.#index = new GeometryIndexV3(this.definition, snapshot.state.groups);
    this.#state = snapshot.state;
    this.#history = snapshot.history;
    this.#statistics = snapshot.statistics;
    this.#emit({ type: 'STATE_RESTORED' });
  }
  assertInvariants(): void {
    validateGeometryV3(this.#index, this.#state.tray, this.#state.workspace, this.config);
    ensure(
      (this.#state.status === 'COMPLETED') === this.getSummary().progress.completed,
      'Completion mismatch',
    );
  }
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#listeners.clear();
  }
}
export function applyPatchV3(s: StateV3, p: PatchV3): StateV3 {
  ensure(
    s.revision === p.fromRevision &&
      BigInt(p.revision) === BigInt(s.revision) + 1n &&
      p.sequence === s.sequence + 1,
    'Patch revision gap',
    'INVALID_STATE',
  );
  return deepFreeze({
    ...s,
    revision: p.revision,
    sequence: p.sequence,
    status: p.status,
    clock: p.clock,
    groups: p.geometry ? applyDeltaV3(s.groups, p.geometry) : s.groups,
    tray: p.geometry?.tray ?? s.tray,
    workspace: p.geometry?.workspace ?? s.workspace,
    randomState: p.geometry?.randomState ?? s.randomState,
  });
}

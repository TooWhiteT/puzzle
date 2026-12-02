import { canonicalize, cloneDto, domainHash, parseCoreJson } from './canonical.js';
import {
  assertBounds,
  assertPoint,
  CoreError,
  deepFreeze,
  ensure,
  integer,
  MAX_REVISION,
  MAX_SEQUENCE,
  record,
  VERSIONS,
} from './model.js';
import type {
  GeometryDelta,
  HistoryEntry,
  MoveGroupCommand,
  PieceGroup,
  PuzzleCommand,
  PuzzleConfig,
  PuzzleDefinition,
  PuzzleSnapshot,
  PuzzleState,
  Statistics,
} from './model.js';
import { AdjacencyGraph } from './geometry.js';
import { applyGeometry, GroupRegistry, validateGeometryState } from './state.js';
import { moveTransaction } from './transaction.js';

export function readCommand(input: unknown): PuzzleCommand {
  const value = cloneDto(input);
  ensure(typeof value === 'object' && value !== null, 'Invalid command');
  const type = (value as Record<string, unknown>).type;
  if (type === 'UNDO') {
    record(value, ['type'], 'UNDO');
    return { type: 'UNDO' };
  }
  ensure(type === 'MOVE_GROUP', 'Unsupported command', 'UNSUPPORTED_MODE');
  record(value, ['type', 'groupId', 'targetOffset'], 'MOVE_GROUP');
  integer(value.groupId, 1, 1000, 'group ID');
  assertPoint(value.targetOffset);
  return deepFreeze({
    type: 'MOVE_GROUP',
    groupId: value.groupId,
    targetOffset: { ...value.targetOffset },
  });
}
export function assertGroup(value: unknown): asserts value is PieceGroup {
  record(value, ['id', 'pieceIds', 'offset', 'anchored'], 'group');
  integer(value.id, 1, 1000, 'group ID');
  assertPoint(value.offset);
  ensure(value.anchored === false, 'M1 has no anchored groups', 'UNSUPPORTED_MODE');
  ensure(
    Array.isArray(value.pieceIds) && value.pieceIds.length > 0 && value.pieceIds.length <= 1000,
    'Invalid group members',
  );
  value.pieceIds.forEach((id) => integer(id, 1, 1000, 'piece ID'));
  ensure(
    new Set(value.pieceIds).size === value.pieceIds.length,
    'Duplicate member',
    'INVALID_STATE',
  );
}
function assertDelta(value: unknown): asserts value is GeometryDelta {
  record(value, ['upsertGroups', 'removedGroupIds', 'workspace', 'status'], 'geometry delta');
  ensure(
    Array.isArray(value.upsertGroups) && value.upsertGroups.length <= 1000,
    'Invalid upsert groups',
  );
  value.upsertGroups.forEach(assertGroup);
  ensure(
    Array.isArray(value.removedGroupIds) && value.removedGroupIds.length <= 1000,
    'Invalid removed groups',
  );
  value.removedGroupIds.forEach((id) => integer(id, 1, 1000, 'removed group ID'));
  ensure(
    new Set(value.upsertGroups.map((group) => (group as PieceGroup).id)).size ===
      value.upsertGroups.length &&
      new Set(value.removedGroupIds).size === value.removedGroupIds.length,
    'Duplicate delta group ID',
    'INVALID_HISTORY',
  );
  assertBounds(value.workspace);
  ensure(value.status === 'ACTIVE' || value.status === 'COMPLETED', 'Invalid delta status');
}
function assertHistory(value: unknown): asserts value is readonly HistoryEntry[] {
  ensure(Array.isArray(value) && value.length <= 50, 'Invalid history depth', 'INVALID_HISTORY');
  let previous = 0;
  for (const entry of value) {
    record(entry, ['sequence', 'command', 'forwardPatch', 'inversePatch'], 'history entry');
    integer(entry.sequence, previous + 1, MAX_SEQUENCE, 'history sequence');
    previous = entry.sequence;
    const command = readCommand(entry.command);
    ensure(command.type === 'MOVE_GROUP', 'UNDO cannot be a history entry', 'INVALID_HISTORY');
    assertDelta(entry.forwardPatch);
    assertDelta(entry.inversePatch);
  }
}
function normalizeGroups(groups: readonly PieceGroup[]): readonly PieceGroup[] {
  return [...groups]
    .sort((a, b) => a.id - b.id)
    .map((group) => ({ ...group, pieceIds: [...group.pieceIds].sort((a, b) => a - b) }));
}
function normalizeDelta(delta: GeometryDelta): GeometryDelta {
  return {
    ...delta,
    upsertGroups: normalizeGroups(delta.upsertGroups),
    removedGroupIds: [...delta.removedGroupIds].sort((a, b) => a - b),
  };
}
export function normalizedHistory(history: readonly HistoryEntry[]): readonly HistoryEntry[] {
  return history.map((entry) => ({
    ...entry,
    forwardPatch: normalizeDelta(entry.forwardPatch),
    inversePatch: normalizeDelta(entry.inversePatch),
  }));
}
export function normalizedState(state: PuzzleState): PuzzleState {
  return { ...state, groups: normalizeGroups(state.groups) };
}
export function statePayload(snapshot: Omit<PuzzleSnapshot, 'stateHash'>): unknown {
  return {
    protocolVersion: snapshot.protocolVersion,
    snapshotVersion: snapshot.snapshotVersion,
    hashVersion: snapshot.hashVersion,
    definitionHash: snapshot.definitionHash,
    configHash: snapshot.configHash,
    state: normalizedState(snapshot.state),
    historyHash: snapshot.historyHash,
  };
}
export function createSnapshot(
  definitionHash: string,
  configHash: string,
  state: PuzzleState,
  history: readonly HistoryEntry[],
  statistics: Statistics,
): PuzzleSnapshot {
  const normalized = normalizedHistory(history);
  const data: Omit<PuzzleSnapshot, 'stateHash'> = {
    protocolVersion: 1,
    snapshotVersion: 1,
    hashVersion: VERSIONS.hashVersion,
    definitionHash,
    configHash,
    state: normalizedState(state),
    history: normalized,
    statistics,
    historyHash: domainHash('history', normalized),
  };
  return deepFreeze({ ...data, stateHash: domainHash('state', statePayload(data)) });
}
function assertState(value: unknown): asserts value is PuzzleState {
  record(
    value,
    ['revision', 'sequence', 'status', 'groups', 'tray', 'workspace', 'randomState'],
    'state',
  );
  ensure(
    typeof value.revision === 'string' &&
      /^(0|[1-9][0-9]{0,18})$/.test(value.revision) &&
      BigInt(value.revision) <= MAX_REVISION,
    'Invalid revision',
  );
  integer(value.sequence, 0, MAX_SEQUENCE, 'sequence');
  ensure(value.status === 'ACTIVE' || value.status === 'COMPLETED', 'Invalid state status');
  ensure(
    Array.isArray(value.groups) && value.groups.length >= 1 && value.groups.length <= 1000,
    'Invalid groups',
  );
  value.groups.forEach(assertGroup);
  ensure(Array.isArray(value.tray) && value.tray.length <= 1000, 'Invalid tray');
  value.tray.forEach((id) => integer(id, 1, 1000, 'tray ID'));
  assertBounds(value.workspace);
  ensure(
    value.randomState === null,
    'M1 does not consume gameplay random state',
    'UNSUPPORTED_MODE',
  );
}
/** Restore verifies the entire retained inverse/forward chain against the actual TS transaction. */
function verifyHistory(
  snapshot: PuzzleSnapshot,
  config: PuzzleConfig,
  definition: PuzzleDefinition,
  graph: AdjacencyGraph,
): void {
  let registry = new GroupRegistry(graph, snapshot.state.groups, definition.actualPieceCount);
  let workspace = snapshot.state.workspace;
  let status = snapshot.state.status;
  for (let index = snapshot.history.length - 1; index >= 0; index -= 1) {
    const entry = snapshot.history[index];
    ensure(entry, 'Missing history entry', 'INVALID_HISTORY');
    ensure(
      entry.sequence <= snapshot.state.sequence &&
        !snapshot.state.tray.includes(entry.command.groupId),
      'Invalid historical command',
      'INVALID_HISTORY',
    );
    const beforeGroups = applyGeometry(registry.groups(), entry.inversePatch);
    const before = new GroupRegistry(graph, beforeGroups, definition.actualPieceCount);
    validateGeometryState(
      before,
      entry.inversePatch.workspace,
      snapshot.state.tray,
      entry.inversePatch.status,
      definition,
    );
    ensure(
      entry.inversePatch.status === 'ACTIVE',
      'History starts from terminal state',
      'INVALID_HISTORY',
    );
    const result = moveTransaction(
      before,
      entry.inversePatch.workspace,
      snapshot.state.tray,
      entry.command,
      config,
      definition,
    );
    ensure(
      result &&
        canonicalize(result.forward) === canonicalize(entry.forwardPatch) &&
        canonicalize(result.inverse) === canonicalize(entry.inversePatch),
      'History transaction mismatch',
      'INVALID_HISTORY',
    );
    ensure(
      canonicalize(result.registry.groups()) === canonicalize(registry.groups()) &&
        canonicalize(result.forward.workspace) === canonicalize(workspace) &&
        result.forward.status === status,
      'History chain mismatch',
      'INVALID_HISTORY',
    );
    registry = before;
    workspace = entry.inversePatch.workspace;
    status = entry.inversePatch.status;
  }
}
export function readSnapshot(
  input: unknown,
  config: PuzzleConfig,
  definition: PuzzleDefinition,
): PuzzleSnapshot {
  const value: unknown = typeof input === 'string' ? parseCoreJson(input) : cloneDto(input);
  record(
    value,
    [
      'protocolVersion',
      'snapshotVersion',
      'hashVersion',
      'definitionHash',
      'configHash',
      'state',
      'history',
      'statistics',
      'historyHash',
      'stateHash',
    ],
    'snapshot',
  );
  ensure(
    value.protocolVersion === 1 &&
      value.snapshotVersion === 1 &&
      value.hashVersion === VERSIONS.hashVersion,
    'Unsupported snapshot version',
    'UNSUPPORTED_VERSION',
  );
  ensure(
    value.definitionHash === definition.definitionHash &&
      value.configHash === domainHash('config', config),
    'Snapshot definition/config mismatch',
    'HASH_MISMATCH',
  );
  assertState(value.state);
  assertHistory(value.history);
  record(value.statistics, ['moves', 'undos', 'merges'], 'statistics');
  integer(value.statistics.moves, 0, MAX_SEQUENCE, 'move count');
  integer(value.statistics.undos, 0, MAX_SEQUENCE, 'undo count');
  integer(value.statistics.merges, 0, Number.MAX_SAFE_INTEGER, 'merge count');
  ensure(
    value.statistics.moves + value.statistics.undos === value.state.sequence &&
      value.statistics.undos <= value.statistics.moves &&
      value.statistics.moves - value.statistics.undos >= value.history.length,
    'Inconsistent statistics',
    'INVALID_STATE',
  );
  ensure(
    value.statistics.merges >= definition.actualPieceCount - value.state.groups.length,
    'Inconsistent merge statistics',
    'INVALID_STATE',
  );
  const snapshot = createSnapshot(
    definition.definitionHash,
    value.configHash as string,
    value.state,
    value.history,
    value.statistics as unknown as Statistics,
  );
  ensure(
    snapshot.historyHash === value.historyHash && snapshot.stateHash === value.stateHash,
    'Snapshot hash mismatch',
    'HASH_MISMATCH',
  );
  const graph = new AdjacencyGraph(definition);
  const registry = new GroupRegistry(graph, snapshot.state.groups, definition.actualPieceCount);
  validateGeometryState(
    registry,
    snapshot.state.workspace,
    snapshot.state.tray,
    snapshot.state.status,
    definition,
  );
  if (snapshot.state.status === 'COMPLETED') {
    const last = snapshot.history.at(-1);
    ensure(
      last && last.sequence === snapshot.state.sequence && last.forwardPatch.status === 'COMPLETED',
      'Missing completion transaction',
      'INVALID_HISTORY',
    );
  }
  try {
    verifyHistory(snapshot, config, definition, graph);
  } catch (error) {
    if (error instanceof CoreError)
      throw new CoreError('INVALID_HISTORY', 'Invalid retained undo history');
    throw error;
  }
  return deepFreeze(snapshot);
}
export function serializeSnapshot(snapshot: PuzzleSnapshot): string {
  return canonicalize(snapshot);
}
export function moveCommand(command: PuzzleCommand): MoveGroupCommand {
  ensure(command.type === 'MOVE_GROUP', 'Expected move command');
  return command;
}

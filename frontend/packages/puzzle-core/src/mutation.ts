import { deepFreeze, ensure } from './model.js';
import type {
  Bounds,
  GeometryDelta,
  PuzzleConfig,
  PuzzleDefinition,
  UndoableCommand,
} from './model.js';
import type { GroupRegistry } from './state.js';
import { moveTransaction } from './transaction.js';
import type { MoveTransaction } from './transaction.js';

export interface MutationTransaction extends MoveTransaction {
  readonly tray: readonly number[];
}
/** v1 retains byte-identical move deltas; only v2 has atomic tray transfers. */
export function commandTransaction(
  registry: GroupRegistry,
  workspace: Bounds,
  tray: readonly number[],
  command: UndoableCommand,
  config: PuzzleConfig,
  definition: PuzzleDefinition,
): MutationTransaction | null {
  const wrap = (result: MoveTransaction, nextTray: readonly number[]): MutationTransaction => {
    const withTray = (delta: GeometryDelta, values: readonly number[]) =>
      config.protocolVersion === 2 ? deepFreeze({ ...delta, tray: [...values] }) : delta;
    return {
      ...result,
      forward: withTray(result.forward, nextTray),
      inverse: withTray(result.inverse, tray),
      tray: nextTray,
    };
  };
  if (command.type === 'MOVE_GROUP') {
    const group = registry.get(command.groupId);
    ensure(!group.pieceIds.some((id) => tray.includes(id)), 'Group is in tray', 'GROUP_IN_TRAY');
    const result = moveTransaction(registry, workspace, tray, command, config, definition);
    return result ? wrap(result, tray) : null;
  }
  ensure(config.protocolVersion === 2, 'Tray commands require v2', 'UNSUPPORTED_VERSION');
  const group = registry.get(registry.membership(command.pieceId));
  ensure(group.pieceIds.length === 1, 'Only single pieces may enter the tray', 'ONLY_SINGLE_PIECE');
  if (command.type === 'RETURN_TO_TRAY') {
    if (tray.includes(command.pieceId)) return null;
    const geometry: GeometryDelta = deepFreeze({
      upsertGroups: [group],
      removedGroupIds: [],
      workspace,
      status: 'ACTIVE',
    });
    return wrap(
      { registry, forward: geometry, inverse: geometry, groupId: group.id, mergeCount: 0 },
      deepFreeze([...tray, command.pieceId]),
    );
  }
  ensure(tray.includes(command.pieceId), 'Piece is not in tray', 'PIECE_NOT_IN_TRAY');
  const nextTray = deepFreeze(tray.filter((id) => id !== command.pieceId));
  const result = moveTransaction(
    registry,
    workspace,
    nextTray,
    { type: 'MOVE_GROUP', groupId: group.id, targetOffset: command.targetOffset },
    config,
    definition,
  );
  // Removing a tray membership is effective even if the offset stays identical.
  const unchanged: GeometryDelta = deepFreeze({
    upsertGroups: [group],
    removedGroupIds: [],
    workspace,
    status: 'ACTIVE',
  });
  return wrap(
    result ?? {
      registry,
      forward: unchanged,
      inverse: unchanged,
      groupId: group.id,
      mergeCount: 0,
    },
    nextTray,
  );
}

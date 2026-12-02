import { deepFreeze } from './model.js';
import type {
  Bounds,
  GeometryDelta,
  MoveGroupCommand,
  PieceGroup,
  PuzzleConfig,
  PuzzleDefinition,
} from './model.js';
import { contains, translate } from './geometry.js';
import { clampOffset, expandWorkspace, maximumWorkspace, sameBounds, samePoint } from './state.js';
import type { GroupRegistry } from './state.js';

export interface MoveTransaction {
  readonly registry: GroupRegistry;
  readonly forward: GeometryDelta;
  readonly inverse: GeometryDelta;
  readonly groupId: number;
  readonly mergeCount: number;
}
export function moveTransaction(
  registry: GroupRegistry,
  workspace: Bounds,
  tray: readonly number[],
  command: MoveGroupCommand,
  config: PuzzleConfig,
  definition: PuzzleDefinition,
): MoveTransaction | null {
  const moving = registry.get(command.groupId);
  const stage = registry.fork();
  const maximum = maximumWorkspace(definition);
  const offset = clampOffset(registry.baseBounds(moving.id), command.targetOffset, maximum);
  const traySet = new Set(tray);
  const candidates = registry
    .neighbors(moving.id)
    .map((neighbor) => {
      const group = registry.get(neighbor.groupId);
      const dx = offset.x - group.offset.x;
      const dy = offset.y - group.offset.y;
      return { group, sharedEdges: neighbor.sharedEdgeCount, distance2: dx * dx + dy * dy };
    })
    .filter(
      ({ group, distance2 }) =>
        !group.pieceIds.some((id) => traySet.has(id)) &&
        distance2 <= config.snapDistanceFp * config.snapDistanceFp &&
        contains(maximum, translate(registry.baseBounds(moving.id), group.offset)),
    )
    .sort(
      (a, b) =>
        Number(b.group.anchored) - Number(a.group.anchored) ||
        a.distance2 - b.distance2 ||
        b.sharedEdges - a.sharedEdges ||
        b.group.pieceIds.length - a.group.pieceIds.length ||
        a.group.id - b.group.id,
    );
  const selected = candidates[0];
  const targetOffset = selected?.group.offset ?? offset;
  stage.move(moving.id, targetOffset);
  let groupId = moving.id;
  const originals = new Map<number, PieceGroup>([[moving.id, moving]]);
  if (selected) {
    originals.set(selected.group.id, selected.group);
    const order = [moving.id, selected.group.id];
    const frontier = new Set<number>();
    const discover = (id: number) => {
      for (const neighbor of registry.neighbors(id)) {
        const group = registry.get(neighbor.groupId);
        if (
          !originals.has(group.id) &&
          samePoint(group.offset, targetOffset) &&
          !group.pieceIds.some((pieceId) => traySet.has(pieceId))
        )
          frontier.add(group.id);
      }
    };
    discover(moving.id);
    discover(selected.group.id);
    while (frontier.size > 0) {
      const nextId = Math.min(...frontier);
      frontier.delete(nextId);
      if (originals.has(nextId)) continue;
      originals.set(nextId, registry.get(nextId));
      order.push(nextId);
      discover(nextId);
    }
    groupId = stage.mergeOrdered(order, targetOffset);
  }
  const nextWorkspace = expandWorkspace(workspace, stage.bounds(groupId), definition);
  if (
    originals.size === 1 &&
    samePoint(moving.offset, targetOffset) &&
    sameBounds(workspace, nextWorkspace)
  )
    return null;
  const forward: GeometryDelta = deepFreeze({
    upsertGroups: [stage.get(groupId)],
    removedGroupIds: [...originals.keys()].filter((id) => id !== groupId).sort((a, b) => a - b),
    workspace: nextWorkspace,
    status: stage.size === 1 && tray.length === 0 ? 'COMPLETED' : 'ACTIVE',
  });
  const inverse: GeometryDelta = deepFreeze({
    upsertGroups: [...originals.values()].sort((a, b) => a.id - b.id),
    removedGroupIds: [],
    workspace,
    status: 'ACTIVE',
  });
  return { registry: stage, forward, inverse, groupId, mergeCount: originals.size - 1 };
}

import { assertBounds, assertPoint, deepFreeze, ensure, integer } from '../model.js';
import type { Bounds, Point } from '../model.js';
import { Xoshiro128 } from '../random.js';
import { expandedV3, gridLayout, groupBounds, inBounds, maximumV3, translated } from './layout.js';
import type { ConfigV3, DeltaV3, GameDefinition, GeometryCommandV3, GroupV3 } from './types.js';

export class RuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RuleError';
  }
}
export function requireRule(condition: unknown, code: string, message: string): asserts condition {
  if (!condition) throw new RuleError(code, message);
}
export class GeometryIndexV3 {
  readonly groups: readonly GroupV3[];
  readonly #byId: Map<number, GroupV3>;
  readonly #base = new Map<number, Bounds>();
  readonly #member: Uint16Array;
  readonly #neighbors = new Map<number, { groupId: number; sharedEdgeCount: number }[]>();
  constructor(
    readonly definition: GameDefinition,
    groups: readonly GroupV3[],
  ) {
    this.groups = deepFreeze([...groups].sort((a, b) => a.id - b.id));
    this.#byId = new Map();
    this.#member = new Uint16Array(definition.actualPieceCount + 1);
    const pieceNeighbors = new Map(definition.pieces.map((p) => [p.id, p.neighborIds]));
    for (const g of this.groups) {
      integer(g.id, 1, definition.actualPieceCount, 'group id');
      assertPoint(g.offset);
      ensure(
        typeof g.anchored === 'boolean' && !this.#byId.has(g.id),
        'Invalid group',
        'INVALID_STATE',
      );
      ensure(
        g.pieceIds.length > 0 &&
          g.pieceIds.includes(g.id) &&
          g.pieceIds.every((id, i) => i === 0 || id > (g.pieceIds[i - 1] ?? 0)),
        'Invalid group members',
        'INVALID_STATE',
      );
      for (const id of g.pieceIds) {
        integer(id, 1, definition.actualPieceCount, 'membership');
        ensure(!this.#member[id], 'Duplicate membership', 'INVALID_STATE');
        this.#member[id] = g.id;
      }
      const first = g.pieceIds[0];
      ensure(first !== undefined, 'Empty group');
      const members = new Set(g.pieceIds),
        visited = new Set([first]),
        queue = [first];
      for (let i = 0; i < queue.length; i++)
        for (const n of pieceNeighbors.get(queue[i] ?? 0) ?? [])
          if (members.has(n) && !visited.has(n)) {
            visited.add(n);
            queue.push(n);
          }
      ensure(visited.size === g.pieceIds.length, 'Disconnected group', 'INVALID_STATE');
      ensure(
        !g.anchored || (g.offset.x === 0 && g.offset.y === 0),
        'Anchored group has nonzero offset',
        'INVALID_STATE',
      );
      this.#byId.set(g.id, g);
      this.#base.set(g.id, groupBounds(g, definition));
    }
    for (let id = 1; id <= definition.actualPieceCount; id++)
      ensure(this.#member[id], 'Missing membership', 'INVALID_STATE');
    const counts = new Map<number, Map<number, number>>();
    for (const e of definition.sharedEdges) {
      if (e.pieceB === null) continue;
      const a = this.member(e.pieceA),
        b = this.member(e.pieceB);
      if (a === b) continue;
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        ensure(x !== undefined && y !== undefined, 'Missing neighbor');
        const map = counts.get(x) ?? new Map<number, number>();
        map.set(y, (map.get(y) ?? 0) + 1);
        counts.set(x, map);
      }
    }
    for (const [id, map] of counts)
      this.#neighbors.set(
        id,
        [...map]
          .sort(([a], [b]) => a - b)
          .map(([groupId, sharedEdgeCount]) => ({ groupId, sharedEdgeCount })),
      );
  }
  get(id: number): GroupV3 {
    const g = this.#byId.get(id);
    requireRule(g, 'UNKNOWN_GROUP', '未知拼块组');
    return g;
  }
  member(id: number): number {
    integer(id, 1, this.definition.actualPieceCount, 'piece id');
    return this.#member[id] ?? 0;
  }
  base(id: number): Bounds {
    const b = this.#base.get(id);
    ensure(b, 'Missing group bounds');
    return b;
  }
  bounds(id: number): Bounds {
    return translated(this.base(id), this.get(id).offset);
  }
  neighbors(id: number) {
    return this.#neighbors.get(id) ?? [];
  }
}
export function validateGeometryV3(
  index: GeometryIndexV3,
  tray: readonly number[],
  workspace: Bounds,
  config: ConfigV3,
): void {
  assertBounds(workspace);
  const d = index.definition;
  ensure(
    inBounds(maximumV3(d), workspace) &&
      inBounds(workspace, { minX: 0, minY: 0, maxX: d.logicalWidth, maxY: d.logicalHeight }),
    'Invalid workspace',
    'INVALID_STATE',
  );
  ensure(new Set(tray).size === tray.length, 'Duplicate tray membership', 'INVALID_STATE');
  const traySet = new Set(tray);
  for (const id of tray) {
    const g = index.get(index.member(id));
    ensure(
      g.pieceIds.length === 1 && !g.anchored,
      'Only unlocked singles in tray',
      'INVALID_STATE',
    );
  }
  for (const g of index.groups) {
    ensure(config.playMode !== 'free' || !g.anchored, 'Free mode cannot lock', 'INVALID_STATE');
    ensure(
      config.playMode !== 'fixed' || g.pieceIds.length === 1,
      'Fixed mode cannot merge',
      'INVALID_STATE',
    );
    const bounds = index.bounds(g.id);
    assertBounds(bounds);
    if (!traySet.has(g.pieceIds[0] ?? 0) || g.pieceIds.length > 1)
      ensure(inBounds(workspace, bounds), 'Desktop group outside workspace', 'INVALID_STATE');
  }
}
export interface GeometryV3 {
  readonly groups: readonly GroupV3[];
  readonly tray: readonly number[];
  readonly workspace: Bounds;
  readonly randomState: string;
}
export interface TransactionV3 extends GeometryV3 {
  readonly forward: DeltaV3;
  readonly inverse: DeltaV3;
  readonly mergeCount: number;
}
const sameOffset = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const sameBounds = (a: Bounds, b: Bounds) =>
  a.minX === b.minX && a.minY === b.minY && a.maxX === b.maxX && a.maxY === b.maxY;
export function applyDeltaV3(groups: readonly GroupV3[], delta: DeltaV3): readonly GroupV3[] {
  const map = new Map(groups.map((g) => [g.id, g]));
  for (const id of delta.removedGroupIds) {
    ensure(map.has(id), 'Removing unknown group', 'INVALID_HISTORY');
    map.delete(id);
  }
  for (const g of delta.upsertGroups) map.set(g.id, g);
  return deepFreeze([...map.values()].sort((a, b) => a.id - b.id));
}
export function geometryTransactionV3(
  index: GeometryIndexV3,
  before: GeometryV3,
  cmd: GeometryCommandV3,
  c: ConfigV3,
): TransactionV3 | null {
  const d = index.definition,
    max = maximumV3(d),
    map = new Map(before.groups.map((g) => [g.id, g]));
  let tray = before.tray,
    workspace = before.workspace,
    randomState = before.randomState,
    mergeCount = 0;
  const originals = new Map<number, GroupV3>(),
    upserts = new Map<number, GroupV3>();
  if (cmd.type === 'ORGANIZE_PIECES') {
    const groups = index.groups.filter((g) => !g.anchored && !tray.includes(g.pieceIds[0] ?? 0));
    if (!groups.length) return null;
    const rng = new Xoshiro128(before.randomState),
      positions = gridLayout(
        groups,
        d,
        rng,
        index.groups.filter((g) => g.anchored).map((g) => index.bounds(g.id)),
      );
    for (const p of positions) {
      const g = index.get(p.groupId);
      if (!sameOffset(g.offset, p.offset)) {
        originals.set(g.id, g);
        const next = deepFreeze({ ...g, offset: p.offset });
        map.set(g.id, next);
        upserts.set(g.id, next);
        workspace = expandedV3(workspace, translated(index.base(g.id), p.offset), d);
      }
    }
    randomState = rng.getState();
  } else {
    const group =
      cmd.type === 'MOVE_GROUP' ? index.get(cmd.groupId) : index.get(index.member(cmd.pieceId));
    requireRule(!group.anchored, 'LOCKED_GROUP', '已锁定的拼块不能移动或放回托盘');
    if (cmd.type !== 'MOVE_GROUP')
      requireRule(group.pieceIds.length === 1, 'ONLY_SINGLE_PIECE', '只有未合并单块可以取放托盘');
    originals.set(group.id, group);
    if (cmd.type === 'RETURN_TO_TRAY') {
      if (tray.includes(cmd.pieceId)) return null;
      tray = deepFreeze([...tray, cmd.pieceId]);
      upserts.set(group.id, group);
    } else {
      if (cmd.type === 'PLACE_FROM_TRAY') {
        requireRule(tray.includes(cmd.pieceId), 'PIECE_NOT_IN_TRAY', '目标拼块不在托盘');
        tray = deepFreeze(tray.filter((id) => id !== cmd.pieceId));
      } else
        requireRule(
          !group.pieceIds.some((id) => tray.includes(id)),
          'GROUP_IN_TRAY',
          '请先从托盘取出拼块',
        );
      const base = index.base(group.id),
        offset = {
          x: Math.max(max.minX - base.minX, Math.min(max.maxX - base.maxX, cmd.targetOffset.x)),
          y: Math.max(max.minY - base.minY, Math.min(max.maxY - base.maxY, cmd.targetOffset.y)),
        };
      const r2 = c.snapDistanceFp * c.snapDistanceFp;
      const board = c.playMode !== 'free' && offset.x * offset.x + offset.y * offset.y <= r2;
      const candidates =
        c.playMode === 'fixed'
          ? []
          : index
              .neighbors(group.id)
              .map((n) => ({
                group: index.get(n.groupId),
                sharedEdges: n.sharedEdgeCount,
                distance2:
                  (offset.x - index.get(n.groupId).offset.x) ** 2 +
                  (offset.y - index.get(n.groupId).offset.y) ** 2,
              }))
              .filter(
                (n) =>
                  n.distance2 <= r2 &&
                  !n.group.pieceIds.some((id) => tray.includes(id)) &&
                  inBounds(max, translated(base, n.group.offset)),
              )
              .sort(
                (a, b) =>
                  Number(b.group.anchored) - Number(a.group.anchored) ||
                  a.distance2 - b.distance2 ||
                  b.sharedEdges - a.sharedEdges ||
                  b.group.pieceIds.length - a.group.pieceIds.length ||
                  a.group.id - b.group.id,
              );
      const target = board ? undefined : candidates[0]?.group,
        finalOffset = board ? { x: 0, y: 0 } : (target?.offset ?? offset);
      const order = [group.id];
      if (target) order.push(target.id);
      if (c.playMode !== 'fixed' && (board || target)) {
        const selected = new Set(order),
          frontier = new Set<number>();
        const discover = (id: number) => {
          for (const n of index.neighbors(id)) {
            const other = index.get(n.groupId);
            if (
              !selected.has(other.id) &&
              sameOffset(other.offset, finalOffset) &&
              !other.pieceIds.some((p) => tray.includes(p))
            )
              frontier.add(other.id);
          }
        };
        for (const id of order) discover(id);
        while (frontier.size) {
          const id = Math.min(...frontier);
          frontier.delete(id);
          if (selected.has(id)) continue;
          selected.add(id);
          order.push(id);
          discover(id);
        }
      }
      let survivor = group.id,
        size = group.pieceIds.length;
      const members: number[] = [];
      let anchored = board;
      for (const [i, id] of order.entries()) {
        const g = index.get(id);
        originals.set(id, g);
        members.push(...g.pieceIds);
        anchored ||= g.anchored;
        if (i > 0) {
          if (g.pieceIds.length > size || (g.pieceIds.length === size && g.id < survivor))
            survivor = g.id;
          size += g.pieceIds.length;
        }
        map.delete(id);
      }
      mergeCount = order.length - 1;
      const merged: GroupV3 = deepFreeze({
        id: survivor,
        pieceIds: members.sort((a, b) => a - b),
        offset: finalOffset,
        anchored,
      });
      map.set(survivor, merged);
      upserts.set(survivor, merged);
      workspace = expandedV3(workspace, translated(groupBounds(merged, d), finalOffset), d);
      if (
        mergeCount === 0 &&
        sameOffset(group.offset, finalOffset) &&
        group.anchored === anchored &&
        tray === before.tray &&
        sameBounds(workspace, before.workspace)
      )
        return null;
    }
  }
  if (
    !upserts.size &&
    randomState === before.randomState &&
    sameBounds(workspace, before.workspace) &&
    tray === before.tray
  )
    return null;
  const groups = deepFreeze([...map.values()].sort((a, b) => a.id - b.id));
  const removed = [...originals.keys()].filter((id) => !map.has(id)).sort((a, b) => a - b);
  const inverseRemoved = [...upserts.keys()]
    .filter((id) => !originals.has(id))
    .sort((a, b) => a - b);
  const forward: DeltaV3 = deepFreeze({
    upsertGroups: [...upserts.values()].sort((a, b) => a.id - b.id),
    removedGroupIds: removed,
    workspace,
    tray,
    randomState,
  });
  const inverse: DeltaV3 = deepFreeze({
    upsertGroups: [...originals.values()].sort((a, b) => a.id - b.id),
    removedGroupIds: inverseRemoved,
    workspace: before.workspace,
    tray: before.tray,
    randomState: before.randomState,
  });
  const next = new GeometryIndexV3(d, groups);
  validateGeometryV3(next, tray, workspace, c);
  return { groups, tray, workspace, randomState, mergeCount, forward, inverse };
}

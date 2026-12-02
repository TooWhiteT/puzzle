import { assertBounds, assertPoint, deepFreeze, ensure, integer } from './model.js';
import type {
  Bounds,
  GeometryDelta,
  PieceGroup,
  Point,
  Progress,
  PuzzleDefinition,
  PuzzleState,
  StatePatch,
} from './model.js';
import { contains, originalBounds, translate, union } from './geometry.js';
import type { AdjacencyGraph } from './geometry.js';

export function maximumWorkspace(definition: PuzzleDefinition): Bounds {
  const minX = Math.floor((-7 * definition.logicalWidth) / 2);
  const minY = Math.floor((-7 * definition.logicalHeight) / 2);
  return deepFreeze({
    minX,
    minY,
    maxX: minX + 8 * definition.logicalWidth,
    maxY: minY + 8 * definition.logicalHeight,
  });
}
export function boardBounds(definition: PuzzleDefinition): Bounds {
  return { minX: 0, minY: 0, maxX: definition.logicalWidth, maxY: definition.logicalHeight };
}
export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}
export function sameBounds(a: Bounds, b: Bounds): boolean {
  return a.minX === b.minX && a.minY === b.minY && a.maxX === b.maxX && a.maxY === b.maxY;
}
export function clampOffset(base: Bounds, requested: Point, maximum: Bounds): Point {
  return {
    x: Math.max(maximum.minX - base.minX, Math.min(maximum.maxX - base.maxX, requested.x)),
    y: Math.max(maximum.minY - base.minY, Math.min(maximum.maxY - base.maxY, requested.y)),
  };
}
export function expandWorkspace(
  current: Bounds,
  bounds: Bounds,
  definition: PuzzleDefinition,
): Bounds {
  const maximum = maximumWorkspace(definition);
  ensure(contains(maximum, bounds), 'Group exceeds maximum workspace', 'INVALID_STATE');
  const stepX = Math.ceil(definition.logicalWidth / 4);
  const stepY = Math.ceil(definition.logicalHeight / 4);
  return deepFreeze({
    minX: Math.max(
      maximum.minX,
      current.minX - Math.ceil(Math.max(0, current.minX - bounds.minX) / stepX) * stepX,
    ),
    maxX: Math.min(
      maximum.maxX,
      current.maxX + Math.ceil(Math.max(0, bounds.maxX - current.maxX) / stepX) * stepX,
    ),
    minY: Math.max(
      maximum.minY,
      current.minY - Math.ceil(Math.max(0, current.minY - bounds.minY) / stepY) * stepY,
    ),
    maxY: Math.min(
      maximum.maxY,
      current.maxY + Math.ceil(Math.max(0, bounds.maxY - current.maxY) / stepY) * stepY,
    ),
  });
}
interface GroupRecord {
  readonly group: PieceGroup;
  readonly base: Bounds;
  readonly externalEdges: readonly { readonly edgeId: number; readonly neighborId: number }[];
}
export class GroupRegistry {
  readonly #records: Map<number, GroupRecord>;
  readonly #membership: Uint16Array;
  readonly #graph: AdjacencyGraph;
  readonly #pieceCount: number;
  constructor(
    graph: AdjacencyGraph,
    groups: readonly PieceGroup[],
    pieceCount: number,
    source?: GroupRegistry,
  ) {
    this.#graph = graph;
    this.#pieceCount = pieceCount;
    if (source) {
      this.#records = new Map(source.#records);
      this.#membership = source.#membership.slice();
      return;
    }
    this.#records = new Map();
    this.#membership = new Uint16Array(pieceCount + 1);
    for (const group of groups) {
      integer(group.id, 1, pieceCount, 'group ID');
      assertPoint(group.offset);
      ensure(
        group.anchored === false && !this.#records.has(group.id),
        'Invalid free group',
        'INVALID_STATE',
      );
      ensure(
        group.pieceIds.length > 0 && group.pieceIds.includes(group.id),
        'Invalid group representative',
        'INVALID_STATE',
      );
      for (const id of group.pieceIds) {
        integer(id, 1, pieceCount, 'piece membership');
        ensure(this.#membership[id] === 0, 'Duplicate piece membership', 'INVALID_STATE');
        this.#membership[id] = group.id;
      }
      ensure(graph.connected(group.pieceIds), 'Disconnected group', 'INVALID_STATE');
      const ordered = [...group.pieceIds].sort((a, b) => a - b);
      const first = ordered[0];
      ensure(first !== undefined, 'Empty group');
      let base = originalBounds(graph.piece(first));
      for (const id of ordered.slice(1)) base = union(base, originalBounds(graph.piece(id)));
      this.#records.set(group.id, {
        group: deepFreeze({ ...group, pieceIds: ordered, offset: { ...group.offset } }),
        base,
        externalEdges: [],
      });
    }
    for (let id = 1; id <= pieceCount; id += 1)
      ensure(this.#membership[id] !== 0, 'Missing piece membership', 'INVALID_STATE');
    for (const id of this.ids()) {
      const entry = this.#entry(id);
      this.#records.set(id, { ...entry, externalEdges: this.#external(entry.group.pieceIds, id) });
    }
  }
  #entry(id: number): GroupRecord {
    const result = this.#records.get(id);
    ensure(result, 'Unknown group', 'UNKNOWN_GROUP');
    return result;
  }
  #external(
    ids: readonly number[],
    groupId: number,
  ): readonly { readonly edgeId: number; readonly neighborId: number }[] {
    return ids
      .flatMap((id) => this.#graph.edges(id))
      .filter((edge) => this.#membership[edge.neighborId] !== groupId)
      .sort((a, b) => a.edgeId - b.edgeId);
  }
  fork(): GroupRegistry {
    return new GroupRegistry(this.#graph, [], this.#pieceCount, this);
  }
  get size(): number {
    return this.#records.size;
  }
  ids(): number[] {
    return [...this.#records.keys()].sort((a, b) => a - b);
  }
  groups(): readonly PieceGroup[] {
    return this.ids().map((id) => this.get(id));
  }
  has(id: number): boolean {
    return this.#records.has(id);
  }
  get(id: number): PieceGroup {
    return this.#entry(id).group;
  }
  baseBounds(id: number): Bounds {
    return this.#entry(id).base;
  }
  bounds(id: number): Bounds {
    const entry = this.#entry(id);
    return translate(entry.base, entry.group.offset);
  }
  membership(pieceId: number): number {
    integer(pieceId, 1, this.#pieceCount, 'piece ID');
    return this.#membership[pieceId] ?? 0;
  }
  neighbors(id: number): readonly { readonly groupId: number; readonly sharedEdgeCount: number }[] {
    const counts = new Map<number, number>();
    for (const edge of this.#entry(id).externalEdges) {
      const groupId = this.#membership[edge.neighborId];
      ensure(
        groupId !== undefined && groupId !== 0 && groupId !== id,
        'Invalid adjacency cache',
        'INVALID_STATE',
      );
      counts.set(groupId, (counts.get(groupId) ?? 0) + 1);
    }
    return [...counts]
      .sort(([a], [b]) => a - b)
      .map(([groupId, sharedEdgeCount]) => ({ groupId, sharedEdgeCount }));
  }
  move(id: number, offset: Point): void {
    const entry = this.#entry(id);
    this.#records.set(id, {
      ...entry,
      group: deepFreeze({ ...entry.group, offset: { ...offset } }),
    });
  }
  /** Apply an already ordered connected closure once, preserving each pairwise union's ID. */
  mergeOrdered(groupIds: readonly number[], offset: Point): number {
    ensure(
      groupIds.length >= 2 && new Set(groupIds).size === groupIds.length,
      'Invalid merge closure',
      'INVALID_STATE',
    );
    const entries = groupIds.map((id) => this.#entry(id));
    const first = entries[0];
    ensure(first, 'Empty merge closure');
    let survivor = first.group.id;
    let size = first.group.pieceIds.length;
    let base = first.base;
    for (const entry of entries.slice(1)) {
      const nextSize = entry.group.pieceIds.length;
      if (nextSize > size || (nextSize === size && entry.group.id < survivor))
        survivor = entry.group.id;
      size += nextSize;
      base = union(base, entry.base);
    }
    const ids = entries.flatMap((entry) => entry.group.pieceIds).sort((a, b) => a - b);
    for (const id of ids) this.#membership[id] = survivor;
    const group: PieceGroup = deepFreeze({
      id: survivor,
      pieceIds: ids,
      offset: { ...offset },
      anchored: false,
    });
    for (const id of groupIds) this.#records.delete(id);
    this.#records.set(survivor, {
      group,
      base,
      externalEdges: entries
        .flatMap((entry) => entry.externalEdges)
        .filter((edge) => this.#membership[edge.neighborId] !== survivor)
        .sort((a, b) => a.edgeId - b.edgeId),
    });
    return survivor;
  }
}
export function progress(pieceCount: number, groupCount: number, trayCount = 0): Progress {
  integer(pieceCount, 4, 1000, 'actual count');
  integer(groupCount, 1, pieceCount, 'group count');
  const numerator = pieceCount - groupCount;
  const denominator = pieceCount - 1;
  const completed = groupCount === 1 && trayCount === 0;
  return deepFreeze({
    numerator,
    denominator,
    basisPoints: completed ? 10000 : Math.min(9999, Math.floor((numerator * 10000) / denominator)),
    completed,
  });
}
export function validateGeometryState(
  registry: GroupRegistry,
  workspace: Bounds,
  tray: readonly number[],
  status: string,
  definition: PuzzleDefinition,
): void {
  assertBounds(workspace);
  ensure(
    contains(maximumWorkspace(definition), workspace) &&
      contains(workspace, boardBounds(definition)),
    'Invalid workspace bounds',
    'INVALID_STATE',
  );
  ensure(new Set(tray).size === tray.length, 'Duplicate tray membership', 'INVALID_STATE');
  const traySet = new Set(tray);
  for (const id of tray) {
    integer(id, 1, definition.actualPieceCount, 'tray piece');
    const group = registry.get(registry.membership(id));
    ensure(
      group.pieceIds.length === 1 && group.anchored === false,
      'Only free single pieces may be in tray',
      'INVALID_STATE',
    );
  }
  for (const group of registry.groups()) {
    assertBounds(registry.bounds(group.id));
    if (group.pieceIds.length === 1 && traySet.has(group.pieceIds[0] ?? 0)) continue;
    ensure(
      contains(workspace, registry.bounds(group.id)),
      'Desktop group outside workspace',
      'INVALID_STATE',
    );
  }
  ensure(
    (status === 'COMPLETED') ===
      progress(definition.actualPieceCount, registry.size, tray.length).completed,
    'Completion status mismatch',
    'INVALID_STATE',
  );
  ensure(status === 'ACTIVE' || status === 'COMPLETED', 'Unknown core status', 'INVALID_STATE');
}
export function applyGeometry(
  groups: readonly PieceGroup[],
  delta: GeometryDelta,
): readonly PieceGroup[] {
  const result = new Map(groups.map((group) => [group.id, group]));
  for (const id of delta.removedGroupIds) {
    ensure(result.has(id), 'Removing unknown group', 'INVALID_HISTORY');
    result.delete(id);
  }
  for (const group of delta.upsertGroups) result.set(group.id, group);
  return [...result.values()].sort((a, b) => a.id - b.id);
}
/** Replica utility: reject revision gaps; a restore requires a fresh full snapshot. */
export function applyStatePatch(state: PuzzleState, patch: StatePatch): PuzzleState {
  ensure(
    state.revision === patch.fromRevision &&
      BigInt(patch.revision) === BigInt(state.revision) + 1n &&
      patch.sequence === state.sequence + 1,
    'State patch revision gap',
    'INVALID_STATE',
  );
  return deepFreeze({
    ...state,
    revision: patch.revision,
    sequence: patch.sequence,
    groups: applyGeometry(state.groups, patch.geometry),
    workspace: patch.geometry.workspace,
    status: patch.geometry.status,
    tray: patch.geometry.tray ?? state.tray,
  });
}

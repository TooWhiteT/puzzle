import { deepFreeze, ensure } from '../model.js';
import type { Bounds, Point } from '../model.js';
import { roundRatio } from '../numeric.js';
import { Xoshiro128 } from '../random.js';
import { shuffled } from './generators.js';
import { averageScale } from './policy.js';
import { shapeBounds } from './shape.js';
import type { ConfigV3, GameDefinition, GroupV3, InitialV3 } from './types.js';

export function maximumV3(d: GameDefinition): Bounds {
  const minX = Math.floor((-7 * d.logicalWidth) / 2),
    minY = Math.floor((-7 * d.logicalHeight) / 2);
  return { minX, minY, maxX: minX + 8 * d.logicalWidth, maxY: minY + 8 * d.logicalHeight };
}
export function expandedV3(current: Bounds, b: Bounds, d: GameDefinition): Bounds {
  const max = maximumV3(d),
    sx = Math.ceil(d.logicalWidth / 4),
    sy = Math.ceil(d.logicalHeight / 4);
  ensure(inBounds(max, b), 'Group exceeds maximum workspace', 'INVALID_STATE');
  return {
    minX: Math.max(
      max.minX,
      current.minX - Math.ceil(Math.max(0, current.minX - b.minX) / sx) * sx,
    ),
    minY: Math.max(
      max.minY,
      current.minY - Math.ceil(Math.max(0, current.minY - b.minY) / sy) * sy,
    ),
    maxX: Math.min(
      max.maxX,
      current.maxX + Math.ceil(Math.max(0, b.maxX - current.maxX) / sx) * sx,
    ),
    maxY: Math.min(
      max.maxY,
      current.maxY + Math.ceil(Math.max(0, b.maxY - current.maxY) / sy) * sy,
    ),
  };
}
export const inBounds = (a: Bounds, b: Bounds) =>
  a.minX <= b.minX && a.minY <= b.minY && a.maxX >= b.maxX && a.maxY >= b.maxY;
export const translated = (b: Bounds, p: Point): Bounds => ({
  minX: b.minX + p.x,
  minY: b.minY + p.y,
  maxX: b.maxX + p.x,
  maxY: b.maxY + p.y,
});
export const unionBounds = (a: Bounds, b: Bounds): Bounds => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
});
const overlap = (a: Bounds, b: Bounds, g = 0) =>
  a.minX < b.maxX + g && a.maxX + g > b.minX && a.minY < b.maxY + g && a.maxY + g > b.minY;
export function groupBounds(g: GroupV3, d: GameDefinition): Bounds {
  const items = g.pieceIds.map((id) => {
    const p = d.pieces[id - 1];
    ensure(p && p.id === id, 'Missing piece');
    return shapeBounds(p);
  });
  const first = items[0];
  ensure(first, 'Empty group');
  return items.slice(1).reduce(unionBounds, first);
}
/** Fit a shuffled grid to the finite maximum; the entire source board remains an empty central region. */
export function gridLayout(
  groups: readonly GroupV3[],
  d: GameDefinition,
  rng: Xoshiro128,
  blocked: readonly Bounds[] = [],
): readonly { groupId: number; offset: Point }[] {
  if (!groups.length) return [];
  const ordered = shuffled(
      [...groups].sort((a, b) => a.id - b.id),
      rng,
    ),
    bases = new Map(ordered.map((g) => [g.id, groupBounds(g, d)])),
    gap = Math.max(1, Number(roundRatio(BigInt(averageScale(d)) * 10n, 100n))),
    max = maximumV3(d);
  const cellW = Math.max(...[...bases.values()].map((b) => b.maxX - b.minX)) + gap,
    cellH = Math.max(...[...bases.values()].map((b) => b.maxY - b.minY)) + gap;
  const forbidden: Bounds[] = [
    { minX: 0, minY: 0, maxX: d.logicalWidth, maxY: d.logicalHeight },
    ...blocked,
  ];
  const result: { groupId: number; offset: Point }[] = [];
  let index = 0;
  // Search a three-image-wide central region first, then the rest of the approved finite workspace.
  const regions: Bounds[] = [
    {
      minX: -d.logicalWidth,
      minY: -d.logicalHeight,
      maxX: 2 * d.logicalWidth,
      maxY: 2 * d.logicalHeight,
    },
    max,
  ];
  const used = new Set<string>();
  for (const region of regions) {
    const columns = Math.floor((region.maxX - region.minX + gap) / cellW),
      rows = Math.floor((region.maxY - region.minY + gap) / cellH);
    for (let row = 0; row < rows && index < ordered.length; row++)
      for (let column = 0; column < columns && index < ordered.length; column++) {
        const g = ordered[index];
        ensure(g, 'Missing grid group');
        const base = bases.get(g.id);
        ensure(base, 'Missing group bounds');
        const x = region.minX + column * cellW,
          y = region.minY + row * cellH,
          key = `${x},${y}`;
        if (used.has(key)) continue;
        used.add(key);
        const offset = { x: x - base.minX, y: y - base.minY },
          bounds = translated(base, offset);
        if (!inBounds(max, bounds) || forbidden.some((b) => overlap(b, bounds, gap))) continue;
        result.push({ groupId: g.id, offset });
        forbidden.push(bounds);
        index++;
      }
    if (index === ordered.length) return result;
  }
  // A very large group may only fit in the board area. Keep it intact and pack the remaining items around it.
  if (groups.length === 1) {
    const g = groups[0];
    ensure(g, 'Missing group');
    const b = groupBounds(g, d);
    return [{ groupId: g.id, offset: { x: -b.minX, y: -b.minY } }];
  }
  // Heterogeneous groups must not force every small single into the largest group's cell.
  // Deterministic variable-size grid subdivision, retaining the same shuffled order and RNG state.
  let free: Bounds[] = [max];
  const subtract = (cut: Bounds) => {
    free = free
      .flatMap((r) => {
        if (!overlap(r, cut)) return [r];
        const x0 = Math.max(r.minX, cut.minX),
          x1 = Math.min(r.maxX, cut.maxX),
          y0 = Math.max(r.minY, cut.minY),
          y1 = Math.min(r.maxY, cut.maxY);
        return [
          { minX: r.minX, minY: r.minY, maxX: r.maxX, maxY: y0 },
          { minX: r.minX, minY: y1, maxX: r.maxX, maxY: r.maxY },
          { minX: r.minX, minY: y0, maxX: x0, maxY: y1 },
          { minX: x1, minY: y0, maxX: r.maxX, maxY: y1 },
        ].filter((b) => b.minX < b.maxX && b.minY < b.maxY);
      })
      .sort((a, b) => a.minY - b.minY || a.minX - b.minX || a.maxY - b.maxY || a.maxX - b.maxX);
  };
  for (const b of [{ minX: 0, minY: 0, maxX: d.logicalWidth, maxY: d.logicalHeight }, ...blocked])
    subtract({ minX: b.minX - gap, minY: b.minY - gap, maxX: b.maxX + gap, maxY: b.maxY + gap });
  const varied: { groupId: number; offset: Point }[] = [];
  for (const g of ordered) {
    const base = bases.get(g.id);
    ensure(base, 'Missing group bounds');
    const w = base.maxX - base.minX,
      h = base.maxY - base.minY;
    const slot = free.find((b) => b.maxX - b.minX >= w && b.maxY - b.minY >= h);
    if (!slot) break;
    varied.push({ groupId: g.id, offset: { x: slot.minX - base.minX, y: slot.minY - base.minY } });
    subtract({
      minX: slot.minX,
      minY: slot.minY,
      maxX: slot.minX + w + gap,
      maxY: slot.minY + h + gap,
    });
  }
  if (varied.length === ordered.length) return varied;
  throw new Error('无法在最大工作区内完整排列，当前游戏状态保持不变');
}
export function createInitialV3(config: ConfigV3, d: GameDefinition): InitialV3 {
  const rng = new Xoshiro128(config.scatterSeed),
    ids = shuffled(
      d.pieces.map((p) => p.id),
      rng,
    ),
    desktopCount =
      config.scatterMode === 'tray'
        ? 0
        : config.scatterMode === 'mixed'
          ? Math.floor(ids.length / 2)
          : ids.length;
  const desktop = ids.slice(0, desktopCount),
    tray = ids.slice(desktopCount),
    groups = desktop.map((id) => ({ id, pieceIds: [id], offset: { x: 0, y: 0 }, anchored: false }));
  let placed: readonly { groupId: number; offset: Point }[];
  if (config.scatterMode === 'random') {
    const max = maximumV3(d),
      region = {
        minX: -d.logicalWidth,
        minY: -d.logicalHeight,
        maxX: 2 * d.logicalWidth,
        maxY: 2 * d.logicalHeight,
      };
    const bounds: Bounds[] = [{ minX: 0, minY: 0, maxX: d.logicalWidth, maxY: d.logicalHeight }];
    const result: { groupId: number; offset: Point }[] = [];
    let failed = false;
    const gap = Math.max(1, Number(roundRatio(BigInt(averageScale(d)) * 10n, 100n)));
    for (const group of groups) {
      const base = groupBounds(group, d),
        w = base.maxX - base.minX,
        h = base.maxY - base.minY;
      let done = false;
      for (let attempt = 0; attempt < 64; attempt++) {
        const x = region.minX + rng.nextInt(Math.max(1, region.maxX - region.minX - w + 1)),
          y = region.minY + rng.nextInt(Math.max(1, region.maxY - region.minY - h + 1)),
          offset = { x: x - base.minX, y: y - base.minY },
          b = translated(base, offset);
        if (inBounds(max, b) && !bounds.some((a) => overlap(a, b, gap))) {
          result.push({ groupId: group.id, offset });
          bounds.push(b);
          done = true;
          break;
        }
      }
      if (!done) {
        failed = true;
        break;
      }
    }
    placed = failed ? gridLayout(groups, d, rng) : result;
  } else placed = gridLayout(groups, d, rng);
  const positions = new Map(placed.map((p) => [p.groupId, p.offset]));
  let workspace: Bounds = {
    minX: -d.logicalWidth,
    minY: -d.logicalHeight,
    maxX: 2 * d.logicalWidth,
    maxY: 2 * d.logicalHeight,
  };
  for (const group of groups) {
    const offset = positions.get(group.id);
    ensure(offset, 'Missing desktop offset');
    workspace = expandedV3(workspace, translated(groupBounds(group, d), offset), d);
  }
  return deepFreeze({
    offsets: d.pieces.map((p) => ({
      pieceId: p.id,
      offset: positions.get(p.id) ?? { x: 0, y: 0 },
    })),
    tray,
    workspace,
    randomState: rng.getState(),
  });
}

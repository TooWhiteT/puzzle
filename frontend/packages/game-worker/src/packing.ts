export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface PackingInput {
  readonly id: number;
  readonly width: number;
  readonly height: number;
}
export interface PackedRect extends Rect {
  readonly id: number;
  readonly page: number;
}
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
const contains = (a: Rect, b: Rect) =>
  a.x <= b.x && a.y <= b.y && a.x + a.width >= b.x + b.width && a.y + a.height >= b.y + b.height;
function split(free: readonly Rect[], used: Rect): Rect[] {
  const next: Rect[] = [];
  for (const rect of free) {
    if (!overlaps(rect, used)) {
      next.push(rect);
      continue;
    }
    if (used.x > rect.x) next.push({ ...rect, width: used.x - rect.x });
    if (used.x + used.width < rect.x + rect.width)
      next.push({
        ...rect,
        x: used.x + used.width,
        width: rect.x + rect.width - used.x - used.width,
      });
    if (used.y > rect.y) next.push({ ...rect, height: used.y - rect.y });
    if (used.y + used.height < rect.y + rect.height)
      next.push({
        ...rect,
        y: used.y + used.height,
        height: rect.y + rect.height - used.y - used.height,
      });
  }
  return next.filter(
    (rect, index) =>
      !next.some(
        (other, j) => index !== j && contains(other, rect) && (!contains(rect, other) || j < index),
      ),
  );
}
/** Deterministic MaxRects best-short-side fit, never rotates a piece or drops an oversized frame. */
export function packMaxRects(
  inputs: readonly PackingInput[],
  pageSize: number,
  budgetBytes: number,
): { readonly placements: readonly PackedRect[]; readonly pages: number; readonly bytes: number } {
  if (
    !Number.isInteger(pageSize) ||
    pageSize < 16 ||
    !Number.isSafeInteger(budgetBytes) ||
    budgetBytes < pageSize * pageSize * 4
  )
    throw new Error('图集预算不足');
  if (new Set(inputs.map((item) => item.id)).size !== inputs.length) throw new Error('重复拼块ID');
  const pages: Rect[][] = [];
  const placements: PackedRect[] = [];
  for (const input of [...inputs].sort(
    (a, b) =>
      Math.max(b.width, b.height) - Math.max(a.width, a.height) ||
      b.width * b.height - a.width * a.height ||
      a.id - b.id,
  )) {
    if (
      ![input.id, input.width, input.height].every(Number.isSafeInteger) ||
      input.id <= 0 ||
      input.width <= 0 ||
      input.height <= 0 ||
      input.width > pageSize ||
      input.height > pageSize
    )
      throw new Error('拼块无法完整装入图集');
    let best: { page: number; rect: Rect; short: number; long: number } | undefined;
    for (const [page, free] of pages.entries())
      for (const rect of free) {
        if (input.width > rect.width || input.height > rect.height) continue;
        const dx = rect.width - input.width;
        const dy = rect.height - input.height;
        const candidate = { page, rect, short: Math.min(dx, dy), long: Math.max(dx, dy) };
        if (
          !best ||
          candidate.short < best.short ||
          (candidate.short === best.short &&
            (candidate.long < best.long ||
              (candidate.long === best.long &&
                (page < best.page ||
                  (page === best.page &&
                    (rect.y < best.rect.y || (rect.y === best.rect.y && rect.x < best.rect.x)))))))
        )
          best = candidate;
      }
    if (!best) {
      if ((pages.length + 1) * pageSize * pageSize * 4 > budgetBytes)
        throw new Error('图集超过96MiB预算，请重试或选择较低资源尺寸');
      pages.push([{ x: 0, y: 0, width: pageSize, height: pageSize }]);
      best = {
        page: pages.length - 1,
        rect: { x: 0, y: 0, width: pageSize, height: pageSize },
        short: 0,
        long: 0,
      };
    }
    const placement = {
      id: input.id,
      page: best.page,
      x: best.rect.x,
      y: best.rect.y,
      width: input.width,
      height: input.height,
    };
    pages[best.page] = split(pages[best.page] ?? [], placement);
    placements.push(placement);
  }
  return {
    placements: placements.sort((a, b) => a.id - b.id),
    pages: pages.length,
    bytes: pages.length * pageSize * pageSize * 4,
  };
}

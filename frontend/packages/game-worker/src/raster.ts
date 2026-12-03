import type { GameDefinition } from '@puzzle/puzzle-core';
import { reverseSegment } from '@puzzle/puzzle-core';
import { packMaxRects } from './packing.js';
import type { AtlasFrame, AtlasOptions } from './types.js';

type Context = Pick<
  OffscreenCanvasRenderingContext2D,
  'save' | 'restore' | 'translate' | 'clip' | 'drawImage' | 'clearRect' | 'imageSmoothingEnabled'
>;
export interface RasterSurface {
  readonly image: CanvasImageSource;
  readonly context: Context;
  readonly width: number;
  readonly height: number;
  release(): void;
}
export async function rasterAtlas(
  image: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  definition: GameDefinition,
  options: AtlasOptions,
  create: (width: number, height: number) => RasterSurface,
  yieldBatch: () => Promise<void>,
  signal?: AbortSignal,
) {
  const { pageSize, padding } = options;
  if (!Number.isInteger(padding) || padding < 2 || padding > 4) throw new Error('非法采样保护');
  const longest = Math.min(
    options.longSide,
    pageSize - 2 * padding,
    Math.max(sourceWidth, sourceHeight),
  );
  const targetWidth = (sourceWidth * longest) / Math.max(sourceWidth, sourceHeight);
  const targetHeight = (sourceHeight * longest) / Math.max(sourceWidth, sourceHeight);
  const sx = targetWidth / definition.logicalWidth;
  const sy = targetHeight / definition.logicalHeight;
  const crops = new Map(
    definition.pieces.map((piece) => {
      const minX = Math.floor((piece.origin.x + piece.localBounds.minX) * sx);
      const minY = Math.floor((piece.origin.y + piece.localBounds.minY) * sy);
      const maxX = Math.ceil((piece.origin.x + piece.localBounds.maxX) * sx);
      const maxY = Math.ceil((piece.origin.y + piece.localBounds.maxY) * sy);
      return [
        piece.id,
        { minX, minY, width: maxX - minX + padding * 2, height: maxY - minY + padding * 2 },
      ];
    }),
  );
  const packed = packMaxRects(
    [...crops].map(([id, crop]) => ({ id, width: crop.width, height: crop.height })),
    pageSize,
    options.budgetBytes,
  );
  const pages = Array.from({ length: packed.pages }, () => create(pageSize, pageSize));
  const scratch = create(
    Math.max(...packed.placements.map((slot) => slot.width)),
    Math.max(...packed.placements.map((slot) => slot.height)),
  );
  const edges = new Map(definition.sharedEdges.map((edge) => [edge.id, edge]));
  const pieces = new Map(definition.pieces.map((piece) => [piece.id, piece]));
  const frames: AtlasFrame[] = [];
  try {
    for (const [index, slot] of packed.placements.entries()) {
      signal?.throwIfAborted();
      const crop = crops.get(slot.id);
      const piece = pieces.get(slot.id);
      const page = pages[slot.page];
      if (!crop || !piece || !page) throw new Error('缺少图集拼块');
      const path = new Path2D();
      for (const [edgeIndex, reference] of piece.boundary.entries()) {
        const edge = edges.get(reference.edgeId);
        if (!edge) throw new Error('缺少共享边');
        const start = reference.reversed ? edge.end : edge.start;
        const end = reference.reversed ? edge.start : edge.end;
        if (edgeIndex === 0) path.moveTo(start.x * sx, start.y * sy);
        if (edge.kind === 'line') path.lineTo(end.x * sx, end.y * sy);
        else
          for (const segment of reference.reversed
            ? [...edge.segments].reverse().map(reverseSegment)
            : edge.segments)
            path.bezierCurveTo(
              segment.control1.x * sx,
              segment.control1.y * sy,
              segment.control2.x * sx,
              segment.control2.y * sy,
              segment.end.x * sx,
              segment.end.y * sy,
            );
      }
      path.closePath();
      const ctx = scratch.context;
      ctx.clearRect(0, 0, scratch.width, scratch.height);
      ctx.save();
      ctx.translate(padding - crop.minX, padding - crop.minY);
      ctx.clip(path);
      ctx.drawImage(image, 0, 0, targetWidth, targetHeight);
      ctx.restore();
      // Replicate the adjacent interior texel into one padding pixel. Two transparent guard pixels remain.
      const x = padding;
      const y = padding;
      const w = slot.width - 2 * padding;
      const h = slot.height - 2 * padding;
      // A small tile avoids forcing a full 2048² source snapshot for each self-copy.
      ctx.drawImage(scratch.image, x, y, w, 1, x, y - 1, w, 1);
      ctx.drawImage(scratch.image, x, y + h - 1, w, 1, x, y + h, w, 1);
      ctx.drawImage(scratch.image, x, y, 1, h, x - 1, y, 1, h);
      ctx.drawImage(scratch.image, x + w - 1, y, 1, h, x + w, y, 1, h);
      page.context.drawImage(
        scratch.image,
        0,
        0,
        slot.width,
        slot.height,
        slot.x,
        slot.y,
        slot.width,
        slot.height,
      );
      frames.push({
        ...slot,
        logicalOffsetX: (crop.minX - padding) / sx - piece.origin.x,
        logicalOffsetY: (crop.minY - padding) / sy - piece.origin.y,
        logicalWidth: slot.width / sx,
        logicalHeight: slot.height / sy,
      });
      if (index % 16 === 15) await yieldBatch();
    }
    return { frames, pages, pageSize, bytes: packed.bytes };
  } catch (error) {
    for (const page of pages) page.release();
    throw error;
  } finally {
    scratch.release();
  }
}

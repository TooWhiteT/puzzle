import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { packMaxRects } from '../src/packing.js';
describe('M2-05 MaxRects multi-page coverage and limits', () => {
  it('packs all 1000 padded frames without rotation, overlap or unstable input order', () => {
    const inputs = Array.from({ length: 1000 }, (_, id) => ({
      id: id + 1,
      width: 32 + (id % 7),
      height: 24 + (id % 11),
    }));
    const packed = packMaxRects(inputs, 256, 96 * 1024 * 1024);
    expect(packed).toEqual(packMaxRects([...inputs].reverse(), 256, 96 * 1024 * 1024));
    expect(packed.pages).toBeGreaterThan(1);
    expect(packed.placements.length).toBe(1000);
    for (const a of packed.placements) {
      expect(a.width).toBe(inputs[a.id - 1]?.width);
      expect(a.height).toBe(inputs[a.id - 1]?.height);
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= 256 && a.y + a.height <= 256).toBe(true);
      expect(
        packed.placements.some(
          (b) =>
            a.id !== b.id &&
            a.page === b.page &&
            a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y,
        ),
      ).toBe(false);
    }
  });
  it('rejects oversized frames and budgets without silently dropping rectangles', () => {
    expect(() => packMaxRects([{ id: 1, width: 257, height: 1 }], 256, 96 * 1024 * 1024)).toThrow();
    expect(() =>
      packMaxRects(
        [
          { id: 1, width: 256, height: 256 },
          { id: 2, width: 256, height: 256 },
        ],
        256,
        256 * 256 * 4,
      ),
    ).toThrow('预算');
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 64 }), (count) => {
        const result = packMaxRects(
          Array.from({ length: count }, (_, id) => ({ id: id + 1, width: 8, height: 8 })),
          64,
          64 * 64 * 4,
        );
        expect(result.placements.length).toBe(count);
        expect(result.pages).toBe(1);
      }),
      { seed: 205, numRuns: 40 },
    );
  });
});

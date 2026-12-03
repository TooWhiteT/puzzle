import { createConfigV3 } from '../src/v3/policy.js';
import { createInitialV3 } from '../src/v3/layout.js';
import { GameEngineV3 } from '../src/v3/engine.js';
import { gridLayout } from '../src/v3/layout.js';
import { Xoshiro128 } from '../src/random.js';
import { describe, expect, it } from 'vitest';
import { generateDefinitionV3, readDefinitionV3 } from '../src/v3/generators.js';
import { definitionData, sealDefinition, validateDefinitionV2 } from '../src/v3/shape.js';
import { addR, decodeR, rat } from '../src/v3/rational.js';
import type { Cut, DefinitionV2 } from '../src/v3/types.js';
const seed = '00000001000000020000000300000004';
describe('M3-01–04 deterministic complete partitions', () => {
  for (const cut of ['classic', 'geometric-template', 'voronoi'] as const)
    it(`${cut}: full coverage, shared topology and immutable round trip`, () => {
      for (const target of [4, 16, 64]) {
        const d = generateDefinitionV3(cut, 1600, 1000, target, seed);
        expect(d.protocolVersion).toBe(2);
        if (d.protocolVersion !== 2) throw new Error('Expected new geometry');
        validateDefinitionV2(d);
        expect(readDefinitionV3(JSON.stringify(d))).toEqual(d);
        const area = d.pieces.reduce((sum, p) => addR(sum, decodeR(p.area2)), rat(0n));
        expect(area.n).toBe(2n * BigInt(d.logicalWidth) * BigInt(d.logicalHeight) * area.d);
        expect(Object.isFrozen(d.pieces)).toBe(true);
        expect(d.actualPieceCount >= 4 && d.actualPieceCount <= 1000).toBe(true);
      }
    }, 30000);
  it('classic freezes a shared six-segment profile with the approved 18% depth', () => {
    const d = generateDefinitionV3('classic', 1000, 1000, 4, seed);
    expect(d.sharedEdges.filter((e) => e.kind === 'cubic').length).toBe(4);
    for (const e of d.sharedEdges)
      if (e.kind === 'cubic') {
        expect(e.segments.length).toBe(6);
        expect(e.pieceB).not.toBeNull();
        const coords = e.segments.flatMap((s) => [s.start, s.control1, s.control2, s.end]);
        const depth = Number((BigInt(524288) * 18n + 50n) / 100n);
        const displacement =
          e.start.y === e.end.y
            ? Math.max(...coords.map((p) => Math.abs(p.y - e.start.y)))
            : Math.max(...coords.map((p) => Math.abs(p.x - e.start.x)));
        expect(displacement).toBe(depth);
      }
    expect(
      generateDefinitionV3('classic', 1000, 1000, 4, '00000004000000030000000200000001')
        .definitionHash,
    ).not.toBe(d.definitionHash);
  });
  it('supports the full 4/6/7 template catalog and thin-but-valid full image ratios', () => {
    for (const target of [4, 6, 7]) {
      const d = generateDefinitionV3('geometric-template', 1000, 1000, target, seed);
      expect(d.actualPieceCount).toBe(target);
      if (d.protocolVersion === 2) expect(d.generation.templateIds).toEqual([target]);
    }
    for (const cut of ['square', 'geometric-template', 'voronoi'] as const)
      expect(generateDefinitionV3(cut, 1000, 7, 16, seed).actualPieceCount).toBeGreaterThanOrEqual(
        4,
      );
  }, 30000);
  it('rejects forged area, curve profile, extra fields and incomplete shared edges even with rehashed claims', () => {
    const generated = generateDefinitionV3('classic', 1000, 1000, 4, seed) as DefinitionV2;
    const data = definitionData(generated);
    const wrongArea = sealDefinition({
      ...data,
      pieces: data.pieces.map((p) => (p.id === 1 ? { ...p, area2: '1/1' } : p)),
    });
    expect(() => readDefinitionV3(wrongArea)).toThrow();
    const edge = data.sharedEdges.find((e) => e.kind === 'cubic');
    if (!edge || edge.kind !== 'cubic') throw new Error('No curve');
    const wrongCurve = sealDefinition({
      ...data,
      sharedEdges: data.sharedEdges.map((e) =>
        e.id === edge.id
          ? {
              ...edge,
              segments: edge.segments.map((s, i) =>
                i === 1 ? { ...s, control1: { x: s.control1.x + 100, y: s.control1.y } } : s,
              ),
            }
          : e,
      ),
    });
    expect(() => readDefinitionV3(wrongCurve)).toThrow();
    expect(() => readDefinitionV3({ ...generated, extra: true })).toThrow();
    expect(() =>
      readDefinitionV3(sealDefinition({ ...data, sharedEdges: data.sharedEdges.slice(1) })),
    ).toThrow();
  });
  it('keeps the legacy square definition and rejects unsupported cuts and zero seeds', () => {
    const square = generateDefinitionV3('square', 1600, 1000, 1000, seed);
    expect(square.protocolVersion).toBe(1);
    expect(square.actualPieceCount).toBe(1000);
    expect(() => generateDefinitionV3('unknown' as Cut, 100, 100, 4, seed)).toThrow();
    expect(() => generateDefinitionV3('voronoi', 100, 100, 4, '0'.repeat(32))).toThrow();
  });
});

it('heterogeneous organized groups fit without wasting a full-image cell on every single', () => {
  const d = generateDefinitionV3('square', 8, 5, 1000, seed);
  const large = d.pieces
    .filter((p) => p.id <= d.columns || (p.id - 1) % d.columns === 0)
    .map((p) => p.id);
  const members = new Set(large);
  const groups = [
    { id: 1, pieceIds: large, offset: { x: 0, y: 0 }, anchored: false },
    ...d.pieces
      .filter((p) => !members.has(p.id))
      .map((p) => ({ id: p.id, pieceIds: [p.id], offset: { x: 0, y: 0 }, anchored: false })),
  ];
  const positions = gridLayout(groups, d, new Xoshiro128(seed));
  expect(positions).toHaveLength(groups.length);
  expect(new Set(positions.map((p) => p.groupId)).size).toBe(groups.length);
  expect(positions).toEqual(gridLayout(groups, d, new Xoshiro128(seed)));
});

it('multiple seeds and aspect ratios retain shared coverage and legal seeded layouts', () => {
  for (let i = 1; i <= 8; i++)
    for (const cut of ['classic', 'geometric-template', 'voronoi'] as const) {
      const cutSeed = BigInt(i).toString(16).padStart(32, '0');
      const d = generateDefinitionV3(cut, 8 + (i % 3), 5, 12 + i * 7, cutSeed);
      expect(readDefinitionV3(d)).toEqual(d);
      const c = createConfigV3(
        {
          imageId: 'property',
          imageVersion: '3',
          cutSeed,
          scatterSeed: seed,
          scatterMode: i % 2 ? 'random' : 'mixed',
        },
        d,
      );
      const initial = createInitialV3(c, d);
      const engine = new GameEngineV3(c, d, initial);
      engine.assertInvariants();
      expect(createInitialV3(c, d)).toEqual(initial);
      expect(engine.getSummary().progress.numerator).toBe(0);
      expect(engine.getSummary().undoDepth).toBe(0);
    }
}, 30000);

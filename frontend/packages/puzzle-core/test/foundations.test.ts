import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createHash } from 'node:crypto';
import {
  AdjacencyGraph,
  canonicalize,
  cloneDto,
  createConfig,
  domainHash,
  generateSquare,
  gridLines,
  LOGICAL_LONG_SIDE,
  normalizeDimensions,
  parseCoreJson,
  readDefinition,
  roundRatio,
  selectGrid,
  utf8,
  Xoshiro128,
} from '../src/index.js';
import { SEED, setup, withConfig } from './helpers.js';

describe('M1-01/02 configuration and exact arithmetic', () => {
  it('locks the confirmed defaults without selecting a rule snap ratio', () => {
    const config = createConfig({
      imageId: 'local-id',
      imageVersion: '1',
      snapDistanceFp: 0,
      cutSeed: SEED,
      scatterSeed: SEED,
    });
    expect(config.targetPieceCount).toBe(64);
    expect(config.rotationEnabled).toBe(false);
    expect(config.maxUndoSteps).toBe(50);
    expect(Object.isFrozen(config)).toBe(true);
  });
  it('rounds both signs half away from zero and preserves extreme integer ratios', () => {
    expect(roundRatio(1n, 2n)).toBe(1n);
    expect(roundRatio(-1n, 2n)).toBe(-1n);
    expect(roundRatio(7n, 3n)).toBe(2n);
    expect(roundRatio(-7n, 3n)).toBe(-2n);
    expect(() => roundRatio(1n, 0n)).toThrow();
    expect(normalizeDimensions(4, 3)).toEqual({ width: 1048576, height: 786432 });
    expect(normalizeDimensions(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toEqual({
      width: LOGICAL_LONG_SIDE,
      height: LOGICAL_LONG_SIDE,
    });
    expect(() => normalizeDimensions(1, Number.MAX_SAFE_INTEGER)).toThrow();
    expect(() => normalizeDimensions(0, 1)).toThrow();
  });
  it('has sign symmetry and correct half-up bounds over large integer inputs', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: 10n ** 30n }),
        fc.bigInt({ min: 1n, max: 10n ** 12n }),
        (a, b) => {
          const rounded = roundRatio(a, b);
          const error = rounded * b - a;
          expect(error * 2n >= -b && error * 2n <= b).toBe(true);
          expect(roundRatio(-a, b)).toBe(-rounded);
        },
      ),
      { seed: 10302, numRuns: 300 },
    );
  });
});

describe('M1-03/04/05 complete partition and shared topology', () => {
  it.each([
    [1, 1, 64, 8, 8],
    [4, 3, 64, 7, 9],
    [1, 1, 5, 2, 2],
    [1, 1, 1000, 31, 32],
    [8, 5, 1000, 25, 40],
  ])('chooses the fixed grid for %i:%i target %i', (w, h, target, rows, columns) => {
    const dimensions = normalizeDimensions(w, h);
    expect(selectGrid(dimensions.width, dimensions.height, target)).toEqual({
      rows,
      columns,
      actualPieceCount: rows * columns,
    });
  });
  it('supports thin images without a cell-aspect gate or count-deviation confirmation', () => {
    const { definition } = setup({ count: 5, ratio: [100000, 1], aligned: true });
    expect(definition.actualPieceCount).toBeGreaterThanOrEqual(4);
    expect(definition.sharedEdges.some((edge) => edge.start.y === definition.logicalHeight)).toBe(
      true,
    );
    expect(() => selectGrid(10, 10, 3)).toThrow();
  });
  // This batches 50 full definitions and thousands of topology assertions. CI took 9.4s;
  // keep every case/assertion and give this batch its own budget, separate from logic benchmarks.
  it('covers every quantized pixel exactly once and shares reversed internal edges', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10000 }),
        fc.integer({ min: 1, max: 10000 }),
        fc.integer({ min: 4, max: 1000 }),
        (w, h, count) => {
          const { config } = setup();
          const definition = generateSquare({ ...config, targetPieceCount: count }, w, h);
          expect(definition.actualPieceCount).toBe(definition.rows * definition.columns);
          expect(definition.pieces.reduce((area, piece) => area + BigInt(piece.area2), 0n)).toBe(
            2n * BigInt(definition.logicalWidth) * BigInt(definition.logicalHeight),
          );
          const graph = new AdjacencyGraph(definition);
          expect(graph.connected(definition.pieces.map(({ id }) => id))).toBe(true);
          const references = new Map<number, boolean[]>();
          for (const piece of definition.pieces) {
            expect(BigInt(piece.area2) > 0n).toBe(true);
            for (const edge of piece.boundary)
              references.set(edge.edgeId, [...(references.get(edge.edgeId) ?? []), edge.reversed]);
            for (const id of piece.neighborIds)
              expect(graph.piece(id).neighborIds).toContain(piece.id);
          }
          for (const edge of definition.sharedEdges) {
            const refs = references.get(edge.id) ?? [];
            expect(refs.length).toBe(edge.pieceB === null ? 1 : 2);
            if (edge.pieceB !== null) expect(refs.filter(Boolean).length).toBe(1);
          }
          expect(gridLines(definition.logicalWidth, definition.columns).at(-1)).toBe(
            definition.logicalWidth,
          );
          expect(readDefinition(definition)).toEqual(definition);
        },
      ),
      { seed: 10305, numRuns: 50 },
    );
  }, 30000);
  it('rejects corrupt edges/geometry/hash and freezes generated definitions', () => {
    const { config, definition } = setup();
    expect(() => readDefinition({ ...definition, actualPieceCount: 5 })).toThrow();
    expect(() =>
      readDefinition({
        ...definition,
        pieces: definition.pieces.map((piece) => ({ ...piece, area2: '1' })),
      }),
    ).toThrow();
    expect(() => readDefinition({ ...definition, definitionHash: '0'.repeat(64) })).toThrow();
    expect(() =>
      generateSquare(withConfig(config, { rotationEnabled: true as false }) as typeof config, 1, 1),
    ).toThrow();
    expect(Object.isFrozen(definition.pieces[0]?.boundary)).toBe(true);
    expect(generateSquare(config, 2, 2)).toEqual(definition);
  });
});

describe('versioned random and integer-only JCS', () => {
  it('matches the reference xoshiro128** 1.1 vector and restores generator state', () => {
    const random = new Xoshiro128(SEED);
    expect([random.nextUint32(), random.nextUint32(), random.nextUint32()]).toEqual([
      11520, 0, 5927040,
    ]);
    const copy = new Xoshiro128(random.getState());
    expect(copy.nextUint32()).toBe(random.nextUint32());
    for (const seed of ['0'.repeat(32), 'ABCDEF'.repeat(6), '1', 'z'.repeat(32)])
      expect(() => new Xoshiro128(seed)).toThrow();
    expect(() => random.nextInt(0)).toThrow();
    for (let i = 0; i < 1000; i += 1) expect(random.nextInt(7)).toBeLessThan(7);
  });
  it('uses UTF-16 key order, UTF-8, domain separation and SHA-256 independently checked by Node', () => {
    const payload = { '\ufb33': 1, '😀': 2, '€': '汉字\n', negativeZero: -0 };
    expect(canonicalize(payload)).toBe('{"negativeZero":0,"€":"汉字\\n","😀":2,"דּ":1}');
    expect([...utf8('A😀汉')]).toEqual([...new TextEncoder().encode('A😀汉')]);
    expect(domainHash('state', payload)).toBe(
      createHash('sha256')
        .update('puzzle:state:v1\n' + canonicalize(payload), 'utf8')
        .digest('hex'),
    );
    expect(domainHash('state', payload)).not.toBe(domainHash('config', payload));
  });
  it.each([
    '{"x":1,"x":2}',
    '{"x":1.000000000000000000001}',
    '{"x":9007199254740993}',
    '{"x":1,}',
    '[1,]',
    '[NaN]',
    'null true',
    '"\\ud800"',
  ])('rejects malformed or ambiguous protocol JSON %s', (text) => {
    expect(() => parseCoreJson(text)).toThrow();
  });
  it('accepts exact integer spellings, rejects unsupported objects and has no prototype pollution', () => {
    expect(canonicalize(parseCoreJson('{"a":1.0,"b":10e-1,"c":-0}'))).toBe('{"a":1,"b":1,"c":0}');
    expect(canonicalize(parseCoreJson('{"__proto__":{"polluted":true}}'))).toBe(
      '{"__proto__":{"polluted":true}}',
    );
    expect(Object.hasOwn({}, 'polluted')).toBe(false);
    expect(() => canonicalize({ value: undefined })).toThrow();
    expect(() =>
      canonicalize({
        get value() {
          throw new Error('must not run');
        },
      }),
    ).toThrow('accessors');
    expect(() => canonicalize(new Map())).toThrow();
    expect(() => canonicalize(new Array(2))).toThrow();
    expect(() => canonicalize('\udc00')).toThrow();
    expect(cloneDto({ a: [1, 2] })).toEqual({ a: [1, 2] });
  });
});

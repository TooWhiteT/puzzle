import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { cpus, platform, arch, release } from 'node:os';
import { mkdir, writeFile } from 'node:fs/promises';
import { createConfig, generateSquare, maximumWorkspace, PuzzleEngine } from '../dist/index.js';

// Clocks and machine information belong to this harness, never to the pure Core.
const seed = '00000001000000020000000300000004';
const config = createConfig({
  imageId: 'benchmark',
  imageVersion: '1',
  targetPieceCount: 1000,
  snapDistanceFp: 100,
  cutSeed: seed,
  scatterSeed: seed,
});
const definition = generateSquare(config, 8, 5);
assert.equal(definition.actualPieceCount, 1000);
const initial = {
  offsets: definition.pieces.map(({ id }) => ({
    pieceId: id,
    offset: { x: 10000 + id * 200, y: 10000 + (id % 7) * 1000 },
  })),
  workspace: maximumWorkspace(definition),
};
const engine = new PuzzleEngine(config, definition, initial);
function applied(result) {
  assert.equal(result.status, 'APPLIED');
}
function measure(name, samples, prepare, operation, cleanup = () => {}) {
  const values = [];
  for (let i = 0; i < samples + 10; i += 1) {
    const subject = prepare(i);
    const start = performance.now();
    const result = operation(subject, i);
    const elapsed = performance.now() - start;
    cleanup(subject, result);
    if (i >= 10) values.push(elapsed);
  }
  values.sort((a, b) => a - b);
  return {
    name,
    samples,
    p50Ms: values[Math.ceil(samples * 0.5) - 1],
    p95Ms: values[Math.ceil(samples * 0.95) - 1],
    maxMs: values.at(-1),
  };
}
const results = [];
const almostAligned = {
  ...initial,
  offsets: initial.offsets.map((item) => ({
    ...item,
    offset: item.pieceId === 1000 ? { x: 200000, y: 100000 } : { x: 0, y: 0 },
  })),
};
const largeGroup = new PuzzleEngine(config, definition, almostAligned);
applied(largeGroup.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0, y: 0 } }));
assert.equal(largeGroup.getState().groups[0].pieceIds.length, 999);
results.push(
  measure(
    'move_group_of_999_in_1000_piece_game',
    1000,
    () => largeGroup,
    (subject, i) =>
      subject.execute({
        type: 'MOVE_GROUP',
        groupId: 1,
        targetOffset: { x: 10000 + (i % 2), y: 0 },
      }),
    (_, result) => applied(result),
  ),
);
results.push(
  measure(
    'generate_actual_1000',
    50,
    () => null,
    () => generateSquare(config, 8, 5),
    (_, result) => assert.equal(result.actualPieceCount, 1000),
  ),
);
results.push(
  measure(
    'move_1000_groups',
    1000,
    () => engine,
    (subject, i) =>
      subject.execute({
        type: 'MOVE_GROUP',
        groupId: 500,
        targetOffset: { x: 100000 + (i % 2), y: 0 },
      }),
    (_, result) => applied(result),
  ),
);
results.push(
  measure(
    'undo_1000_groups',
    300,
    (i) => {
      applied(
        engine.execute({ type: 'MOVE_GROUP', groupId: 500, targetOffset: { x: 200000 + i, y: 0 } }),
      );
      return engine;
    },
    (subject) => subject.undo(),
    (_, result) => applied(result),
  ),
);
const pairInitial = {
  ...initial,
  offsets: initial.offsets.map((item) =>
    item.pieceId === 2 ? { ...item, offset: { x: 0, y: 0 } } : item,
  ),
};
const pair = new PuzzleEngine(config, definition, pairInitial);
results.push(
  measure(
    'release_snap_and_pair_merge',
    300,
    () => pair,
    (subject) =>
      subject.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 60, y: 80 } }),
    (subject, result) => {
      applied(result);
      applied(subject.undo());
    },
  ),
);
const aligned = {
  ...initial,
  offsets: initial.offsets.map((item) => ({ ...item, offset: { x: 0, y: 0 } })),
};
results.push(
  measure(
    'exact_offset_closure_merge_all_1000',
    30,
    () => new PuzzleEngine(config, definition, aligned),
    (subject) => subject.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: 0, y: 0 } }),
    (subject, result) => {
      applied(result);
      assert.equal(subject.getSummary().status, 'COMPLETED');
      subject.assertInvariants();
    },
  ),
);
const report = {
  node: process.version,
  machine: { cpu: cpus()[0]?.model, platform: platform(), arch: arch(), release: release() },
  actualPieceCount: definition.actualPieceCount,
  rows: definition.rows,
  columns: definition.columns,
  warmupPerCase: 10,
  results,
  scope:
    'Logic only. No renderer, textures, mobile-device FPS, HTTP or Kotlin replay measurements.',
};
const output = new URL('../../../../.cache/benchmarks/core-m1.json', import.meta.url);
await mkdir(new URL('.', output), { recursive: true });
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
